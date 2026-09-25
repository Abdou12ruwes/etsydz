"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/components/LanguageProvider";
import { useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { notifyEvent } from "@/lib/notifyClient";

// Follow toggle for one store. sellerId comes from the loaded store record,
// never from the URL. Same RLS reality as favorites: the numeric follower
// count is exact for admins only; regular users see follow state.
export default function FollowButton({ sellerId }) {
  const { t } = useLanguage();
  const { user, loading } = useAuth();
  const router = useRouter();
  const [following, setFollowing] = useState(false);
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
          .from("follows")
          .select("id")
          .eq("seller_id", sellerId)
          .eq("user_id", user.id)
          .maybeSingle();
        if (!cancelled) setFollowing(Boolean(data));
        const { data: profile } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .maybeSingle();
        if (!cancelled && profile?.role === "admin") {
          const { count: c } = await supabase
            .from("follows")
            .select("id", { count: "exact", head: true })
            .eq("seller_id", sellerId);
          if (!cancelled) setCount(c || 0);
        }
      } catch {
        // Button stays in default state on error.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loading, user, sellerId]);

  const toggle = async () => {
    if (!user) {
      router.push("/login");
      return;
    }
    setBusy(true);
    try {
      const supabase = getSupabaseClient();
      if (!supabase) return;
      if (following) {
        await supabase
          .from("follows")
          .delete()
          .eq("seller_id", sellerId)
          .eq("user_id", user.id);
        setFollowing(false);
        setCount((c) => (c === null ? c : Math.max(0, c - 1)));
      } else {
        const { error } = await supabase.from("follows").insert({
          seller_id: sellerId,
          user_id: user.id,
        });
        if (error && error.code !== "23505") throw error;
        setFollowing(true);
        setCount((c) => (c === null ? c : c + 1));
        notifyEvent({ type: "follow", sellerId });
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
      aria-pressed={following}
      className={`h-11 shrink-0 rounded-full px-6 text-sm font-bold transition-colors disabled:opacity-60 ${
        following
          ? "border border-emerald-600 bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400"
          : "bg-slate-900 text-white hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-300"
      }`}
    >
      {following ? t("follow.following") : t("follow.follow")}
      {count !== null && (
        <span className="ms-2 text-xs font-semibold opacity-70">
          {count} {t("follow.count")}
        </span>
      )}
    </button>
  );
}
