"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/components/LanguageProvider";

export default function Hero() {
  const { t } = useLanguage();
  const [query, setQuery] = useState("");
  const router = useRouter();

  const submitSearch = (e) => {
    e.preventDefault();
    router.push(`/products?search=${encodeURIComponent(query.trim())}`);
  };

  return (
    <section className="relative overflow-hidden bg-slate-950">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_80%_at_80%_10%,rgba(16,185,129,0.25),transparent),radial-gradient(50%_70%_at_10%_90%,rgba(245,158,11,0.18),transparent)]"
      />
      <div className="relative mx-auto flex max-w-7xl flex-col items-center px-4 py-20 text-center sm:px-6 sm:py-28">
        <span className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-xs font-semibold text-emerald-300">
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          {t("hero.badge")}
        </span>
        <h1 className="anim-fade-up max-w-3xl text-4xl font-black leading-[1.15] tracking-tight text-white sm:text-6xl sm:leading-[1.1]" style={{ animationDelay: "60ms" }}>
          {t("hero.title")}
        </h1>
        <p className="anim-fade-up mt-5 max-w-2xl text-base leading-7 text-slate-300 sm:text-lg sm:leading-8" style={{ animationDelay: "140ms" }}>
          {t("hero.subtitle")}
        </p>

        <form onSubmit={submitSearch} className="anim-fade-up mt-8 w-full max-w-2xl" style={{ animationDelay: "220ms" }} role="search">
          <div className="flex flex-col gap-2 rounded-2xl bg-white dark:bg-slate-900 p-2 shadow-xl sm:flex-row sm:items-center sm:rounded-full sm:py-2 sm:ps-5">
            <label htmlFor="hero-search" className="sr-only">
              {t("search.label")}
            </label>
            <input
              id="hero-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("hero.searchPlaceholder")}
              className="h-12 min-w-0 flex-1 bg-transparent px-3 text-sm text-slate-900 dark:text-slate-100 outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500"
            />
            <button
              type="submit"
              className="h-12 shrink-0 rounded-xl bg-emerald-600 px-7 text-sm font-bold text-white transition-colors hover:bg-emerald-700 sm:rounded-full"
            >
              {t("nav.search")}
            </button>
          </div>
        </form>

        <div className="anim-fade-up mt-6 flex flex-wrap items-center justify-center gap-2.5" style={{ animationDelay: "300ms" }} aria-label="Browse by type">
          <Link
            href="/products?type=digital"
            className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-5 py-2.5 text-sm font-bold text-white backdrop-blur transition-colors hover:bg-white/20"
          >
            <span aria-hidden="true">▣</span>
            {t("hero.digital")}
          </Link>
          <Link
            href="/products?type=physical"
            className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-5 py-2.5 text-sm font-bold text-white backdrop-blur transition-colors hover:bg-white/20"
          >
            <span aria-hidden="true">▤</span>
            {t("hero.physical")}
          </Link>
        </div>

        <div className="anim-fade-up mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row" style={{ animationDelay: "360ms" }}>
          <Link
            href="/products"
            className="pressable rounded-full bg-white dark:bg-slate-900 px-8 py-3.5 text-sm font-bold text-slate-900 dark:text-slate-100 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {t("hero.ctaPrimary")}
          </Link>
          <Link
            href="/sell"
            className="pressable rounded-full border border-white/25 px-8 py-3.5 text-sm font-bold text-white transition-colors hover:bg-white/10"
          >
            {t("hero.ctaSecondary")}
          </Link>
        </div>

        <p className="mt-5 text-xs text-slate-400 dark:text-slate-500">{t("hero.note")}</p>
      </div>
    </section>
  );
}
