"use client";

import { useLanguage } from "@/components/LanguageProvider";
import { safeExternalUrl } from "@/lib/safeUrl";

// Sponsored slot: programming services + digital books storefront.
const AD_URL = "https://abdou-portfolio-beta.vercel.app/";

export default function AdBanner() {
  const { t } = useLanguage();
  const href = safeExternalUrl(AD_URL);
  if (!href) return null;

  return (
    <section className="mx-auto max-w-7xl px-4 pb-4 sm:px-6" aria-label={t("ad.badge")}>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer sponsored"
        className="group relative block overflow-hidden rounded-2xl ring-1 ring-emerald-400/40 shadow-lg shadow-emerald-950/20 transition-transform duration-300 hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
      >
        {/* Slowly drifting gradient backdrop. */}
        <span
          aria-hidden="true"
          className="anim-ad-gradient absolute inset-0 bg-[linear-gradient(90deg,#0f766e,#059669,#0891b2,#059669,#0f766e)]"
        />
        {/* Gloss sweep across the rectangle. */}
        <span
          aria-hidden="true"
          className="anim-ad-sheen absolute inset-y-0 left-0 w-1/4 bg-gradient-to-r from-transparent via-white/25 to-transparent"
        />
        {/* Soft floating dots. */}
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-40">
          <span className="anim-twinkle absolute left-[12%] top-1/2 h-1.5 w-1.5 rounded-full bg-white" />
          <span className="anim-twinkle absolute left-[64%] top-1/4 h-1 w-1 rounded-full bg-emerald-100" style={{ animationDelay: "1.2s" }} />
          <span className="anim-twinkle absolute right-[18%] bottom-1/3 h-1.5 w-1.5 rounded-full bg-white" style={{ animationDelay: "2.1s" }} />
        </span>

        <span className="relative flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-7 sm:py-5">
          <span className="flex items-start gap-3">
            <span className="mt-0.5 shrink-0 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-black tracking-wide text-white ring-1 ring-white/40">
              {t("ad.badge")}
            </span>
            <span className="min-w-0">
              <span className="block text-base font-black leading-snug text-white sm:text-lg">
                {t("ad.title")}
              </span>
              <span className="mt-1 block text-xs leading-5 text-emerald-50/90 sm:text-sm">
                {t("ad.text")}
              </span>
            </span>
          </span>
          <span className="pressable inline-flex shrink-0 items-center gap-2 self-start rounded-full bg-white px-6 py-2.5 text-sm font-black text-emerald-800 transition-colors group-hover:bg-emerald-50 sm:self-auto">
            {t("ad.cta")} <span aria-hidden="true">→</span>
          </span>
        </span>
      </a>
    </section>
  );
}
