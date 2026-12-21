"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { safeImageUrl } from "@/lib/safeUrl";

const ROTATE_MS = 5000; // switch creator every 5 seconds
const AD_DURATION_MS = 10000; // hide the ad automatically after 10 seconds

// Image paths - these should be placed in public/ads/ directory
const image1 = "/ads/dev-profile1.jpeg"; // Gemini_Generated_Image_7739ce3e270f5ad2.jpeg
const image2 = "/ads/dev-profile2.jpeg"; // Gemini_Generated_Image_410563ccafcce4b0jpeg

function useFloatingAd() {
  const router = useRouter();
  const [showAd, setShowAd] = useState(true);
  const [creatorIndex, setCreatorIndex] = useState(0);

  // Rotate creators every 5 seconds and hide the ad automatically after
  // 10 seconds (or sooner if the user closes it / clicks the CTA).
  useEffect(() => {
    if (!showAd) return;
    const interval = setInterval(() => {
      setCreatorIndex((i) => i + 1);
    }, ROTATE_MS);
    const hideTimeout = setTimeout(() => setShowAd(false), AD_DURATION_MS);
    return () => {
      clearInterval(interval);
      clearTimeout(hideTimeout);
    };
  }, [showAd]);

  const handleCreateClick = () => {
    setShowAd(false);
    router.push("/creator");
  };

  const handleCloseClick = () => {
    setShowAd(false);
  };

  return { showAd, creatorIndex, setCreatorIndex, handleCreateClick, handleCloseClick };
}

export function FloatingAd() {
  const { showAd, creatorIndex, setCreatorIndex, handleCreateClick, handleCloseClick } = useFloatingAd();
  const [creators, setCreators] = useState([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const supabase = getSupabaseClient();
        if (!supabase) return;
        const { data } = await supabase
          .from("creators")
          .select("id,slug,display_name,headline,avatar_url,cover_url")
          .eq("status", "active")
          .order("boosted_at", { ascending: false })
          .limit(18);
        if (cancelled || !data?.length) return;

        // New creator accounts surface randomly in the ad instead of always
        // showing the same newest entries.
        const shuffled = [...data].sort(() => Math.random() - 0.5).slice(0, 6);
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
        setCreators(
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
        // Keep fallback image ad if data fails.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const mainSubtitle = "صانعون موثّقون بتقييمات حقيقية";
  const periodText = "اكتشف أفضل الصنّاع";
  const ctaText = "ابدأ الآن";

  if (!showAd) return null;

  const active = creators.length ? creatorIndex % creators.length : 0;
  const creator = creators[active];
  const imageSrc = creator?.avatar_url
    ? safeImageUrl(creator.avatar_url)
    : creator?.cover_url
      ? safeImageUrl(creator.cover_url)
      : image1;

  return (
    <div
      dir="rtl"
      className="fixed bottom-3 left-3 z-50 w-[min(80vw,15rem)] animate-in fade-in duration-700 sm:bottom-5 sm:left-5"
    >
      <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg shadow-slate-900/10 dark:border-slate-700 dark:bg-slate-900">
        <button
          type="button"
          aria-label="إغلاق الإعلان"
          onClick={handleCloseClick}
          className="absolute top-1.5 left-1.5 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-white/90 text-sm font-bold text-slate-600 shadow-sm transition-colors hover:bg-white hover:text-slate-900 dark:bg-slate-800/90 dark:text-slate-300"
        >
          ×
        </button>

        {/* Image / cover */}
        <div className="relative h-20 overflow-hidden bg-slate-100 dark:bg-slate-800">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imageSrc}
            alt=""
            className="h-full w-full object-cover transition-opacity duration-500"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-900/30 to-transparent" />
          {creators.length > 1 && (
            <div className="absolute bottom-2 left-2 flex gap-1">
              {creators.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`عرض الصانع ${i + 1}`}
                  onClick={() => setActive(i)}
                  className={`h-1.5 rounded-full transition-all ${i === active ? "w-5 bg-emerald-400" : "w-1.5 bg-white/70"}`}
                />
              ))}
            </div>
          )}
        </div>

        <div className="p-2.5">
          {creator ? (
            <>
              <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900">
                إعلان مميز
              </span>
              <h3 className="mt-1 truncate text-sm font-black text-slate-900 dark:text-white">
                {creator.display_name}
              </h3>
              <p className="mt-0.5 truncate text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                {creator.headline || "صانع منتجات رقمية"}
              </p>
              <div className="mt-1.5 flex items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:bg-amber-950/30 dark:text-amber-300">
                  <span aria-hidden="true">★</span>
                  <span>{creator.ratingAvg || "جديد"}</span>
                  {creator.ratingCount > 0 && <span className="opacity-70">({creator.ratingCount})</span>}
                </span>
                <Link
                  href={`/creators/${creator.slug}`}
                  className="text-[10px] font-bold text-emerald-700 hover:underline dark:text-emerald-400"
                >
                  عرض الملف ←
                </Link>
              </div>
            </>
          ) : (
            <>
              <p className="text-xs font-bold text-slate-800 dark:text-slate-100">{mainSubtitle}</p>
              <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">{periodText}</p>
            </>
          )}

          <button
            type="button"
            onClick={handleCreateClick}
            className="mt-2 w-full rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-emerald-700"
          >
            {ctaText}
          </button>
        </div>
      </div>
    </div>
  );
}
