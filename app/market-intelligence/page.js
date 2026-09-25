"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ProductCard from "@/components/ProductCard";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { StatCard, Section, HBar, Empty, PeriodFilter, TypeFilter } from "@/components/MarketIntelligence/widgets";
import ActivityChart from "@/components/MarketIntelligence/ActivityChart";

function IntelligenceContent() {
  const { t } = useLanguage();
  const [days, setDays] = useState(7);
  const [type, setType] = useState("all");
  const [state, setState] = useState({ status: "loading", data: null });
  const [stores, setStores] = useState({});

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setState({ status: "loading", data: null });
      try {
        const res = await fetch(`/api/market-intelligence?days=${days}&type=${type}`);
        if (!res.ok) throw new Error("unavailable");
        const data = await res.json();
        if (cancelled) return;
        // Seller names for trending cards (public store names only).
        const ids = [...new Set([...(data.trendingProducts || []), ...(data.topProducts || [])].map((p) => p.seller_id).filter(Boolean))];
        let map = {};
        if (ids.length > 0) {
          try {
            const supabase = getSupabaseClient();
            const { data: sellers } = await supabase.from("public_sellers").select("id,store_name").in("id", ids);
            for (const s of sellers || []) map[s.id] = s.store_name;
          } catch {
            // Names are decorative; the page works without them.
          }
        }
        if (!cancelled) {
          setStores(map);
          setState({ status: "ready", data });
        }
      } catch {
        if (!cancelled) setState({ status: "error", data: null });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [days, type]);

  const d = state.data;
  const maxCat = Math.max(1, ...(d?.topCategories || []).map((c) => c.views));
  const maxPrice = Math.max(1, ...(d?.priceRanges || []).map((r) => r.views));

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
      <h1 className="text-center text-2xl font-black tracking-tight text-slate-900 dark:text-slate-100 sm:text-3xl">
        {t("mi.title")}
      </h1>
      <p className="mx-auto mt-2 max-w-2xl text-center text-sm leading-7 text-slate-500 dark:text-slate-400">
        {t("mi.subtitle")}
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <PeriodFilter value={days} onChange={setDays} />
        <TypeFilter value={type} onChange={setType} />
      </div>

      {state.status === "loading" && (
        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5" aria-busy="true">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />
          ))}
        </div>
      )}

      {state.status === "error" && (
        <div className="mx-auto mt-8 max-w-md rounded-2xl border border-red-200 bg-red-50 dark:bg-red-950 p-6 text-center">
          <p className="text-sm font-medium text-red-700 dark:text-red-400">{t("products.error")}</p>
          <button type="button" onClick={() => window.location.reload()} className="mt-3 rounded-full bg-red-600 px-5 py-2 text-sm font-bold text-white">
            {t("common.retry")}
          </button>
        </div>
      )}

      {state.status === "ready" && d && (
        <>
          <Section id="mi-overview" title={t("mi.overview")}>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <StatCard label={t("mi.products")} value={(d.marketplace.totalProducts || 0).toLocaleString()} />
              <StatCard label={t("mi.sellers")} value={(d.marketplace.totalSellers || 0).toLocaleString()} />
              <StatCard label={t("mi.stores")} value={(d.marketplace.totalStores || 0).toLocaleString()} />
              <StatCard label={t("mi.digital")} value={(d.marketplace.digitalProducts || 0).toLocaleString()} />
              <StatCard label={t("mi.material")} value={(d.marketplace.materialProducts || 0).toLocaleString()} />
            </div>
          </Section>

          <Section id="mi-trending" title={t("mi.trending")}>
            {d.trendingProducts.length === 0 ? (
              <Empty />
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {d.trendingProducts.slice(0, 8).map((p) => (
                  <ProductCard
                    key={p.id}
                    product={{
                      ...p,
                      description: null,
                      tags: [],
                      external_checkout_url: null,
                    }}
                    storeName={stores[p.seller_id]}
                  />
                ))}
              </div>
            )}
          </Section>

          <Section id="mi-categories" title={t("mi.categories")}>
            {d.topCategories.length === 0 ? (
              <Empty />
            ) : (
              <div className="grid gap-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-sm sm:grid-cols-2">
                {d.topCategories.slice(0, 6).map((c) => (
                  <div key={c.id}>
                    <HBar label={`${c.name} · ${c.products}`} value={c.views} max={maxCat} suffix={t("mi.views")} />
                    <p className="mt-1 ps-0 text-[11px] text-slate-400">
                      {c.clicks} {t("mi.clicks")} · {c.favs} {t("mi.favs")}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Section>

          <Section id="mi-types" title={t("mi.types")}>
            <div className="grid gap-4 sm:grid-cols-2">
              {["digital", "material"].map((k) => {
                const v = d.typePerformance?.[k] || { products: 0, views: 0, clicks: 0, favs: 0 };
                return (
                  <div key={k} className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-sm">
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">{t(`mi.${k}`)}</h3>
                    <div className="mt-3 grid grid-cols-2 gap-3 text-center">
                      <StatCard label={t("mi.products")} value={(v.products || 0).toLocaleString()} />
                      <StatCard label={t("mi.views")} value={(v.views || 0).toLocaleString()} />
                      <StatCard label={t("mi.clicks")} value={(v.clicks || 0).toLocaleString()} />
                      <StatCard label={t("mi.favs")} value={(v.favs || 0).toLocaleString()} />
                    </div>
                  </div>
                );
              })}
            </div>
          </Section>

          <Section id="mi-prices" title={t("mi.prices")}>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-sm">
              <div className="grid gap-4 sm:grid-cols-2">
                {d.priceRanges.map((r) => (
                  <HBar
                    key={r.label}
                    label={`${t({ free: "mi.rFree", p1_999: "mi.r1", p1000_4999: "mi.r2", p5000_9999: "mi.r3", p10000_plus: "mi.r4" }[r.label] || "mi.r4")} · ${r.products}`}
                    value={r.views}
                    max={maxPrice}
                    suffix={t("mi.views")}
                  />
                ))}
              </div>
            </div>
          </Section>

          <Section id="mi-flash" title={t("mi.flash")}>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-2">
              <StatCard label={t("mi.activeDeals")} value={(d.flashDeals?.active || 0).toLocaleString()} />
              <StatCard label={t("mi.dealProducts")} value={(d.flashDeals?.products || 0).toLocaleString()} />
            </div>
          </Section>

          <Section id="mi-activity" title={t("mi.activity")}>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm sm:p-6">
              <div className="mb-3 flex flex-wrap gap-4 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span><i className="me-1 inline-block h-2.5 w-2.5 rounded-sm bg-emerald-500" />{t("mi.views")}</span>
                <span><i className="me-1 inline-block h-2.5 w-2.5 rounded-sm bg-amber-500" />{t("mi.clicks")}</span>
              </div>
              <ActivityChart points={d.daily || []} />
            </div>
          </Section>

          <div className="mt-8 text-center">
            <Link href="/deals" className="text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">
              {t("deal.title")} →
            </Link>
          </div>
        </>
      )}
    </main>
  );
}

export default function MarketIntelligencePage() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
          <Header />
          <IntelligenceContent />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
