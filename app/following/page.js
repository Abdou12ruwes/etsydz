"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { safeImageUrl } from "@/lib/safeUrl";

function FollowingContent() {
  const { t } = useLanguage();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push("/login");
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const supabase = getSupabaseClient();
        const { data } = await supabase
          .from("follows")
          .select("id,seller_id,sellers(id,store_name,slug,description,logo_url,status)")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false });
        if (!cancelled) setItems((data || []).filter((r) => r.sellers));
      } catch {
        // Empty state covers errors.
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user, router]);

  const unfollow = async (followId) => {
    try {
      const supabase = getSupabaseClient();
      await supabase.from("follows").delete().eq("id", followId).eq("user_id", user.id);
      setItems((list) => list.filter((r) => r.id !== followId));
    } catch {
      // Keep the row on failure.
    }
  };

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100">{t("folPage.title")}</h1>
      {loading ? (
        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-36 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 p-8 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400">{t("folPage.empty")}</p>
          <Link
            href="/stores"
            className="mt-4 inline-block rounded-full bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
          >
            {t("folPage.browse")}
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((r) => (
            <article key={r.id} className="flex gap-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-sm">
              {safeImageUrl(r.sellers.logo_url) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={safeImageUrl(r.sellers.logo_url)}
                  alt={r.sellers.store_name}
                  loading="lazy"
                  className="h-16 w-16 shrink-0 rounded-2xl bg-slate-100 dark:bg-slate-800 object-cover"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-2xl font-black text-white"
                >
                  {r.sellers.store_name.charAt(0)}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-base font-extrabold text-slate-900 dark:text-slate-100">
                  <Link href={`/stores/${r.sellers.slug}`} className="hover:text-emerald-700 dark:hover:text-emerald-400">
                    {r.sellers.store_name}
                  </Link>
                </h2>
                {r.sellers.description && (
                  <p className="mt-1 line-clamp-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
                    {r.sellers.description}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => unfollow(r.id)}
                  className="mt-2 h-9 rounded-xl border border-slate-200 dark:border-slate-700 px-4 text-xs font-bold text-slate-600 dark:text-slate-400 hover:border-red-300 hover:text-red-600 dark:hover:text-red-400"
                >
                  {t("folPage.unfollow")}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}

export default function FollowingPage() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
          <Header />
          <FollowingContent />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
