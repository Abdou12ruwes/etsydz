"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { StatCard, Section, Empty, PeriodFilter, TypeFilter } from "@/components/MarketIntelligence/widgets";
import ActivityChart from "@/components/MarketIntelligence/ActivityChart";

function AdminIntelContent() {
  const { t } = useLanguage();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [days, setDays] = useState(7);
  const [type, setType] = useState("all");
  const [phase, setPhase] = useState("loading");
  const [data, setData] = useState(null);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push("/login");
      return;
    }
    let cancelled = false;
    (async () => {
      setPhase("loading");
      try {
        const supabase = getSupabaseClient();
        const { data: me } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
        if (cancelled) return;
        if (!me || me.role !== "admin") {
          setPhase("denied");
          return;
        }
        const res = await fetch(`/api/market-intelligence?days=${days}&type=${type}`);
        if (!res.ok) throw new Error("unavailable");
        const payload = await res.json();
        if (!cancelled) {
          setData(payload);
          setPhase("ready");
        }
      } catch {
        if (!cancelled) setPhase("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user, router, days, type]);

  if (phase === "loading") {
    return (
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-14 text-center sm:px-6">
        <p className="text-sm text-slate-500 dark:text-slate-400">{t("dash.loading")}</p>
      </main>
    );
  }

  if (phase === "denied" || phase === "error" || !data) {
    return (
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-20 text-center sm:px-6">
        <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
          {phase === "denied" ? t("admin.unauthorized") : t("products.error")}
        </p>
        <Link href="/admin" className="mt-6 inline-block rounded-full bg-emerald-600 px-7 py-3 text-sm font-bold text-white">
          {t("admin.backHome")}
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-slate-100">
          {t("mi.adminTitle")}
        </h1>
        <span className="ms-auto flex flex-wrap items-center gap-3">
          <PeriodFilter value={days} onChange={setDays} />
          <TypeFilter value={type} onChange={setType} />
        </span>
      </div>

      <Section id="mi-admin-overview" title={t("mi.overview")}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <StatCard label={t("mi.products")} value={(data.marketplace.totalProducts || 0).toLocaleString()} />
          <StatCard label={t("mi.sellers")} value={(data.marketplace.totalSellers || 0).toLocaleString()} />
          <StatCard label={t("mi.stores")} value={(data.marketplace.totalStores || 0).toLocaleString()} />
          <StatCard label={t("mi.digital")} value={(data.marketplace.digitalProducts || 0).toLocaleString()} />
          <StatCard label={t("mi.material")} value={(data.marketplace.materialProducts || 0).toLocaleString()} />
        </div>
      </Section>

      <Section id="mi-admin-activity" title={t("mi.activity")}>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm sm:p-6">
          <div className="mb-3 flex flex-wrap gap-4 text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span><i className="me-1 inline-block h-2.5 w-2.5 rounded-sm bg-emerald-500" />{t("mi.views")}</span>
            <span><i className="me-1 inline-block h-2.5 w-2.5 rounded-sm bg-amber-500" />{t("mi.clicks")}</span>
          </div>
          <ActivityChart points={data.daily || []} />
        </div>
      </Section>

      <Section id="mi-admin-trending" title={t("mi.trending")}>
        {data.trendingProducts.length === 0 ? (
          <Empty />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
            <table className="w-full min-w-[640px] text-start text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                  <th scope="col" className="px-4 py-3 text-start font-bold">{t("prod.title")}</th>
                  <th scope="col" className="px-4 py-3 text-end font-bold">{t("mi.views")}</th>
                  <th scope="col" className="px-4 py-3 text-end font-bold">{t("mi.clicks")}</th>
                  <th scope="col" className="px-4 py-3 text-end font-bold">{t("mi.favs")}</th>
                  <th scope="col" className="px-4 py-3 text-end font-bold">{t("mi.reviews")}</th>
                </tr>
              </thead>
              <tbody>
                {data.trendingProducts.map((p) => (
                  <tr key={p.id} className="border-b border-slate-100 dark:border-slate-800 last:border-0">
                    <td className="max-w-[240px] truncate px-4 py-3 font-bold text-slate-800 dark:text-slate-200">
                      <Link href={`/products/${p.slug}`} className="hover:text-emerald-700 hover:underline">
                        {p.title}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-end font-black tabular-nums">{p.views.toLocaleString()}</td>
                    <td className="px-4 py-3 text-end tabular-nums">{p.clicks.toLocaleString()}</td>
                    <td className="px-4 py-3 text-end tabular-nums">{p.favs.toLocaleString()}</td>
                    <td className="px-4 py-3 text-end tabular-nums">{p.reviews_total.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section id="mi-admin-flash" title={t("mi.flash")}>
        <div className="grid grid-cols-2 gap-3">
          <StatCard label={t("mi.activeDeals")} value={(data.flashDeals?.active || 0).toLocaleString()} />
          <StatCard label={t("mi.dealProducts")} value={(data.flashDeals?.products || 0).toLocaleString()} />
        </div>
      </Section>

      <Link href="/admin" className="mt-8 inline-block text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">
        ← {t("nav.admin")}
      </Link>
    </main>
  );
}

export default function AdminIntelPage() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
          <Header />
          <AdminIntelContent />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
