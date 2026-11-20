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
  const [stats, setStats] = useState(null);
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

  // Count every APK download click (server dedupes per visitor) and load
  // the public counters shown under the buttons.
  const recordDownload = () => {
    try {
      fetch("/api/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event: "download", page: "/etsydz-app.apk" }),
        keepalive: true,
      }).catch(() => {});
    } catch {
      // Tracking is best-effort; the download itself always proceeds.
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/public-stats");
        const data = await res.json().catch(() => null);
        if (!cancelled && data) setStats(data);
      } catch {
        // Counters stay hidden on error.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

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
      <div className="relative mx-auto flex max-w-5xl flex-col items-center px-4 py-8 text-center sm:px-6 sm:py-12">
        <h1 className="anim-fade-up max-w-3xl text-3xl font-black leading-[1.25] tracking-tight text-white sm:text-5xl sm:leading-[1.2]" style={{ animationDelay: "60ms" }}>
          {t("hero.title")}
          <span className="mt-1 block bg-gradient-to-l from-emerald-300 via-teal-200 to-emerald-400 bg-clip-text text-transparent">
            {t("hero.freePlatform")}
          </span>
        </h1>
        <p className="anim-fade-up mt-3 max-w-xl text-xs leading-5 text-slate-400 sm:text-sm sm:leading-6" style={{ animationDelay: "140ms" }}>
          {t("hero.subtitle")}
        </p>
        {/* App download + Telegram channel buttons. */}
        <div className="anim-fade-up mt-4 flex flex-wrap items-center justify-center gap-3" style={{ animationDelay: "80ms" }}>
        <a
          href="/etsydz-app.apk"
          download="etsydz-app.apk"
          onClick={recordDownload}
          className="pressable inline-flex items-center gap-2 rounded-full bg-gradient-to-l from-blue-500 to-blue-700 px-8 py-3 text-sm font-black text-white shadow-2xl shadow-blue-600/40 ring-1 ring-white/30 transition-all hover:shadow-blue-500/50 hover:brightness-110"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true">
            <path d="M12 3v12" />
            <path d="m7 10 5 5 5-5" />
            <path d="M4 21h16" />
          </svg>
          {t("hero.sellerApp")}
        </a>
        <a
          href="https://t.me/+pULuqNusSio0MzI0"
          target="_blank"
          rel="noopener noreferrer"
          className="pressable inline-flex items-center gap-2 rounded-full bg-[#229ED9] px-8 py-3 text-sm font-black text-white shadow-2xl shadow-sky-600/40 ring-1 ring-white/30 transition-all hover:brightness-110"
        >
          <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5" aria-hidden="true">
            <path d="M21.9 4.6 18.8 19c-.23 1.02-.85 1.27-1.72.79l-4.76-3.51-2.3 2.21c-.26.26-.47.47-.96.47l.34-4.86 8.84-7.99c.39-.34-.08-.53-.6-.19l-10.93 6.88-4.7-1.47c-1.02-.32-1.04-1.02.21-1.51l18.38-7.09c.85-.31 1.59.2 1.32 1.87Z" />
          </svg>
          Telegram
        </a>
        <a
          href="https://www.youtube.com/@LearnwithAbdou"
          target="_blank"
          rel="noopener noreferrer"
          className="pressable inline-flex items-center gap-2 rounded-full bg-[#FF0000] px-8 py-3 text-sm font-black text-white shadow-2xl shadow-red-600/40 ring-1 ring-white/30 transition-all hover:brightness-110"
        >
          <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5" aria-hidden="true">
            <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
          </svg>
          YouTube
        </a>
        </div>
        {stats && (stats.downloads != null || stats.visitors != null) && (
          <p className="anim-fade-up mt-3 flex items-center justify-center gap-3 text-xs font-semibold text-slate-400" style={{ animationDelay: "100ms" }}>
            {stats.downloads != null && (
              <span className="inline-flex items-center gap-1.5" dir="ltr">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 text-blue-400" aria-hidden="true">
                  <path d="M12 3v12" />
                  <path d="m7 10 5 5 5-5" />
                  <path d="M4 21h16" />
                </svg>
                {Number(stats.downloads).toLocaleString()} {t("app.downloads")}
              </span>
            )}
            {stats.downloads != null && stats.visitors != null && (
              <span aria-hidden="true" className="text-slate-600">·</span>
            )}
            {stats.visitors != null && (
              <span className="inline-flex items-center gap-1.5" dir="ltr">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 text-emerald-400" aria-hidden="true">
                  <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
                {Number(stats.visitors).toLocaleString()} {t("app.visitors")}
              </span>
            )}
          </p>
        )}

        <form onSubmit={submitSearch} className="anim-fade-up mt-4 w-full max-w-xl" style={{ animationDelay: "220ms" }} role="search">
          <div className="flex items-center gap-2 rounded-full border border-white/15 bg-white/10 p-1.5 ps-5 shadow-xl backdrop-blur transition-colors focus-within:border-emerald-400/60">
            <label htmlFor="hero-search" className="sr-only">
              {t("search.label")}
            </label>
            <input
              id="hero-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("hero.searchPlaceholder")}
              className="h-10 min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-slate-400"
            />
            <button
              type="submit"
              className="h-10 shrink-0 rounded-full bg-emerald-500 px-6 text-sm font-bold text-white transition-colors hover:bg-emerald-400"
            >
              {t("nav.search")}
            </button>
          </div>
        </form>

        <div className="anim-fade-up mt-4 flex flex-wrap items-center justify-center gap-2.5" style={{ animationDelay: "360ms" }}>
          <Link
            href="/products"
            className="pressable rounded-full px-6 py-2.5 text-sm font-bold text-white transition-colors hover:bg-white/10"
          >
            {t("hero.ctaPrimary")} ←
          </Link>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <Link
            href="/sell"
            className="pressable rounded-full px-6 py-2.5 text-sm font-bold text-emerald-300 transition-colors hover:bg-white/10 hover:text-emerald-200"
          >
            {t("hero.ctaSecondary")}
          </Link>
        </div>

        <p className="mt-3 text-[11px] text-slate-500">{t("hero.note")}</p>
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
