"use client";

import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/components/LanguageProvider";

function AnimatedNumber({ value }) {
  const [display, setDisplay] = useState(0);
  const shown = useRef(0);
  useEffect(() => {
    const from = shown.current;
    const to = Number(value) || 0;
    if (from === to) {
      setDisplay(to);
      return;
    }
    const steps = 24;
    const delta = (to - from) / steps;
    let i = 0;
    const id = setInterval(() => {
      i += 1;
      const v = i >= steps ? to : Math.round(from + delta * i);
      setDisplay(v);
      if (i >= steps) {
        shown.current = to;
        clearInterval(id);
      }
    }, 30);
    return () => clearInterval(id);
  }, [value]);
  return <>{display.toLocaleString()}</>;
}

// Public marketplace statistics. Aggregates only (no login required).
// Refreshes on mount and every 60s; values always come from /api/public-stats.
export default function StatsSection() {
  const { t } = useLanguage();
  const [stats, setStats] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch("/api/public-stats");
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled) setStats(data);
      } catch {
        // Section stays hidden on error rather than showing fake numbers.
      }
    };
    load();
    const id = setInterval(load, 60000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  if (!stats) return null;

  const cards = [
    { icon: "👥", label: t("stats.visitors"), value: stats.visitors },
    { icon: "🛍️", label: t("stats.sellers"), value: stats.registeredSellers },
    { icon: "👤", label: t("stats.users"), value: stats.registeredUsers },
    { icon: "🏪", label: t("stats.stores"), value: stats.stores },
    { icon: "📦", label: t("stats.products"), value: stats.products },
  ];

  return (
    <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6" aria-labelledby="stats-heading">
      <div className="mb-8 text-center">
        <h2 id="stats-heading" className="text-2xl font-black text-slate-900 dark:text-slate-100 sm:text-3xl">
          {t("stats.title")}
        </h2>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 sm:text-base">{t("stats.subtitle")}</p>
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {cards.map((c) => (
          <div
            key={c.label}
            className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 text-center shadow-sm transition-shadow hover:shadow-md"
          >
            <span aria-hidden="true" className="text-2xl">{c.icon}</span>
            <p className="mt-2 text-2xl font-black tabular-nums text-slate-900 dark:text-slate-100 sm:text-3xl">
              <AnimatedNumber value={c.value} />
            </p>
            <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400 sm:text-sm">{c.label}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
