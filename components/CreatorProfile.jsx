"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ShareButton from "@/components/ShareButton";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { apiFetch } from "@/lib/apiClient";
import { safeExternalUrl, safeImageUrl } from "@/lib/safeUrl";

const SOCIALS = [
  { key: "facebook", label: "Facebook", color: "#1877F2" },
  { key: "tiktok", label: "TikTok", color: "#111827" },
  { key: "instagram", label: "Instagram", color: "#E1306C" },
  { key: "youtube", label: "YouTube", color: "#FF0000" },
];

function SocialIcon({ type, className = "h-5 w-5" }) {
  const common = { viewBox: "0 0 24 24", className, "aria-hidden": true, fill: "currentColor" };
  if (type === "facebook") {
    return (
      <svg {...common}>
        <path d="M22 12.06C22 6.5 17.52 2 12 2S2 6.5 2 12.06c0 5.02 3.66 9.18 8.44 9.94v-7.03H7.9v-2.91h2.54V9.85c0-2.52 1.49-3.92 3.78-3.92 1.1 0 2.25.2 2.25.2v2.47h-1.27c-1.24 0-1.63.78-1.63 1.57v1.89h2.78l-.45 2.91h-2.33V22c4.78-.76 8.44-4.92 8.44-9.94Z" />
      </svg>
    );
  }
  if (type === "instagram") {
    return (
      <svg {...common}>
        <path d="M7.75 2h8.5A5.75 5.75 0 0 1 22 7.75v8.5A5.75 5.75 0 0 1 16.25 22h-8.5A5.75 5.75 0 0 1 2 16.25v-8.5A5.75 5.75 0 0 1 7.75 2Zm0 2A3.75 3.75 0 0 0 4 7.75v8.5A3.75 3.75 0 0 0 7.75 20h8.5a3.75 3.75 0 0 0 3.75-3.75v-8.5A3.75 3.75 0 0 0 16.25 4h-8.5ZM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm5.5-2.5a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5Z" />
      </svg>
    );
  }
  if (type === "tiktok") {
    return (
      <svg {...common}>
        <path d="M16.5 2h-2.7v13.3a2.8 2.8 0 1 1-2.1-2.72v-2.8a5.6 5.6 0 1 0 4.8 5.52V8.9a7.4 7.4 0 0 0 4.5 1.5V7.7A4.6 4.6 0 0 1 18.6 6a4.6 4.6 0 0 1-2.1-4Z" />
      </svg>
    );
  }
  if (type === "youtube") {
    return (
      <svg {...common}>
        <path d="M21.6 7.2c-.24-1-1-1.76-2-2C17.9 4.8 12 4.8 12 4.8s-5.9 0-7.6.4c-1 .24-1.76 1-2 2C2 8.9 2 12 2 12s0 3.1.4 4.8c.24 1 1 1.76 2 2 1.7.4 7.6.4 7.6.4s5.9 0 7.6-.4c1-.24 1.76-1 2-2 .4-1.7.4-4.8.4-4.8s0-3.1-.4-4.8ZM10 15.5v-7l6 3.5-6 3.5Z" />
      </svg>
    );
  }
  return <span className={className}>↗</span>;
}

const SPECIALTY_LABELS = {
  designer: { ar: "مصمم", fr: "Designer", en: "Designer" },
  content: { ar: "صانع محتوى", fr: "Créateur de contenu", en: "Content creator" },
  developer: { ar: "مبرمج", fr: "Développeur", en: "Developer" },
  ai: { ar: "خبير ذكاء اصطناعي", fr: "Expert en IA", en: "AI expert" },
  video: { ar: "مصمم فيديوهات", fr: "Vidéaste", en: "Video creator" },
  ebook: { ar: "صانع كتب رقمية", fr: "Créateur de livres numériques", en: "Digital book creator" },
};

