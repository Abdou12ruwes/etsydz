"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/LanguageProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";

export function categoryName(cat, lang) {
  if (lang === "ar") return cat.name_ar || cat.name_en || cat.slug;
  if (lang === "fr") return cat.name_fr || cat.name_en || cat.slug;
  return cat.name_en || cat.slug;
}

export default function CategoriesSection() {
  const { lang, t } = useLanguage();
  const [state, setState] = useState({ status: "loading", items: [] });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setState({ status: "loading", items: [] });
      try {
        const supabase = getSupabaseClient();
        if (!supabase) throw new Error("Supabase not configured");
        const { data, error } = await supabase
          .from("categories")
          .select("id,name_ar,name_fr,name_en,slug")
          .order("created_at", { ascending: true });
        if (error) throw error;
        if (!cancelled) setState({ status: "ready", items: data || [] });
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
    <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6" aria-labelledby="categories-heading">
      <div className="mb-8 text-center">
        <h2 id="categories-heading" className="text-2xl font-black text-slate-900 dark:text-slate-100 sm:text-3xl">
          {t("categories.title")}
        </h2>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 sm:text-base">{t("categories.subtitle")}</p>
      </div>

      {state.status === "loading" && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6" aria-busy="true">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />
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
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {state.items.map((cat, i) => (
            <Link
              key={cat.id}
              href={`/products?category=${encodeURIComponent(cat.slug)}`}
              className="group rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 text-center shadow-sm transition-all hover:-translate-y-0.5 hover:border-emerald-500 hover:shadow-md"
            >
              <span
                aria-hidden="true"
                className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 dark:bg-emerald-950 text-xl text-emerald-700 dark:text-emerald-400 transition-colors group-hover:bg-emerald-600 group-hover:text-white"
              >
                {["◈", "⬣", "⬢", "✦", "❖", "⬔"][i % 6]}
              </span>
              <span className="block text-sm font-bold text-slate-900 dark:text-slate-100">
                {categoryName(cat, lang)}
              </span>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
