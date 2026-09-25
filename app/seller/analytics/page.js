"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";

const PERIODS = [
  { key: "p7", days: 7 },
  { key: "p30", days: 30 },
  { key: "p90", days: 90 },
  { key: "pyear", days: 365 },
  { key: "pall", days: null },
];

function dayKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// Grouped daily bars, pure SVG (no chart dependency). Responsive via viewBox.
function Bars({ buckets, series }) {
  const max = Math.max(1, ...buckets.flatMap((b) => series.map((s) => b[s.key])));
  const W = 640;
  const H = 220;
  const pad = 28;
  const n = Math.max(1, buckets.length);
  const gw = (W - pad * 2) / n;
  const bw = Math.min(18, (gw - 6) / series.length);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full text-slate-200 dark:text-slate-700" role="img" aria-label="chart">
      {[0.25, 0.5, 0.75, 1].map((f) => (
        <line
          key={f}
          x1={pad}
          x2={W - 8}
          y1={H - pad - (H - pad * 2) * f}
          y2={H - pad - (H - pad * 2) * f}
          stroke="currentColor"
          strokeWidth="1"
        />
      ))}
      {buckets.map((b, i) => (
        <g key={b.label}>
          {series.map((s, j) => {
            const h = ((H - pad * 2) * b[s.key]) / max;
            const x = pad + i * gw + (gw - bw * series.length) / 2 + j * bw;
            return (
              <rect
                key={s.key}
                x={x}
                y={H - pad - h}
                width={bw}
                height={Math.max(h, b[s.key] > 0 ? 2 : 0)}
                rx="2"
                fill={s.color}
              >
                <title>{`${b.label}: ${s.label} ${b[s.key]}`}</title>
              </rect>
            );
          })}
        </g>
      ))}
      <g fontSize="9" fill="currentColor" className="text-slate-500 dark:text-slate-400">
        {[buckets[0], buckets[Math.floor((n - 1) / 2)], buckets[n - 1]].map(
          (b, i) =>
            b && (
              <text key={i} x={pad + (W - pad * 2) * (i / 2)} y={H - 10} textAnchor="middle">
                {b.label}
              </text>
            )
        )}
      </g>
    </svg>
  );
}

