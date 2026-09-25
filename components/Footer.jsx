"use client";

import Link from "next/link";
import { useLanguage } from "@/components/LanguageProvider";
import { LOCALES } from "@/lib/i18n";

export default function Footer() {
  const { lang, setLang, t } = useLanguage();

  return (
    <footer className="border-t border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-lg font-black text-white">
              E
            </span>
            <span className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">Etsydz</span>
          </div>
          <p className="mt-3 text-sm leading-6 text-slate-500 dark:text-slate-400">{t("footer.tagline")}</p>
        </div>

        <nav aria-label="Footer">
          <h3 className="mb-3 text-sm font-extrabold text-slate-900 dark:text-slate-100">Etsydz</h3>
          <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
            <li><Link href="/about" className="hover:text-emerald-700 dark:hover:text-emerald-400">{t("footer.about")}</Link></li>
            <li><Link href="/categories" className="hover:text-emerald-700 dark:hover:text-emerald-400">{t("footer.categories")}</Link></li>
            <li><Link href="/sell" className="hover:text-emerald-700 dark:hover:text-emerald-400">{t("footer.sell")}</Link></li>
            <li><Link href="/about" className="hover:text-emerald-700 dark:hover:text-emerald-400">{t("footer.contact")}</Link></li>
            <li><Link href="/complaints" className="hover:text-emerald-700 dark:hover:text-emerald-400">{t("cmp.title")}</Link></li>
            <li><Link href="/market-intelligence" className="hover:text-emerald-700 dark:hover:text-emerald-400">{t("mi.title")}</Link></li>
            <li><Link href="/collaborations" className="hover:text-emerald-700 dark:hover:text-emerald-400">{t("collab.title")}</Link></li>
          </ul>
        </nav>

        <nav aria-label="Legal">
          <h3 className="mb-3 text-sm font-extrabold text-slate-900 dark:text-slate-100">Etsydz</h3>
          <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
            <li><Link href="/about" className="hover:text-emerald-700 dark:hover:text-emerald-400">{t("footer.privacy")}</Link></li>
            <li><Link href="/about" className="hover:text-emerald-700 dark:hover:text-emerald-400">{t("footer.terms")}</Link></li>
          </ul>
        </nav>

        <div>
          <h3 className="mb-3 text-sm font-extrabold text-slate-900 dark:text-slate-100">Etsydz</h3>
          <select
            value={lang}
            onChange={(e) => setLang(e.target.value)}
            aria-label="Language"
            className="h-10 w-full max-w-[200px] cursor-pointer rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-medium text-slate-700 dark:text-slate-300 outline-none focus:border-emerald-500"
          >
            {LOCALES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="border-t border-slate-200 dark:border-slate-700">
        <p className="mx-auto max-w-7xl px-4 py-5 text-center text-xs text-slate-500 dark:text-slate-400 sm:px-6">
          {t("footer.rights")}
        </p>
      </div>
    </footer>
  );
}