function RatingStars({ value, size = "text-xl" }) {
  return (
    <span dir="ltr" className={`inline-flex items-center gap-0.5 ${size}`} aria-label={`${value} / 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={n <= Math.round(value) ? "text-amber-400" : "text-slate-200 dark:text-slate-600"} aria-hidden="true">★</span>
      ))}
    </span>
  );
}

function initials(name) {
  return (name || "?").trim().slice(0, 1).toUpperCase();
}

function ProfileContent({ slug }) {
  const { t, lang } = useLanguage();
  const { user, loading: authLoading } = useAuth();
  const [creator, setCreator] = useState(null);
  const [loading, setLoading] = useState(true);
  const [contactOpen, setContactOpen] = useState(false);
  const [ratings, setRatings] = useState([]);
  const [myRating, setMyRating] = useState(0);
  const [ratingHover, setRatingHover] = useState(0);
  const [ratingComment, setRatingComment] = useState("");
  const [ratingBusy, setRatingBusy] = useState(false);
  const [ratingMsg, setRatingMsg] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const supabase = getSupabaseClient();
        // No status filter: RLS already hides non-active profiles from
        // everyone except their owner and admins, so the owner lands here
        // on a pending/rejected request and sees its state instead of 404.
        const { data } = await supabase
          .from("creators")
          .select("*")
          .eq("slug", slug)
          .maybeSingle();
        if (!cancelled) setCreator(data || null);
      } catch {
        if (!cancelled) setCreator(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  useEffect(() => {
    if (!creator?.id) return;
    let cancelled = false;
    (async () => {
      try {
        const supabase = getSupabaseClient();
        const { data } = await supabase
          .from("creator_ratings")
          .select("id,user_id,rating,comment,created_at")
          .eq("creator_id", creator.id)
          .order("created_at", { ascending: false });
        if (cancelled) return;
        const list = data || [];
        setRatings(list);
        const mine = list.find((r) => r.user_id === user?.id);
        setMyRating(mine?.rating || 0);
        setRatingComment(mine?.comment || "");
      } catch {
        if (!cancelled) setRatings([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [creator?.id, user?.id]);

  const ratingCount = ratings.length;
  const ratingAvg = ratingCount
    ? (ratings.reduce((sum, r) => sum + Number(r.rating || 0), 0) / ratingCount).toFixed(1)
    : null;
  const canRate = Boolean(user && !authLoading && creator && creator.user_id !== user.id);

  const submitRating = async () => {
    if (!canRate || myRating < 1 || myRating > 5) return;
    setRatingBusy(true);
    setRatingMsg("");
    try {
      const { status, payload: data } = await apiFetch("/api/creator-ratings/submit", {
        method: "POST",
        body: { slug, rating: myRating, comment: ratingComment },
      });
      if (status !== 200) {
        if (status === 401) setRatingMsg("سجّل الدخول أولاً لتتمكن من التقييم.");
        else if (data?.error === "bad-rating") setRatingMsg("اختر عدد النجوم أولاً.");
        else if (status === 403) setRatingMsg("لا يمكنك تقييم ملفك الخاص.");
        else setRatingMsg("تعذر حفظ التقييم. حاول مجدداً.");
        return;
      }
      setRatingMsg("شكراً لك! تم حفظ تقييمك.");
      const supabase = getSupabaseClient();
      const { data: list } = await supabase
        .from("creator_ratings")
        .select("id,user_id,rating,comment,created_at")
        .eq("creator_id", creator.id)
        .order("created_at", { ascending: false });
      const next = list || [];
      setRatings(next);
      const mine = next.find((r) => r.user_id === user.id);
      setMyRating(mine?.rating || myRating);
      setRatingComment(mine?.comment || ratingComment);
    } catch {
      setRatingMsg("تعذر حفظ التقييم. حاول مجدداً.");
    } finally {
      setRatingBusy(false);
    }
  };

  const projects = Array.isArray(creator?.projects) ? creator.projects.filter((p) => p?.title) : [];
  const skills = Array.isArray(creator?.skills)
    ? creator.skills
        .filter(Boolean)
        .map((s) => SPECIALTY_LABELS[s]?.[lang] || SPECIALTY_LABELS[s]?.ar || s)
        .slice(0, 3)
    : [];
  const socialLinks = SOCIALS.map((s) => ({ ...s, url: creator?.[`social_${s.key}`] })).filter((s) => s.url);
  const avatarSrc = creator?.avatar_url ? safeImageUrl(creator.avatar_url) : "";
  const coverSrc = creator?.cover_url ? safeImageUrl(creator.cover_url) : "";

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6">
        <Link
          href="/creators"
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 transition-colors hover:text-emerald-700 dark:text-slate-400 dark:hover:text-emerald-400"
        >
          <span aria-hidden="true" className="text-base">←</span>
          <span>{t("profile.back")}</span>
        </Link>
      </div>

      {loading ? (
        <div className="rounded-3xl border border-slate-200 bg-white px-6 py-20 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-slate-200 border-t-emerald-600 dark:border-slate-700 dark:border-t-emerald-500" aria-hidden="true" />
          <p className="mt-4 text-sm font-medium text-slate-500 dark:text-slate-400">جاري تحميل الملف الشخصي...</p>
        </div>
      ) : !creator ? (
        <div className="rounded-3xl border border-slate-200 bg-white px-6 py-16 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 text-3xl dark:bg-slate-800" aria-hidden="true">
            🔍
          </div>
          <h1 className="mt-5 text-2xl font-black text-slate-900 dark:text-slate-100">{t("profile.notFound")}</h1>
          <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-slate-500 dark:text-slate-400">
            الملف الذي تبحث عنه غير متاح حالياً. تأكد من الرابط أو تصفح قائمة المبدعين.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link
              href="/creators"
              className="inline-flex items-center justify-center rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-emerald-700"
            >
              {t("profile.back")}
            </Link>
            <Link
              href="/creator"
              className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-bold text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {t("profile.join")}
            </Link>
          </div>
        </div>
      ) : creator.status !== "active" ? (
        // Only the owner (or an admin) can reach this branch — RLS hides
        // pending/rejected rows from everyone else.
        <div
          role="status"
          className={`rounded-3xl border px-6 py-16 text-center shadow-sm ${
            creator.status === "rejected"
              ? "border-red-200 bg-white dark:border-red-900/60 dark:bg-slate-900"
              : "border-amber-200 bg-white dark:border-amber-900/60 dark:bg-slate-900"
          }`}
        >
          <div
            className={`mx-auto flex h-16 w-16 items-center justify-center rounded-2xl text-2xl font-black ${
              creator.status === "rejected"
                ? "bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-400"
                : "bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400"
            }`}
            aria-hidden="true"
          >
            {creator.status === "rejected" ? "!" : "…"}
          </div>
          <p className={`mt-5 text-xs font-bold tracking-[0.18em] uppercase ${creator.status === "rejected" ? "text-red-600 dark:text-red-400" : "text-amber-600 dark:text-amber-400"}`}>
            حالة الطلب
          </p>
          <h1 className="mt-2 text-2xl font-black text-slate-900 dark:text-slate-100">
            {creator.status === "rejected" ? t("creator.statusRejected") : t("creator.statusPending")}
          </h1>
          <p className="mx-auto mt-3 max-w-lg text-sm leading-7 text-slate-600 dark:text-slate-400">
            {creator.status === "rejected" ? t("profile.rejectedHint") : t("profile.pendingHint")}
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link
              href="/creator"
              className="inline-flex items-center justify-center rounded-xl bg-slate-900 px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
            >
              {t("profile.editRequest")}
            </Link>
            <Link
              href="/creators"
              className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {t("profile.back")}
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Profile header */}
          <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="relative h-28 overflow-hidden bg-gradient-to-r from-slate-100 via-emerald-50 to-slate-100 dark:from-slate-800 dark:via-emerald-950/30 dark:to-slate-800 sm:h-36" aria-hidden="true">
              {coverSrc ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={coverSrc} alt="" className="absolute inset-0 h-full w-full object-cover" />
              ) : (
                <div className="h-full w-full opacity-60" style={{ backgroundImage: "linear-gradient(135deg, rgba(16,185,129,0.10) 0%, transparent 45%, rgba(15,23,42,0.03) 100%)" }} />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-slate-900/10 via-transparent to-transparent" />
            </div>

            <div className="px-5 pb-6 sm:px-8 sm:pb-8">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
                  <div className="-mt-14 shrink-0 sm:-mt-16">
                    {avatarSrc ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={avatarSrc}
                        alt={creator.display_name}
                        className="h-28 w-28 rounded-2xl border-4 border-white bg-white object-cover shadow-md ring-1 ring-slate-200/80 dark:border-slate-900 dark:bg-slate-800 dark:ring-slate-700 sm:h-32 sm:w-32"
                      />
                    ) : (
                      <div className="flex h-28 w-28 items-center justify-center rounded-2xl border-4 border-white bg-slate-900 text-4xl font-black text-white shadow-md ring-1 ring-slate-200/80 dark:border-slate-900 dark:bg-emerald-600 dark:ring-slate-700 sm:h-32 sm:w-32" aria-hidden="true">
                        {initials(creator.display_name)}
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 pb-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="inline-flex items-center rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900/60">
                        ملف صانع محترف
                      </p>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                        متاح للتواصل
                      </span>
                    </div>
                    <h1 className="mt-3 text-3xl font-black tracking-tight text-slate-900 dark:text-white sm:text-4xl">
                      {creator.display_name}
                    </h1>
                    {creator.headline ? (
                      <p className="mt-2 max-w-2xl text-sm leading-7 text-slate-600 dark:text-slate-300 sm:text-[15px]">
                        {creator.headline}
                      </p>
                    ) : (
                      <p className="mt-2 text-sm leading-7 text-slate-400 dark:text-slate-500">
                        صانع منتجات رقمية على منصة Etsydz.
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 sm:pb-2">
                  <ShareButton
                    title={creator.display_name}
                    text={creator.headline || ""}
                    className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    label={t("profile.share")}
                  />
                  {creator.contact_email && (
                    <button
                      type="button"
                      onClick={() => setContactOpen((v) => !v)}
                      className="inline-flex items-center justify-center rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-emerald-700"
                      aria-expanded={contactOpen}
                    >
                      {t("profile.contact")}
                    </button>
                  )}
                </div>
              </div>

              {contactOpen && creator.contact_email && (
                <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 px-5 py-4 dark:border-slate-700 dark:bg-slate-800/60">
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400">البريد الإلكتروني للتواصل</p>
                  <a
                    href={`mailto:${creator.contact_email}`}
                    className="mt-2 inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 underline decoration-emerald-200 underline-offset-4 hover:text-emerald-800 dark:text-emerald-400 dark:decoration-emerald-900"
                    dir="ltr"
                  >
                    <span aria-hidden="true">✉️</span>
                    {creator.contact_email}
                  </a>
                </div>
              )}

              <div className="mt-6 grid gap-3 border-t border-slate-100 pt-6 dark:border-slate-800 sm:grid-cols-3">
                <div className="rounded-2xl bg-slate-50 px-4 py-4 dark:bg-slate-800/50">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">المشاريع</p>
                  <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">{projects.length}</p>
                </div>
                <div className="rounded-2xl bg-slate-50 px-4 py-4 dark:bg-slate-800/50">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">المهارات</p>
                  <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">{skills.length}</p>
                </div>
                <div className="rounded-2xl bg-slate-50 px-4 py-4 dark:bg-slate-800/50">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">التقييم</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <span className="text-2xl font-black text-slate-900 dark:text-white">{ratingAvg || "–"}</span>
                    <RatingStars value={Number(ratingAvg || 0)} size="text-base" />
                    <span className="text-xs font-semibold text-slate-400 dark:text-slate-500">({ratingCount})</span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Main column */}
            <div className="space-y-6 lg:col-span-8">
              <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-7" aria-labelledby="cr-bio-heading">
                <div className="flex items-center gap-3">
                  <div className="h-8 w-1 rounded-full bg-emerald-500" aria-hidden="true" />
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400 dark:text-slate-500">About</p>
                    <h2 id="cr-bio-heading" className="mt-0.5 text-lg font-black text-slate-900 dark:text-white">
                      {t("profile.bio")}
                    </h2>
                  </div>
                </div>
                {creator.bio ? (
                  <p className="mt-5 whitespace-pre-line text-[15px] leading-8 text-slate-600 dark:text-slate-300">
                    {creator.bio}
                  </p>
                ) : (
                  <div className="mt-5 rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-5 py-8 text-center dark:border-slate-700 dark:bg-slate-800/30">
                    <p className="text-sm font-medium text-slate-500 dark:text-slate-400">لم تتم إضافة نبذة تعريفية بعد.</p>
                  </div>
                )}
              </section>

              <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-7" aria-labelledby="cr-projects-heading">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="h-8 w-1 rounded-full bg-emerald-500" aria-hidden="true" />
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400 dark:text-slate-500">Portfolio</p>
                      <h2 id="cr-projects-heading" className="mt-0.5 text-lg font-black text-slate-900 dark:text-white">
                        {t("profile.projects")}
                      </h2>
                    </div>
                  </div>
                  <span className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {projects.length} {projects.length === 1 ? "مشروع" : "مشاريع"}
                  </span>
                </div>

                {projects.length === 0 ? (
                  <div className="mt-6 rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-800/30">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-white text-2xl shadow-sm dark:bg-slate-800" aria-hidden="true">📁</div>
                    <p className="mt-4 text-sm font-semibold text-slate-700 dark:text-slate-200">لا توجد مشاريع بعد</p>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("profile.noProjects")}</p>
                  </div>
                ) : (
                  <ul className="mt-6 grid gap-5 sm:grid-cols-2">
                    {projects.map((p, i) => {
                      const img = p.image ? safeImageUrl(p.image) : "";
                      const projectUrl = safeExternalUrl(p.url);
                      const card = (
                        <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition-all duration-200 hover:border-slate-300 hover:shadow-md dark:border-slate-700 dark:bg-slate-950/30 dark:hover:border-slate-600">
                          <div className="relative overflow-hidden bg-slate-100 dark:bg-slate-800">
                            {img ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={img}
                                alt={p.title}
                                loading="lazy"
                                className="h-48 w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                              />
                            ) : (
                              <div className="flex h-48 w-full items-center justify-center bg-gradient-to-br from-slate-100 via-white to-emerald-50 dark:from-slate-800 dark:via-slate-800 dark:to-emerald-950/20">
                                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-2xl shadow-sm ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-700" aria-hidden="true">
                                  🛠️
                                </span>
                              </div>
                            )}
                          </div>
                          <div className="flex flex-1 flex-col p-5">
                            <div className="flex items-center justify-between gap-3">
                              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-700 dark:text-emerald-400">
                                {t("profile.project")} {String(i + 1).padStart(2, "0")}
                              </span>
                              {projectUrl && (
                                <span className="text-slate-400 transition-colors group-hover:text-emerald-600 dark:text-slate-500" aria-hidden="true">
                                  ↗
                                </span>
                              )}
                            </div>
                            <h3 className="mt-3 text-base font-black leading-7 text-slate-900 dark:text-white">
                              {p.title}
                            </h3>
                            {p.description && (
                              <p className="mt-2 line-clamp-3 text-sm leading-7 text-slate-500 dark:text-slate-400">
                                {p.description}
                              </p>
                            )}
                            <div className="mt-4 flex-1" />
                            {projectUrl && (
                              <span className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-slate-700 transition-colors group-hover:text-emerald-700 dark:text-slate-300 dark:group-hover:text-emerald-400">
                                {t("profile.visit")}
                                <span aria-hidden="true">↗</span>
                              </span>
                            )}
                          </div>
                        </article>
                      );
                      return (
                        <li key={i} className="h-full">
                          {projectUrl ? (
                            <a href={projectUrl} target="_blank" rel="noopener noreferrer nofollow" className="block h-full rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900">
                              {card}
                            </a>
                          ) : (
                            card
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>

            {/* Side column */}
            <div className="space-y-6 lg:col-span-4">
              <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900" aria-labelledby="cr-skills-heading">
                <div className="flex items-center justify-between gap-3">
                  <h2 id="cr-skills-heading" className="text-base font-black text-slate-900 dark:text-white">
                    {t("profile.skills")}
                  </h2>
                  <span className="text-xs font-semibold text-slate-400 dark:text-slate-500">{skills.length}</span>
                </div>
                {skills.length > 0 ? (
                  <ul className="mt-4 flex flex-wrap gap-2" aria-label={t("profile.skills")}>
                    {skills.map((s) => (
                      <li
                        key={s}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        {s}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-4 text-sm leading-7 text-slate-500 dark:text-slate-400">
                    لم تتم إضافة مهارات بعد.
                  </p>
                )}
              </section>

              <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900" aria-labelledby="cr-social-heading">
                <h2 id="cr-social-heading" className="text-base font-black text-slate-900 dark:text-white">
                  {t("profile.social")}
                </h2>
                {socialLinks.length > 0 ? (
                  <nav className="mt-4 space-y-2" aria-label={t("profile.social")}>
                    {socialLinks.map((s) => (
                      <a
                        key={s.key}
                        href={s.url}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50/40 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-emerald-800 dark:hover:bg-emerald-950/20 dark:hover:text-emerald-400"
                      >
                        <span className="flex items-center gap-3">
                          <span
                            className="flex h-9 w-9 items-center justify-center rounded-lg"
                            style={{ backgroundColor: `${s.color}14`, color: s.color }}
                            aria-hidden="true"
                          >
                            <SocialIcon type={s.key} className="h-[18px] w-[18px]" />
                          </span>
                          <span>{s.label}</span>
                        </span>
                        <span className="text-slate-400" aria-hidden="true">↗</span>
                      </a>
                    ))}
                  </nav>
                ) : (
                  <p className="mt-4 text-sm leading-7 text-slate-500 dark:text-slate-400">
                    لا توجد روابط اجتماعية مضافة.
                  </p>
                )}
              </section>

              <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900" aria-labelledby="cr-rating-heading">
                <div className="flex items-center justify-between gap-3">
                  <h2 id="cr-rating-heading" className="text-base font-black text-slate-900 dark:text-white">
                    تقييم الزوار
                  </h2>
                  <div className="flex items-center gap-2">
                    <span className="text-2xl font-black text-slate-900 dark:text-white">{ratingAvg || "–"}</span>
                    <RatingStars value={Number(ratingAvg || 0)} size="text-base" />
                  </div>
                </div>
                <p className="mt-1 text-xs font-semibold text-slate-400 dark:text-slate-500">
                  بناءً على {ratingCount} {ratingCount === 1 ? "تقييم" : "تقييمات"} حقيقية
                </p>

                {canRate ? (
                  <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/40">
                    <p className="text-sm font-bold text-slate-700 dark:text-slate-200">قيّم هذا الصانع</p>
                    <div className="mt-2 flex items-center gap-1" onMouseLeave={() => setRatingHover(0)}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onMouseEnter={() => setRatingHover(n)}
                          onClick={() => setMyRating(n)}
                          aria-label={`${n} نجوم`}
                          className="text-2xl leading-none transition-transform hover:scale-110"
                        >
                          <span className={(ratingHover || myRating) >= n ? "text-amber-400" : "text-slate-300 dark:text-slate-600"} aria-hidden="true">★</span>
                        </button>
                      ))}
                      <span className="ms-2 text-xs font-bold text-slate-400">{myRating || "-"}/5</span>
                    </div>
                    <textarea
                      value={ratingComment}
                      onChange={(e) => setRatingComment(e.target.value)}
                      rows={2}
                      maxLength={500}
                      placeholder="أضف تعليقاً (اختياري)"
                      className="mt-3 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-emerald-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={submitRating}
                      disabled={ratingBusy || myRating < 1}
                      className="mt-3 w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {ratingBusy ? "جارٍ الحفظ..." : myRating ? "حفظ التقييم" : "اختر عدد النجوم"}
                    </button>
                    {ratingMsg && <p className="mt-2 text-xs font-semibold text-slate-500 dark:text-slate-400">{ratingMsg}</p>}
                  </div>
                ) : (
                  <p className="mt-4 rounded-2xl bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-500 dark:bg-slate-800/40 dark:text-slate-400">
                    {authLoading ? "..." : user ? "لا يمكنك تقييم ملفك الخاص." : "سجّل الدخول لتتمكن من التقييم."}
                  </p>
                )}

                {ratings.length > 0 && (
                  <ul className="mt-5 space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                    {ratings.slice(0, 5).map((r) => (
                      <li key={r.id} className="rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/30">
                        <div className="flex items-center justify-between gap-3">
                          <RatingStars value={r.rating} size="text-sm" />
                          <span className="text-[11px] font-semibold text-slate-400">
                            {new Date(r.created_at).toLocaleDateString(lang === "ar" ? "ar-DZ" : lang === "fr" ? "fr-DZ" : "en-GB")}
                          </span>
                        </div>
                        {r.comment && <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">{r.comment}</p>}
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="rounded-3xl border border-slate-200 bg-slate-900 p-6 text-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-emerald-300">تواصل</p>
                <h2 className="mt-2 text-lg font-black">هل لديك فكرة أو مشروع؟</h2>
                <p className="mt-2 text-sm leading-7 text-slate-300">
                  تواصل مع {creator.display_name} لمناقشة التفاصيل أو التعاون على مشروعك القادم.
                </p>
                {creator.contact_email ? (
                  <a
                    href={`mailto:${creator.contact_email}`}
                    className="mt-5 inline-flex w-full items-center justify-center rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-emerald-400"
                  >
                    إرسال رسالة
                  </a>
                ) : (
                  <Link
                    href="/creators"
                    className="mt-5 inline-flex w-full items-center justify-center rounded-xl bg-white/10 px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-white/15"
                  >
                    تصفح صناع آخرين
                  </Link>
                )}
              </section>
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white px-6 py-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:px-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-black text-slate-900 dark:text-white">هل تريد ملفاً احترافياً مثل هذا؟</p>
                <p className="mt-1 text-sm leading-7 text-slate-500 dark:text-slate-400">
                  {t("profile.joinText") || "أنشئ ملفك واعرض مهاراتك ومشاريعك بشكل احترافي."}
                </p>
              </div>
              <Link
                href="/creator"
                className="inline-flex items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 px-6 py-3 text-sm font-bold text-emerald-700 transition-colors hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300 dark:hover:bg-emerald-950/50"
              >
                {t("profile.join")}
              </Link>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

export default function CreatorProfile({ slug }) {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-[#faf7f0] dark:bg-slate-950">
          <Header />
          <ProfileContent slug={slug} />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