function AnalyticsContent() {
  const { t } = useLanguage();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [period, setPeriod] = useState("p30");
  const [phase, setPhase] = useState("loading");
  const [sellerId, setSellerId] = useState(null);
  const [data, setData] = useState({ buckets: [], totals: null });

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push("/login");
      return;
    }
    let cancelled = false;
    (async () => {
      const supabase = getSupabaseClient();
      if (!supabase) {
        await Promise.resolve();
        if (!cancelled) setPhase("error");
        return;
      }
      const { data: seller } = await supabase
        .from("sellers")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle();
      if (cancelled) return;
      if (!seller) {
        setPhase("no-store");
        return;
      }
      setSellerId(seller.id);
      setPhase("ready");
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user, router]);

  useEffect(() => {
    if (!sellerId) return;
    let cancelled = false;
    (async () => {
      const supabase = getSupabaseClient();
      const days = PERIODS.find((p) => p.key === period)?.days ?? null;
      const since = days ? new Date(Date.now() - days * 86400000).toISOString() : null;
      const { data: prods } = await supabase.from("products").select("id").eq("seller_id", sellerId);
      const ids = (prods || []).map((p) => p.id);
      if (cancelled) return;
      if (ids.length === 0) {
        setData({ buckets: [], totals: { views: 0, clicks: 0, downloads: 0, reviews: 0, avg: null } });
        return;
      }
      const q = (table, cols) => {
        let query = supabase.from(table).select(cols).in("product_id", ids);
        if (since) query = query.gte("created_at", since);
        return query.limit(5000);
      };
      const [{ data: views }, { data: clicks }, { data: dls }, { data: revs }] = await Promise.all([
        q("product_views", "product_id,created_at"),
        q("buy_clicks", "product_id,created_at"),
        q("product_downloads", "product_id,created_at"),
        supabase.from("reviews").select("product_id,rating,created_at").in("product_id", ids).eq("status", "approved").limit(5000),
      ]);
      if (cancelled) return;
      // Bucketize: daily for <=31 days, weekly otherwise. Bounded in memory.
      const spanDays = days || 365;
      const bucketDays = spanDays <= 31 ? 1 : 7;
      const bucketCount = Math.min(52, Math.ceil(spanDays / bucketDays));
      const buckets = [];
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      start.setDate(start.getDate() - (bucketCount * bucketDays - 1));
      for (let i = 0; i < bucketCount; i++) {
        const d = new Date(start.getTime() + i * bucketDays * 86400000);
        buckets.push({ label: dayKey(d), time: d.getTime(), views: 0, clicks: 0, downloads: 0, reviews: 0 });
      }
      const put = (rows, key) => {
        for (const r of rows || []) {
          const tms = new Date(r.created_at).getTime();
          const idx = Math.floor((tms - start.getTime()) / (bucketDays * 86400000));
          if (idx >= 0 && idx < buckets.length) buckets[idx][key] += 1;
        }
      };
      put(views, "views");
      put(clicks, "clicks");
      put(dls, "downloads");
      put(revs, "reviews");
      const sum = (k) => buckets.reduce((s, b) => s + b[k], 0);
      const ratings = (revs || []).map((r) => r.rating);
      setData({
        buckets,
        totals: {
          views: sum("views"),
          clicks: sum("clicks"),
          downloads: sum("downloads"),
          reviews: ratings.length,
          avg: ratings.length ? (ratings.reduce((s, r) => s + r, 0) / ratings.length).toFixed(1) : null,
        },
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [sellerId, period]);

  const totals = data.totals || { views: 0, clicks: 0, downloads: 0, reviews: 0, avg: null };
  const conversion = totals.views > 0 ? ((totals.clicks / totals.views) * 100).toFixed(1) + "%" : "–";

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100">{t("an.title")}</h1>
        <label htmlFor="an-period" className="sr-only">{t("an.period")}</label>
        <select
          id="an-period"
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
          className="ms-auto h-10 cursor-pointer rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-medium outline-none focus:border-emerald-500"
        >
          {PERIODS.map((p) => (
            <option key={p.key} value={p.key}>{t(`an.${p.key}`)}</option>
          ))}
        </select>
      </div>

      {phase === "loading" && <p className="mt-10 text-center text-sm text-slate-500 dark:text-slate-400">{t("dash.loading")}</p>}
      {phase === "no-store" && (
        <div className="mt-10 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400">{t("dash.noStore")}</p>
          <Link href="/sell" className="mt-4 inline-block rounded-full bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white">
            {t("dash.createStore")}
          </Link>
        </div>
      )}
      {phase === "ready" && (
        <>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              [t("an.views"), totals.views],
              [t("an.clicks"), totals.clicks],
              [t("an.downloads"), totals.downloads],
              [t("an.reviews"), totals.reviews],
              [t("an.avgRating"), totals.avg || "–"],
              [t("an.conversion"), conversion],
            ].map(([label, value]) => (
              <div key={label} className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 text-center shadow-sm">
                <p className="text-xl font-black text-slate-900 dark:text-slate-100">{value}</p>
                <p className="mt-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">{label}</p>
              </div>
            ))}
          </div>
          <div className="mt-6 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm sm:p-6">
            <div className="mb-3 flex flex-wrap gap-4 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <span><i className="me-1 inline-block h-2.5 w-2.5 rounded-sm bg-emerald-500" />{t("an.views")}</span>
              <span><i className="me-1 inline-block h-2.5 w-2.5 rounded-sm bg-amber-500" />{t("an.clicks")}</span>
              <span><i className="me-1 inline-block h-2.5 w-2.5 rounded-sm bg-sky-500" />{t("an.downloads")}</span>
            </div>
            {data.buckets.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-400 dark:text-slate-500">{t("trash.empty")}</p>
            ) : (
              <Bars
                buckets={data.buckets}
                series={[
                  { key: "views", label: t("an.views"), color: "#10b981" },
                  { key: "clicks", label: t("an.clicks"), color: "#f59e0b" },
                  { key: "downloads", label: t("an.downloads"), color: "#0ea5e9" },
                ]}
              />
            )}
          </div>
          <Link href="/seller" className="mt-6 inline-block text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">
            ← {t("dash.title")}
          </Link>
        </>
      )}
    </main>
  );
}

export default function AnalyticsPage() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
          <Header />
          <AnalyticsContent />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
