"use client";

import Link from "next/link";
import { useLanguage } from "@/components/LanguageProvider";

export default function SellerCta() {
  const { t } = useLanguage();

  return (
    <section className="mx-auto max-w-7xl px-4 pb-14 sm:px-6" aria-labelledby="sell-heading">
      <div className="relative overflow-hidden rounded-3xl bg-emerald-700 px-6 py-12 text-center sm:px-12">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_100%_at_50%_0%,rgba(255,255,255,0.15),transparent)]"
        />
        <h2 id="sell-heading" className="relative text-2xl font-black text-white sm:text-3xl">
          {t("sellerCta.title")}
        </h2>
        <p className="relative mx-auto mt-3 max-w-xl text-sm text-emerald-50 sm:text-base">
          {t("sellerCta.text")}
        </p>
        <Link
          href="/sell"
          className="relative mt-6 inline-block rounded-full bg-white dark:bg-slate-900 px-8 py-3 text-sm font-bold text-emerald-800 dark:text-emerald-300 transition-colors hover:bg-emerald-50 dark:hover:bg-emerald-950"
        >
          {t("sellerCta.button")}
        </Link>
      </div>
    </section>
  );
}
