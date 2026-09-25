"use client";

import { useLanguage } from "@/components/LanguageProvider";

export default function HowItWorks() {
  const { t } = useLanguage();
  const steps = [
    { n: "1", title: t("how.step1Title"), text: t("how.step1Text") },
    { n: "2", title: t("how.step2Title"), text: t("how.step2Text") },
    { n: "3", title: t("how.step3Title"), text: t("how.step3Text") },
  ];

  return (
    <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6" aria-labelledby="how-heading">
      <div className="mb-8 text-center">
        <h2 id="how-heading" className="text-2xl font-black text-slate-900 dark:text-slate-100 sm:text-3xl">
          {t("how.title")}
        </h2>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 sm:text-base">{t("how.subtitle")}</p>
      </div>
      <ol className="grid gap-5 md:grid-cols-3">
        {steps.map((s) => (
          <li
            key={s.n}
            className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 text-center shadow-sm"
          >
            <span
              aria-hidden="true"
              className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-600 text-lg font-black text-white"
            >
              {s.n}
            </span>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">{s.title}</h3>
            <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">{s.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
