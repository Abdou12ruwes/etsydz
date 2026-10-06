"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/components/LanguageProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { safeImageUrl } from "@/lib/safeUrl";
import Octopus from "@/components/Octopus";

function useStars(count) {
  const [stars, setStars] = useState([]);
  useEffect(() => {
    let cancelled = false;
    // Deferred past mount so server/client markup stays identical.
    Promise.resolve().then(() => {
      if (cancelled) return;
      setStars(
        Array.from({ length: count }, (_, i) => ({
          id: i,
          left: Math.random() * 100,
          top: Math.random() * 70,
          size: Math.random() < 0.8 ? 2 : 3,
          delay: Math.random() * 4,
          duration: 2.5 + Math.random() * 3.5,
          bright: Math.random() < 0.25,
        }))
      );
    });
    return () => {
      cancelled = true;
    };
  }, [count]);
  return stars;
}

export default function Hero() {
  const { t } = useLanguage();
  const [query, setQuery] = useState("");
  const [strip, setStrip] = useState([]);
  const stars = useStars(80);
  const router = useRouter();

  // Real published products for the bottom marquee strip. Best-effort:
  // the hero works fully without them.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const supabase = getSupabaseClient();
        if (!supabase) return;
        const { data } = await supabase
          .from("products")
          .select("id,title,slug,price,currency,image_url")
          .eq("status", "published")
          .is("deleted_at", null)
          .eq("is_archived", false)
          .not("image_url", "is", null)
          .order("created_at", { ascending: false })
          .limit(20);
        if (cancelled) return;
        const withImg = (data || []).filter((p) => safeImageUrl(p.image_url));
        if (withImg.length > 0) setStrip(withImg);
      } catch {
        // Static hero remains.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const submitSearch = (e) => {
    e.preventDefault();
    router.push(`/products?search=${encodeURIComponent(query.trim())}`);
  };

  // Duplicated list for a seamless infinite loop.
  const loop = strip.length > 1 ? [...strip, ...strip] : strip;

  return (
    <section className="relative overflow-hidden bg-slate-950">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_80%_at_80%_10%,rgba(16,185,129,0.25),transparent),radial-gradient(50%_70%_at_10%_90%,rgba(245,158,11,0.18),transparent)]"
      />
      {/* Twinkling starfield */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        {stars.map((s) => (
          <span
            key={s.id}
            className={`anim-twinkle absolute rounded-full ${s.bright ? "bg-emerald-200" : "bg-white"}`}
            style={{
              left: `${s.left}%`,
              top: `${s.top}%`,
              width: s.size,
              height: s.size,
              animationDelay: `${s.delay}s`,
              animationDuration: `${s.duration}s`,
              opacity: 0.3,
            }}
          />
        ))}
        {/* Shooting stars */}
        <span className="anim-meteor absolute left-[12%] top-0" style={{ animationDelay: "1.5s" }} />
        <span className="anim-meteor absolute left-[62%] top-0" style={{ animationDelay: "5.5s", animationDuration: "7s" }} />
        <span className="anim-meteor absolute left-[82%] top-0" style={{ animationDelay: "9.5s", animationDuration: "8s" }} />
      </div>
      {/* Tentacled thief stealing random products */}
      <Octopus products={strip} />
      <div className="relative mx-auto flex max-w-7xl flex-col items-center px-4 py-20 text-center sm:px-6 sm:py-28">
        <span className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-xs font-semibold text-emerald-300">
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          {t("hero.badge")}
        </span>
        <h1 className="anim-fade-up max-w-3xl text-4xl font-black leading-[1.15] tracking-tight text-white sm:text-6xl sm:leading-[1.1]" style={{ animationDelay: "60ms" }}>
          {t("hero.title")}
        </h1>
        {/* Seller-app download button: hidden until the final APK is
            published (the dev artifact expired). Re-enable with the
            production artifact URL. */}
        {false && (
        <a
          href="https://expo.dev/artifacts/eas/S-6FQb5cCHiy_IYbppJz8JOAJy26K25m4oBBV-016Io.apk"
          className="anim-fade-up pressable mt-5 inline-flex items-center gap-2 rounded-full bg-emerald-600 px-7 py-3 text-sm font-black text-white shadow-xl transition-colors hover:bg-emerald-500"
          style={{ animationDelay: "80ms" }}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true">
            <rect x="7" y="2" width="10" height="20" rx="2.5" />
            <path d="M11 18.5h2" />
          </svg>
          {t("hero.sellerApp")}
        </a>
        )}
        <p className="anim-fade-up mt-3 max-w-3xl text-4xl font-black leading-[1.15] tracking-tight text-emerald-300 sm:text-6xl sm:leading-[1.1]" style={{ animationDelay: "100ms" }}>
          {t("hero.freePlatform")}
        </p>
        <p className="anim-fade-up mt-2 max-w-2xl text-base leading-7 text-slate-300 sm:text-lg sm:leading-8" style={{ animationDelay: "140ms" }}>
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

      {strip.length > 1 && (
        <div className="marquee relative border-t border-white/10 bg-slate-950/60 py-4" dir="ltr">
          <div className="anim-marquee flex w-max items-center gap-4">
            {loop.map((p, i) => (
              <Link
                key={`${p.id}-${i}`}
                href={`/products/${p.slug}`}
                className="group flex w-44 shrink-0 items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-2 backdrop-blur transition-colors hover:border-emerald-400/50 hover:bg-white/10"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={safeImageUrl(p.image_url)}
                  alt={p.title}
                  loading="lazy"
                  className="h-12 w-12 shrink-0 rounded-xl object-cover"
                />
                <span className="min-w-0">
                  <span className="block truncate text-xs font-bold text-white">{p.title}</span>
                  <span className="mt-0.5 block text-xs font-black tabular-nums text-emerald-300">
                    {Number(p.price).toLocaleString()} {p.currency}
                  </span>
                </span>
              </Link>
            ))}
          </div>
          <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-slate-950 to-transparent" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-16 bg-gradient-to-l from-slate-950 to-transparent" />
        </div>
      )}
    </section>
  );
}
