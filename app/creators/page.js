"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { safeImageUrl } from "@/lib/safeUrl";

function CreatorsContent() {
  const { t } = useLanguage();
  const [creators, setCreators] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const supabase = getSupabaseClient();
        const { data } = await supabase
          .from("creators")
          .select("slug,display_name,headline,skills,avatar_url")
          .eq("status", "active")
          .order("boosted_at", { ascending: false })
          .limit(48);
        if (!cancelled) setCreators(data || []);
      } catch {
        // Empty state covers errors.
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
      <div className="text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3.5 py-1.5 text-[11px] font-black text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-900">
          <span aria-hidden="true">✦</span>
          {t("svcAd.badge")}
        </span>
        <h1 className="mt-4 text-2xl font-black text-slate-900 dark:text-slate-100 sm:text-3xl">{t("creators.title")}</h1>
        <p className="mx-auto mt-3 max-w-2xl text-sm leading-7 text-slate-500 dark:text-slate-400">{t("creators.subtitle")}</p>
      </div>

      {loading ? (
        <p className="mt-10 text-center text-sm font-semibold text-slate-400">…</p>
      ) : creators.length === 0 ? (
        <div className="mt-10 rounded-3xl border border-dashed border-slate-300 px-6 py-14 text-center dark:border-slate-700">
          <p className="text-4xl" aria-hidden="true">🚀</p>
          <p className="mt-4 text-base font-black text-slate-700 dark:text-slate-200">{t("creators.empty")}</p>
          <Link
            href="/creator"
            className="mt-6 inline-block rounded-full bg-emerald-600 px-7 py-3 text-sm font-black text-white transition-colors hover:bg-emerald-700"
          >
            {t("creators.cta")}
          </Link>
        </div>
      ) : (
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {creators.map((c, idx) => {
            const skills = (Array.isArray(c.skills) ? c.skills : []).slice(0, 3);
            // The most recently boosted profile renders as a promoted ad card.
            const boosted = idx === 0;
            return (
              <li key={c.slug}>
                <Link
                  href={`/creators/${c.slug}`}
                  className={`group relative flex h-full flex-col rounded-3xl border bg-white p-5 transition-all hover:-translate-y-0.5 hover:shadow-md dark:bg-slate-900 ${
                    boosted
                      ? "border-emerald-500 ring-2 ring-emerald-400/60 dark:border-emerald-600"
                      : "border-slate-200 hover:border-emerald-400 dark:border-slate-700 dark:hover:border-emerald-700"
                  }`}
                >
                  {boosted && (
                    <span className="anim-ad-gradient absolute -top-3 start-5 rounded-full px-3 py-1 text-[11px] font-black text-white shadow">
                      ✦ {t("creators.promoted")}
                    </span>
                  )}
                  <span className="flex items-center gap-3">
                    {c.avatar_url && safeImageUrl(c.avatar_url) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={safeImageUrl(c.avatar_url)} alt="" className="h-14 w-14 shrink-0 rounded-2xl object-cover" />
                    ) : (
                      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-2xl font-black text-white" aria-hidden="true">
                        {(c.display_name || "?").trim().slice(0, 1)}
                      </span>
                    )}
                    <span className="min-w-0">
                      <span className="block truncate text-base font-black text-slate-900 dark:text-slate-100 group-hover:text-emerald-700 dark:group-hover:text-emerald-400">
                        {c.display_name}
                      </span>
                      {c.headline && (
                        <span className="mt-0.5 block truncate text-xs font-semibold text-slate-500 dark:text-slate-400">{c.headline}</span>
                      )}
                    </span>
                  </span>
                  {skills.length > 0 && (
                    <span className="mt-4 flex flex-wrap gap-2">
                      {skills.map((s) => (
                        <span key={s} className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {s}
                        </span>
                      ))}
                    </span>
                  )}
                  <span className="mt-auto pt-4 text-xs font-black text-emerald-700 dark:text-emerald-400">
                    {t("creators.view")} ←
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-12 text-center">
        <Link href="/creator" className="text-sm font-bold text-emerald-700 hover:underline dark:text-emerald-400">
          {t("creators.cta")} →
        </Link>
      </div>
    </main>
  );
}

export default function CreatorsPage() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-background">
          <Header />
          <CreatorsContent />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
