"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useLanguage } from "@/components/LanguageProvider";
import { safeExternalUrl } from "@/lib/safeUrl";

// Sponsored slot: programming services + digital books storefront.
const AD_URL = "https://abdou-portfolio-beta.vercel.app/";

// Rotating creatives. Drop image files into public/ads/ using these exact
// names (ad-1, ad-2, ...). Files that are missing or fail to load are
// skipped automatically, so the banner degrades to its plain design.
const AD_IMAGES = ["/ads/ad-1.png", "/ads/ad-2.png"];
const ROTATE_MS = 4500;

// prefers-reduced-motion as a store (no setState inside effects).
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
function subscribeReducedMotion(onChange) {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const mq = window.matchMedia(REDUCED_MOTION_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}
function getReducedMotionSnapshot() {
  return typeof window !== "undefined" && window.matchMedia
    ? window.matchMedia(REDUCED_MOTION_QUERY).matches
    : false;
}

export default function AdBanner() {
  const { t } = useLanguage();
  const href = safeExternalUrl(AD_URL);
  const [active, setActive] = useState(0);
  const [loaded, setLoaded] = useState({});
  const [failed, setFailed] = useState({});
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    () => false
  );

  // Probe each creative after mount: <img> nodes ship in the server HTML
  // and can settle before React attaches onLoad/onError, so relying on
  // those alone would leave the panel stuck empty.
  useEffect(() => {
    const probes = AD_IMAGES.map((src) => {
      const img = new Image();
      img.onload = () => setLoaded((m) => (m[src] ? m : { ...m, [src]: true }));
      img.onerror = () => setFailed((f) => (f[src] ? f : { ...f, [src]: true }));
      img.src = src;
      return img;
    });
    return () => {
      probes.forEach((img) => {
        img.onload = null;
        img.onerror = null;
      });
    };
  }, []);

  // Slides = creatives that actually loaded; pending = still trying.
  const slides = AD_IMAGES.filter((src) => loaded[src]);
  const pending = AD_IMAGES.some((src) => !loaded[src] && !failed[src]);
  const showPanel = slides.length > 0 || pending;

  // Crossfade to the next available creative.
  useEffect(() => {
    if (reducedMotion || slides.length < 2) return undefined;
    const id = setInterval(() => setActive((i) => (i + 1) % slides.length), ROTATE_MS);
    return () => clearInterval(id);
  }, [slides.length, reducedMotion]);

  if (!href) return null;

  const current = slides.length > 0 ? active % slides.length : 0;

  return (
    <section className="mx-auto max-w-7xl px-4 pb-4 sm:px-6" aria-label={t("ad.badge")}>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer sponsored"
        className="group relative flex items-center gap-2.5 overflow-hidden rounded-2xl border border-slate-200 bg-white px-3 py-3 shadow-lg shadow-slate-950/5 transition-all duration-300 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-xl hover:shadow-emerald-950/10 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-emerald-800 sm:gap-4 sm:px-4 sm:py-3.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500"
      >
        {/* Animated accent strip along the inline-start edge. */}
        <span
          aria-hidden="true"
          className="anim-ad-gradient absolute inset-y-0 start-0 w-1.5 bg-[linear-gradient(180deg,#10b981,#14b8a6,#06b6d4,#14b8a6,#10b981)]"
        />
        {/* Soft gloss sweep. */}
        <span
          aria-hidden="true"
          className="anim-ad-sheen absolute inset-y-0 left-0 w-1/4 bg-gradient-to-r from-transparent via-emerald-100/70 to-transparent dark:via-emerald-950/60"
        />

        {/* Rotating creative: square thumbnail, images crossfade inside it. */}
        {showPanel && (
          <span className="relative ms-1.5 h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-slate-100 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700 sm:h-16 sm:w-16">
            {slides.map((src) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={src}
                src={src}
                alt=""
                aria-hidden="true"
                className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ease-in-out ${
                  src === slides[current] ? "opacity-100" : "opacity-0"
                }`}
              />
            ))}
            <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-4 bg-gradient-to-t from-slate-950/50 to-transparent" />
            {slides.length > 1 && (
              <span aria-hidden="true" className="absolute inset-x-0 bottom-1 flex justify-center gap-0.5">
                {slides.map((src) => (
                  <span
                    key={src}
                    className={`h-1 rounded-full bg-white shadow-sm transition-all duration-300 ${
                      src === slides[current] ? "w-2.5" : "w-1 bg-white/60"
                    }`}
                  />
                ))}
              </span>
            )}
          </span>
        )}

        {/* Badge + copy. */}
        <span className="relative min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-black text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:ring-emerald-900">
              {t("ad.badge")}
            </span>
            <span className="truncate text-sm font-black text-slate-900 dark:text-slate-100 sm:text-base">
              {t("ad.title")}
            </span>
          </span>
          <span className="mt-0.5 hidden truncate text-xs text-slate-500 dark:text-slate-400 sm:block">
            {t("ad.text")}
          </span>
        </span>

        {/* CTA */}
        <span className="pressable relative inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-600 px-4 py-2 text-xs font-black text-white transition-colors group-hover:bg-emerald-700 sm:px-5 sm:py-2.5 sm:text-sm">
          {t("ad.cta")} <span aria-hidden="true">↗</span>
        </span>
      </a>
    </section>
  );
}
