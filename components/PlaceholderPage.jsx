"use client";

import Link from "next/link";
import { useLanguage } from "@/components/LanguageProvider";

export default function PlaceholderPage({ titleKey, textKey }) {
  const { t } = useLanguage();

  return (
    <main className="mx-auto flex max-w-3xl flex-col items-center px-4 py-20 text-center sm:px-6">
      <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100 sm:text-3xl">{t(titleKey)}</h1>
      {textKey && (
        <p className="mt-4 max-w-xl text-sm leading-7 text-slate-500 dark:text-slate-400 sm:text-base">
          {t(textKey)}
        </p>
      )}
      <p className="mt-3 text-sm text-slate-400 dark:text-slate-500">{t("placeholder.soon")}</p>
      <Link
        href="/"
        className="mt-8 rounded-full bg-emerald-600 px-7 py-3 text-sm font-bold text-white transition-colors hover:bg-emerald-700"
      >
        {t("placeholder.back")}
      </Link>
    </main>
  );
}
