"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { StatCard, Section, Empty, PeriodFilter } from "@/components/MarketIntelligence/widgets";

function pctChange(cur, prev) {
  if (!prev || prev <= 0) return cur > 0 ? 100 : 0;
  return Math.round(((cur - prev) / prev) * 100);
}

// UI defensive safety: never assume the API sent a real number.
// Only finite numbers pass through; missing/invalid metrics render as 0.
function toNum(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function formatNumber(value) {
  return toNum(value).toLocaleString();
}

function SellerIntelContent() {
  const { t } = useLanguage();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [days, setDays] = useState(7);
  const [state, setState] = useState({ status: "loading", data: null });

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push("/login");
      return;
    }
    let cancelled = false;
    (async () => {
      setState({ status: "loading", data: null });
      try {
        const supabase = getSupabaseClient();
        const { data: session } = await supabase.auth.getSession();
        const token = session?.session?.access_token;
        if (!token) {
          router.push("/login");
          return;
        }
        const res = await fetch(`/api/seller/intelligence?days=${days}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) {
          router.push("/login");
          return;
        }
        if (!res.ok) throw new Error("failed");
        const data = await res.json();
        if (!cancelled) setState({ status: "ready", data });
      } catch {
        if (!cancelled) setState({ status: "error", data: null });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user, router, days]);

  if (state.status === "loading") {
    return (
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-14 text-center sm:px-6">
        <p className="text-sm text-slate-500 dark:text-slate-400">{t("dash.loading")}</p>
      </main>
    );
  }

  if (state.status === "error" || !state.data) {
    return (
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-14 text-center sm:px-6">
        <p className="text-sm text-slate-500 dark:text-slate-400">{t("products.error")}</p>
        <button type="button" onClick={() => window.location.reload()} className="mt-3 rounded-full bg-red-600 px-5 py-2 text-sm font-bold text-white">
          {t("common.retry")}
        </button>
      </main>
    );
  }

  const rawProducts = Array.isArray(state.data.products) ? state.data.products : [];
  const benchmarks = state.data.benchmarks && typeof state.data.benchmarks === "object" ? state.data.benchmarks : {};
  const totals = state.data.totals && typeof state.data.totals === "object"
    ? {
        views: toNum(state.data.totals.views),
        clicks: toNum(state.data.totals.clicks),
        favs: toNum(state.data.totals.favs),
        reviews: toNum(state.data.totals.reviews),
      }
    : { views: 0, clicks: 0, favs: 0, reviews: 0 };
  const products = rawProducts.filter((p) => p && typeof p === "object");
  const top = [...products].sort((a, b) => toNum(b.views) - toNum(a.views)).slice(0, 10);

  // Factual, rule-based signals derived only from the numbers above.
  const signals = [];
  for (const p of products) {
    const views = toNum(p.views);
    const clicks = toNum(p.clicks);
    const favs = toNum(p.favs);
    if (views >= 20 && views > 0 && clicks / views < 0.02) {
      signals.push({ id: `${p.id}-clicks`, text: `${p.title} — ${t("mi.nHighViews")}` });
    }
    if (favs >= 5 && p.product_type === "physical" && toNum(p.stock_quantity) <= 5) {
      signals.push({ id: `${p.id}-stock`, text: `${p.title} — ${t("mi.nLowStock")}` });
    }
    const bench = p.category_id ? benchmarks[p.category_id] : null;
    const avgViews = bench ? toNum(bench.avgViews) : 0;
    if (bench && toNum(bench.products) <= 3 && avgViews >= 20 && views >= avgViews) {
      signals.push({ id: `${p.id}-cat`, text: `${p.title} — ${t("mi.nHotCategory")}` });
    }
    if (signals.length >= 6) break;
  }

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-slate-100">
          {t("mi.sellerTitle")}
        </h1>
        <span className="ms-auto">
          <PeriodFilter value={days} onChange={setDays} />
        </span>
      </div>

      <Section id="mi-totals" title={t("mi.overview")}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard label={t("mi.views")} value={formatNumber(totals.views)} />
          <StatCard label={t("mi.clicks")} value={formatNumber(totals.clicks)} />
          <StatCard label={t("mi.favs")} value={formatNumber(totals.favs)} />
          <StatCard
            label={t("mi.clickRate")}
            value={totals.views > 0 ? `${((totals.clicks / totals.views) * 100).toFixed(1)}%` : "–"}
          />
        </div>
      </Section>

      <Section id="mi-myproducts" title={t("mi.myProducts")}>
        {products.length === 0 ? (
          <Empty />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
            <table className="w-full min-w-[640px] text-start text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                  <th scope="col" className="px-4 py-3 text-start font-bold">{t("prod.title")}</th>
                  <th scope="col" className="px-4 py-3 text-end font-bold">{t("mi.views")}</th>
                  <th scope="col" className="px-4 py-3 text-end font-bold">{t("mi.viewsGrowth")}</th>
                  <th scope="col" className="px-4 py-3 text-end font-bold">{t("mi.clicks")}</th>
                  <th scope="col" className="px-4 py-3 text-end font-bold">{t("mi.favs")}</th>
                  <th scope="col" className="px-4 py-3 text-end font-bold">{t("mi.benchmark")}</th>
                </tr>
              </thead>
              <tbody>
                {top.map((p) => {
                  const bench = p.category_id ? benchmarks[p.category_id] : null;
                  const growth = pctChange(toNum(p.views), toNum(p.prevViews));
                  return (
                    <tr key={p.id} className="border-b border-slate-100 dark:border-slate-800 last:border-0">
                      <td className="max-w-[220px] truncate px-4 py-3 font-bold text-slate-800 dark:text-slate-200">
                        <Link href={`/products/${p.slug}`} className="hover:text-emerald-700 hover:underline">
                          {p.title}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-end font-black tabular-nums">{formatNumber(p.views)}</td>
                      <td className={`px-4 py-3 text-end font-bold tabular-nums ${growth > 0 ? "text-emerald-600" : "text-slate-400"}`}>
                        {growth > 0 ? `+${growth}%` : `${growth}%`}
                      </td>
                      <td className="px-4 py-3 text-end tabular-nums">{formatNumber(p.clicks)}</td>
                      <td className="px-4 py-3 text-end tabular-nums">{formatNumber(p.favs)}</td>
                      <td className="px-4 py-3 text-end tabular-nums text-slate-500">
                        {bench ? formatNumber(bench.avgViews) : "–"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section id="mi-insights" title={t("mi.insights")}>
        {signals.length === 0 ? (
          <Empty />
        ) : (
          <ul className="space-y-2">
            {signals.map((s) => (
              <li key={s.id} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3 text-sm text-slate-700 dark:text-slate-300">
                {s.text}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Link href="/seller" className="mt-8 inline-block text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">
        ← {t("dash.title")}
      </Link>
    </main>
  );
}

export default function SellerIntelPage() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
          <Header />
          <SellerIntelContent />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
