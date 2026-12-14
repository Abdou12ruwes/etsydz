"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useLanguage } from "@/components/LanguageProvider";
import { safeExternalUrl } from "@/lib/safeUrl";

// Sponsored slot: programming services + digital books storefront.
const AD_URL = "https://abdou-portfolio-beta.vercel.app/";

// Rotating creatives. Drop image files into public/ads/ using these exact
// names (ad-1, ad-2, ...). Files that are missing or fail to load are
// skipped automatically, so the banner degrades to its gradient design.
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
        className="group relative block overflow-hidden rounded-2xl ring-1 ring-emerald-400/40 shadow-lg shadow-emerald-950/20 transition-transform duration-300 hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
      >
        {/* Slowly drifting gradient backdrop (also the fallback). */}
        <span
          aria-hidden="true"
          className="anim-ad-gradient absolute inset-0 bg-[linear-gradient(90deg,#0f766e,#059669,#0891b2,#059669,#0f766e)]"
        />
        {/* Readability scrim over the backdrop. */}
        <span aria-hidden="true" className="absolute inset-0 bg-slate-950/25" />
        {/* Gloss sweep across the rectangle. */}
        <span
          aria-hidden="true"
          className="anim-ad-sheen absolute inset-y-0 left-0 w-1/4 bg-gradient-to-r from-transparent via-white/25 to-transparent"
        />
        {/* Soft floating dots. */}
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-40">
          <span className="anim-twinkle absolute left-[8%] top-1/2 h-1.5 w-1.5 rounded-full bg-white" />
          <span className="anim-twinkle absolute left-[46%] top-1/4 h-1 w-1 rounded-full bg-emerald-100" style={{ animationDelay: "1.2s" }} />
          <span className="anim-twinkle absolute left-[30%] bottom-1/4 h-1.5 w-1.5 rounded-full bg-white" style={{ animationDelay: "2.1s" }} />
        </span>

        <span className="relative flex items-center gap-3 px-4 py-4 sm:gap-5 sm:px-6 sm:py-5">
          <span className="min-w-0 flex-1">
            <span className="flex items-start gap-3">
              <span className="mt-0.5 shrink-0 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-black tracking-wide text-white ring-1 ring-white/40">
                {t("ad.badge")}
              </span>
              <span className="min-w-0">
                <span className="block text-base font-black leading-snug text-white [text-shadow:0_1px_3px_rgba(2,6,23,0.55)] sm:text-lg">
                  {t("ad.title")}
                </span>
                <span className="mt-1 block text-xs leading-5 text-emerald-50/95 [text-shadow:0_1px_2px_rgba(2,6,23,0.55)] sm:text-sm">
                  {t("ad.text")}
                </span>
              </span>
            </span>
            <span className="pressable mt-3 inline-flex shrink-0 items-center gap-2 rounded-full bg-white px-6 py-2.5 text-sm font-black text-emerald-800 transition-colors group-hover:bg-emerald-50">
              {t("ad.cta")} <span aria-hidden="true">↗</span>
            </span>
          </span>

          {/* Rotating creative: one square panel, images crossfade inside it. */}
          {showPanel && (
            <span className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-slate-950/60 ring-1 ring-white/30 sm:h-36 sm:w-36 lg:h-44 lg:w-44">
              {slides.map((src) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={src}
                  src={src}
                  alt=""
                  aria-hidden="true"
                  className={`absolute inset-0 h-full w-full object-contain transition-opacity duration-700 ease-in-out ${
                    src === slides[current] ? "opacity-100" : "opacity-0"
                  }`}
                />
              ))}
              {slides.length > 1 && (
                <span aria-hidden="true" className="absolute inset-x-0 bottom-1.5 flex justify-center gap-1">
                  {slides.map((src) => (
                    <span
                      key={src}
                      className={`h-1.5 rounded-full transition-all duration-300 ${
                        src === slides[current] ? "w-4 bg-white" : "w-1.5 bg-white/50"
                      }`}
                    />
                  ))}
                </span>
              )}
            </span>
          )}
        </span>
      </a>
    </section>
  );
}
