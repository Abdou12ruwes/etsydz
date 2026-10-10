"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/LanguageProvider";
import CategoryGrid from "@/components/CategoryGrid";
import { categoryName, loadCategoriesWithCounts } from "@/lib/categories";

// Keep categoryName importable from here so existing importers of
// "@/components/CategoriesSection" keep working unchanged.
export { categoryName };

export default function CategoriesSection() {
  const { t } = useLanguage();
  const [state, setState] = useState({ status: "loading", items: [] });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setState({ status: "loading", items: [] });
      try {
        const items = await loadCategoriesWithCounts();
        if (!cancelled) setState({ status: "ready", items });
      } catch {
        if (!cancelled) setState({ status: "error", items: [] });
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6" aria-labelledby="categories-heading">
      <div className="mb-5 text-center">
        <h2 id="categories-heading" className="text-xl font-black text-slate-900 dark:text-slate-100 sm:text-2xl">
          {t("categories.title")}
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 sm:text-sm">{t("categories.subtitle")}</p>
      </div>

      {state.status === "loading" && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-6" aria-busy="true">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-20 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
          ))}
        </div>
      )}

      {state.status === "error" && (
        <div className="mx-auto max-w-md rounded-2xl border border-red-200 bg-red-50 dark:bg-red-950 p-6 text-center">
          <p className="text-sm font-medium text-red-700 dark:text-red-400">{t("categories.error")}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-3 rounded-full bg-red-600 px-5 py-2 text-sm font-bold text-white hover:bg-red-700"
          >
            {t("common.retry")}
          </button>
        </div>
      )}

      {state.status === "ready" && state.items.length === 0 && (
        <p className="text-center text-sm text-slate-500 dark:text-slate-400">{t("categories.empty")}</p>
      )}

      {state.status === "ready" && state.items.length > 0 && (
        <>
          <CategoryGrid items={state.items} showCounts />
          <div className="mt-5 text-center">
            <Link
              href="/categories"
              className="inline-block rounded-full border border-slate-200 dark:border-slate-700 px-6 py-2.5 text-sm font-bold text-emerald-700 dark:text-emerald-400 transition-colors hover:border-emerald-500"
            >
              {t("categories.viewAll")}
            </Link>
          </div>
        </>
      )}
    </section>
  );
}