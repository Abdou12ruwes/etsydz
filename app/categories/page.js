"use client";

import { useEffect, useState } from "react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import CategoryGrid from "@/components/CategoryGrid";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider } from "@/components/AuthProvider";
import { loadCategoriesWithCounts } from "@/lib/categories";

function CategoriesContent() {
  const { t } = useLanguage();
  // loading | error | ready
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
    <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
      <Header />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-14 sm:px-6">
        <div className="mb-10 text-center">
          <h1 className="text-3xl font-black text-slate-900 dark:text-slate-100 sm:text-4xl">
            {t("page.categoriesTitle")}
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-slate-500 dark:text-slate-400 sm:text-base">
            {t("categories.subtitle")}
          </p>
        </div>

        {state.status === "loading" && (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4" aria-busy="true">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-32 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />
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
          <CategoryGrid items={state.items} showCounts />
        )}
      </main>
      <Footer />
    </div>
  );
}

export default function CategoriesPage() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <CategoriesContent />
      </AuthProvider>
    </LanguageProvider>
  );
}