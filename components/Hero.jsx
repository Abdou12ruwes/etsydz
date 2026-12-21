"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/components/LanguageProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { safeImageUrl } from "@/lib/safeUrl";

export default function Hero() {
  const { t } = useLanguage();
  const [query, setQuery] = useState("");
  const [boosted, setBoosted] = useState([]);
  const [stats, setStats] = useState(null);
  const router = useRouter();

  // Recently saved creator profiles ride the bottom strip as promoted ads.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const supabase = getSupabaseClient();
        if (!supabase) return;
        const { data } = await supabase
          .from("creators")
          .select("id,slug,display_name,headline,avatar_url")
          .eq("status", "active")
          .order("boosted_at", { ascending: false })
          .limit(18);
        if (cancelled || !data || data.length === 0) return;

        // Shuffle so newly created/updated creator accounts surface randomly
        // in the promoted strip instead of always showing the same top 6.
        const shuffled = [...data].sort(() => Math.random() - 0.5).slice(0, 6);

        // Real rating averages for the promoted creator strip.
        const ids = shuffled.map((c) => c.id);
        const { data: ratings } = await supabase
          .from("creator_ratings")
          .select("creator_id,rating")
          .in("creator_id", ids);
        const stats = {};
        for (const r of ratings || []) {
          if (!stats[r.creator_id]) stats[r.creator_id] = { sum: 0, count: 0 };
          stats[r.creator_id].sum += Number(r.rating || 0);
          stats[r.creator_id].count += 1;
        }
        setBoosted(
          shuffled.map((c) => {
            const s = stats[c.id];
            return {
              ...c,
              ratingAvg: s?.count ? (s.sum / s.count).toFixed(1) : null,
              ratingCount: s?.count || 0,
            };
          }),
        );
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

  // Load the public visitor counter shown under the buttons.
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

  // Two *different* ads, each shown once per cycle. If fewer than two creator
  // profiles are published, the second slot is a CTA ad for a new creator.
  // No profile is repeated — the strip scrolls in from the right and out to
  // the left (see .anim-marquee) instead of duplicating the list.
  const stripItems = [...boosted];
  while (stripItems.length < 2) {
    stripItems.push({ promo: true, slug: "creator" });
  }
  const loop = stripItems;
  const showStrip = loop.length > 0;

  // Headline words, revealed one after another (see .anim-word-in).
  const titleWords = t("hero.title").split(" ").filter(Boolean);

  return (
    <section className="relative overflow-hidden bg-slate-950">
      {/* Scene image: physical-market Alges on the left, digital products on
          the right. Dark scrim keeps the white copy readable on both halves. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/hero-bg.jpg"
        alt=""
        aria-hidden="true"
        fetchPriority="high"
        className="absolute inset-0 h-full w-full object-cover object-center"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-slate-950/75 via-slate-950/55 to-slate-950/85"
      />
      <div className="relative mx-auto flex max-w-5xl flex-col items-center px-4 py-8 text-center sm:px-6 sm:py-12">
        <h1 className="max-w-3xl text-3xl font-black leading-[1.25] tracking-tight text-white sm:text-5xl sm:leading-[1.2]">
          {/* Word-by-word reveal: Arabic letters must stay joined, so the
              split is on spaces only (never per character). */}
          {titleWords.map((word, i) => (
            <span
              key={`${word}-${i}`}
              className="anim-word-in inline-block"
              style={{ animationDelay: `${60 + i * 55}ms` }}
            >
              {i < titleWords.length - 1 ? `${word}\u00A0` : word}
            </span>
          ))}
        </h1>
        {/* Telegram channel + YouTube buttons. */}
        <div className="anim-fade-up mt-4 flex flex-wrap items-center justify-center gap-3" style={{ animationDelay: "80ms" }}>
        <a
          href="https://t.me/learnwithabdou"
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
        {stats && stats.visitors != null && (
          <p className="anim-fade-up mt-3 flex items-center justify-center gap-3 text-xs font-semibold text-slate-400" style={{ animationDelay: "100ms" }}>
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

      {showStrip && (
        <div className="marquee relative overflow-hidden border-t border-white/10 bg-slate-950/60 py-4" dir="ltr">
          <div className="anim-marquee flex w-max items-center gap-4">
            {loop.map((item, i) => (
              <Link
                key={`c-${item.slug}-${i}`}
                href={item.promo ? "/creator" : `/creators/${item.slug}`}
                className="group relative flex w-60 shrink-0 items-center gap-3 overflow-hidden rounded-2xl border border-emerald-400/40 bg-gradient-to-r from-emerald-500/20 via-teal-500/10 to-emerald-500/20 p-2 pe-3 backdrop-blur transition-colors hover:border-emerald-300 hover:from-emerald-500/30"
              >
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-emerald-300 to-transparent"
                />
                {item.promo ? (
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-2xl font-black text-white ring-2 ring-emerald-400/70" aria-hidden="true">
                    ✦
                  </span>
                ) : item.avatar_url && safeImageUrl(item.avatar_url) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={safeImageUrl(item.avatar_url)}
                    alt=""
                    className="h-12 w-12 shrink-0 rounded-xl object-cover ring-2 ring-emerald-400/70"
                  />
                ) : (
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-lg font-black text-white ring-2 ring-emerald-400/70">
                    {(item.display_name || "?").trim().slice(0, 1)}
                  </span>
                )}
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5">
                    <span className="rounded bg-emerald-400 px-1 py-px text-[9px] font-black uppercase text-slate-950">
                      {item.promo ? "انضم إلينا" : t("creators.promoted")}
                    </span>
                  </span>
                  <span className="mt-0.5 block truncate text-xs font-black text-white">
                    {item.promo ? "كن صانع محتوى رقمي" : item.display_name}
                  </span>
                  <span className="mt-0.5 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-200/90">
                    {item.promo ? (
                      <span className="truncate">أنشئ ملفك مجاناً ←</span>
                    ) : item.ratingCount > 0 ? (
                      <>
                        <span className="text-amber-300" aria-hidden="true">★</span>
                        <span className="font-black text-white">{item.ratingAvg}</span>
                        <span className="text-emerald-200/70">({item.ratingCount})</span>
                      </>
                    ) : (
                      <span className="truncate">{item.headline || t("creators.view")} →</span>
                    )}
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
