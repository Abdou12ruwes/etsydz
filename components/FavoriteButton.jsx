"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/components/LanguageProvider";
import { useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";

// Favorite toggle for one product. user_id always comes from the session,
// productId from the loaded product. The unique(product_id,user_id)
// constraint prevents duplicates; 23505 is treated as "already favorited".
// Note: favorites rows are RLS-visible only to their owner/admin, so the
// numeric count is shown to admins only (exact); others see state only.
export default function FavoriteButton({ productId }) {
  const { t } = useLanguage();
  const { user, loading } = useAuth();
  const router = useRouter();
  const [favored, setFavored] = useState(false);
  const [count, setCount] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (loading || !user) return;
      try {
        const supabase = getSupabaseClient();
        if (!supabase) return;
        const { data } = await supabase
          .from("favorites")
          .select("id")
          .eq("product_id", productId)
          .eq("user_id", user.id)
          .maybeSingle();
        if (!cancelled) setFavored(Boolean(data));
        const { data: profile } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .maybeSingle();
        if (!cancelled && profile?.role === "admin") {
          const { count: c } = await supabase
            .from("favorites")
            .select("id", { count: "exact", head: true })
            .eq("product_id", productId);
          if (!cancelled) setCount(c || 0);
        }
      } catch {
        // Button stays in default state on error.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loading, user, productId]);

  const toggle = async () => {
    if (!user) {
      router.push("/login");
      return;
    }
    setBusy(true);
    try {
      const supabase = getSupabaseClient();
      if (!supabase) return;
      if (favored) {
        await supabase
          .from("favorites")
          .delete()
          .eq("product_id", productId)
          .eq("user_id", user.id);
        setFavored(false);
        setCount((c) => (c === null ? c : Math.max(0, c - 1)));
      } else {
        const { error } = await supabase.from("favorites").insert({
          product_id: productId,
          user_id: user.id,
        });
        // Unique violation means another session already added it.
        if (error && error.code !== "23505") throw error;
        setFavored(true);
        setCount((c) => (c === null ? c : c + 1));
      }
    } catch {
      // Keep previous visual state on failure.
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy}
      aria-pressed={favored}
      aria-label={favored ? t("fav.remove") : t("fav.add")}
      title={favored ? t("fav.remove") : t("fav.add")}
      className={`flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-lg transition-colors disabled:opacity-60 ${
        favored
          ? "border-red-300 bg-red-50 dark:bg-red-950 text-red-600 dark:text-red-400"
          : "border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500 hover:border-red-300 hover:text-red-500"
      }`}
    >
      <span aria-hidden="true">{favored ? "♥" : "♡"}</span>
      {count !== null && (
        <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
          {count} {t("fav.count")}
        </span>
      )}
    </button>
  );
}
