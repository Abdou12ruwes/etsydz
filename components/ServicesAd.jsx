"use client";

import Link from "next/link";
import { useLanguage } from "@/components/LanguageProvider";
import Reveal from "@/components/Reveal";

// Ad space for people who offer digital-product creation services (design,
// writing, video, courses, code). Hexagons are CSS clip-paths: the shell is
// a gradient ring (padding trick), the inner panel holds the label and
// carries a periodic gloss sweep. Rows interlock like a honeycomb: a
// centered row of 3 under a row of 4 lands exactly between them, and the
// negative margin matches a regular hexagon's 0.25·height row overlap.
const SERVICES = [
  { key: "svcAd.books", icon: "📚" },
  { key: "svcAd.design", icon: "🎨" },
  { key: "svcAd.video", icon: "🎬" },
  { key: "svcAd.courses", icon: "🎓" },
  { key: "svcAd.code", icon: "💻" },
  { key: "svcAd.content", icon: "✍️" },
];

function Hex({ icon, label, cta = false, href = "/sell", delayMs = 0, floatDelay = 0 }) {
  const { t } = useLanguage();
  const full = t(label);

  return (
    <Reveal delayMs={delayMs}>
      <Link
        href={href}
        aria-label={cta ? t("svcAd.cta") : full}
        title={cta ? t("svcAd.cta") : full}
        className="group block w-[78px] h-[90px] sm:w-[118px] sm:h-[136px] lg:w-[140px] lg:h-[162px] transition-transform duration-300 hover:-translate-y-1 hover:scale-105"
      >
        {/* Floats gently; the hover transform lives on the link above so the
            two animations never fight over the same transform. */}
        <span className="anim-hex-float block h-full w-full" style={{ animationDelay: `${floatDelay}s` }}>
          <span
            className={`block h-full w-full p-[3px] ${
              cta
                ? "anim-ad-gradient bg-gradient-to-br from-emerald-400 via-teal-300 to-emerald-500"
                : "bg-gradient-to-br from-emerald-300 via-teal-200 to-emerald-400 group-hover:from-emerald-400 group-hover:to-teal-300"
            }`}
            style={{ clipPath: "polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)" }}
          >
            <span
              className={`anim-hex-sheen relative flex h-full w-full flex-col items-center justify-center gap-1 px-2 text-center ${
                cta
                  ? "bg-emerald-600 dark:bg-emerald-700"
                  : "bg-white dark:bg-slate-900"
              }`}
              style={{ clipPath: "polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)" }}
            >
              <span aria-hidden="true" className={`relative text-lg leading-none sm:text-2xl ${cta ? "" : "transition-transform duration-300 group-hover:scale-110"}`}>
                {icon}
              </span>
              <span
                className={`relative block text-[10px] font-black leading-tight sm:text-xs ${
                  cta
                    ? "text-white"
                    : "text-slate-700 dark:text-slate-200 group-hover:text-emerald-700 dark:group-hover:text-emerald-400"
                }`}
              >
                {cta ? t("svcAd.cta") : full}
              </span>
            </span>
          </span>
        </span>
      </Link>
    </Reveal>
  );
}

export default function ServicesAd() {
  const { t } = useLanguage();

  return (
    <section aria-labelledby="services-ad-heading" className="relative overflow-hidden bg-background">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_75%_at_50%_35%,rgba(16,185,129,0.10),transparent)]"
      />
      <div className="relative mx-auto max-w-4xl px-4 py-14 text-center sm:px-6">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3.5 py-1.5 text-[11px] font-black text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-900">
          <span aria-hidden="true">✦</span>
          {t("svcAd.badge")}
        </span>

        <h2 id="services-ad-heading" className="mt-4 text-2xl font-black tracking-tight text-slate-900 dark:text-slate-100 sm:text-3xl">
          {t("svcAd.title")}
        </h2>
        <p className="mx-auto mt-3 max-w-2xl text-sm leading-7 text-slate-500 dark:text-slate-400 sm:text-base">
          {t("svcAd.text")}
        </p>

        {/* Honeycomb: 4 on top, 3 tucked below (the CTA sits in the middle). */}
        <div className="mt-10 flex justify-center gap-2 sm:gap-4" dir="ltr">
          {SERVICES.slice(0, 4).map((s, i) => (
            <Hex key={s.key} icon={s.icon} label={s.key} delayMs={i * 70} floatDelay={i * 0.4} />
          ))}
        </div>
        <div className="flex justify-center gap-2 sm:gap-4 -mt-[22px] sm:-mt-[34px] lg:-mt-[40px]" dir="ltr">
          <Hex icon={SERVICES[4].icon} label={SERVICES[4].key} delayMs={4 * 70} floatDelay={4 * 0.4} />
          <Hex icon="🚀" label="svcAd.cta" cta href="/creator" delayMs={5 * 70} floatDelay={5 * 0.4} />
          <Hex icon={SERVICES[5].icon} label={SERVICES[5].key} delayMs={6 * 70} floatDelay={6 * 0.4} />
        </div>

        <p className="mt-8 text-xs font-semibold text-slate-400 dark:text-slate-500">
          {t("svcAd.note")} ·{" "}
          <Link href="/creators" className="font-black text-emerald-700 hover:underline dark:text-emerald-400">
            {t("svcAd.browse")} ←
          </Link>
        </p>
      </div>
    </section>
  );
}
