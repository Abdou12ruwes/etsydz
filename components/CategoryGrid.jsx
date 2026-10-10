"use client";

import Link from "next/link";
import { useLanguage } from "@/components/LanguageProvider";
import { categoryName } from "@/lib/categories";

// Icon placeholders rotate per category (categories table has no icon
// column today; admins manage names only).
const ICONS = ["◈", "⬣", "⬢", "✦", "❖", "⬔"];

export default function CategoryGrid({ items, showCounts = true }) {
  const { lang, t } = useLanguage();
  if (!items || items.length === 0) return null;

  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-6">
      {items.map((cat, i) => (
        <Link
          key={cat.id}
          href={`/products?category=${encodeURIComponent(cat.slug)}`}
          className="group rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-center shadow-sm transition-all hover:-translate-y-0.5 hover:border-emerald-500 hover:shadow-md"
        >
          <span
            aria-hidden="true"
            className="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950 text-base text-emerald-700 dark:text-emerald-400 transition-colors group-hover:bg-emerald-600 group-hover:text-white"
          >
            {ICONS[i % ICONS.length]}
          </span>
          <span className="block text-xs font-bold leading-5 text-slate-900 dark:text-slate-100">
            {categoryName(cat, lang)}
          </span>
          {showCounts && (
            <span className="mt-0.5 block text-[11px] font-medium text-slate-400 dark:text-slate-500">
              {cat.count} {cat.count === 1 ? t("categories.product") : t("categories.products")}
            </span>
          )}
        </Link>
      ))}
    </div>
  );
}