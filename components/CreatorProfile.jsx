"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ShareButton from "@/components/ShareButton";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { safeImageUrl } from "@/lib/safeUrl";

const SOCIALS = [
  { key: "facebook", icon: "📘", label: "Facebook" },
  { key: "tiktok", icon: "🎵", label: "TikTok" },
  { key: "instagram", icon: "📸", label: "Instagram" },
  { key: "youtube", icon: "▶️", label: "YouTube" },
];

function initials(name) {
  return (name || "?").trim().slice(0, 1);
}

function ProfileContent({ slug }) {
  const { t } = useLanguage();
  const [creator, setCreator] = useState(null);
  const [loading, setLoading] = useState(true);
  const [contactOpen, setContactOpen] = useState(false);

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

  const projects = Array.isArray(creator?.projects) ? creator.projects.filter((p) => p?.title) : [];
  const skills = Array.isArray(creator?.skills) ? creator.skills : [];
  const socialLinks = SOCIALS.map((s) => ({ ...s, url: creator?.[`social_${s.key}`] })).filter(
    (s) => s.url,
  );

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6">
      <Link href="/creators" className="text-sm font-bold text-slate-500 hover:text-emerald-700 dark:text-slate-400 dark:hover:text-emerald-400">
        ← {t("profile.back")}
      </Link>

      {loading ? (
        <p className="mt-10 text-center text-sm font-semibold text-slate-400">…</p>
      ) : !creator ? (
        <div className="mt-10 rounded-3xl border border-slate-200 bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-slate-900">
          <p className="text-4xl" aria-hidden="true">🔍</p>
          <h1 className="mt-4 text-xl font-black text-slate-900 dark:text-slate-100">{t("profile.notFound")}</h1>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/creators" className="rounded-full bg-emerald-600 px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-emerald-700">
              {t("profile.back")}
            </Link>
            <Link href="/creator" className="rounded-full border border-slate-300 px-6 py-3 text-sm font-bold text-slate-700 transition-colors hover:border-emerald-500 dark:border-slate-600 dark:text-slate-300">
              {t("profile.join")}
            </Link>
          </div>
        </div>
      ) : creator.status !== "active" ? (
        // Only the owner (or an admin) can reach this branch — RLS hides
        // pending/rejected rows from everyone else.
        <div
          role="status"
          className={`mt-10 rounded-3xl border px-6 py-14 text-center ${
            creator.status === "rejected"
              ? "border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950"
              : "border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950"
          }`}
        >
          <p className="text-4xl" aria-hidden="true">
            {creator.status === "rejected" ? "✕" : "⏳"}
          </p>
          <h1
            className={`mt-4 text-xl font-black ${
              creator.status === "rejected"
                ? "text-red-700 dark:text-red-300"
                : "text-amber-700 dark:text-amber-300"
            }`}
          >
            {creator.status === "rejected" ? t("creator.statusRejected") : t("creator.statusPending")}
          </h1>
          <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-slate-600 dark:text-slate-400">
            {creator.status === "rejected" ? t("profile.rejectedHint") : t("profile.pendingHint")}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/creator" className="rounded-full bg-violet-600 px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-violet-700">
              {t("profile.editRequest")}
            </Link>
            <Link href="/creators" className="rounded-full border border-slate-300 px-6 py-3 text-sm font-bold text-slate-700 transition-colors hover:border-emerald-500 dark:border-slate-600 dark:text-slate-300">
              {t("profile.back")}
            </Link>
          </div>
        </div>
      ) : (
        <>
          {/* Identity card */}
          <section className="mt-4 overflow-hidden rounded-3xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
            <div className="h-20 bg-gradient-to-l from-emerald-500 via-teal-400 to-emerald-600" aria-hidden="true" />
            <div className="-mt-12 flex flex-col items-center px-6 pb-6 text-center">
              {creator.avatar_url && safeImageUrl(creator.avatar_url) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={safeImageUrl(creator.avatar_url)}
                  alt={creator.display_name}
                  className="h-24 w-24 rounded-2xl border-4 border-white object-cover shadow-lg dark:border-slate-900"
                />
              ) : (
                <span className="flex h-24 w-24 items-center justify-center rounded-2xl border-4 border-white bg-emerald-600 text-4xl font-black text-white shadow-lg dark:border-slate-900" aria-hidden="true">
                  {initials(creator.display_name)}
                </span>
              )}

              <h1 className="mt-4 text-2xl font-black text-slate-900 dark:text-slate-100">{creator.display_name}</h1>
              {creator.headline && (
                <p className="mt-1.5 text-sm font-semibold leading-6 text-slate-500 dark:text-slate-400">{creator.headline}</p>
              )}

              {skills.length > 0 && (
                <ul className="mt-4 flex flex-wrap justify-center gap-2" aria-label={t("profile.skills")}>
                  {skills.map((s) => (
                    <li key={s} className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-900">
                      {s}
                    </li>
                  ))}
                </ul>
              )}

              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                {creator.contact_email && (
                  <button
                    type="button"
                    onClick={() => setContactOpen((v) => !v)}
                    aria-expanded={contactOpen}
                    className="pressable rounded-full bg-emerald-600 px-6 py-3 text-sm font-black text-white transition-colors hover:bg-emerald-700"
                  >
                    💬 {t("profile.contact")}
                  </button>
                )}
                <ShareButton title={`${creator.display_name} | Etsydz`} text={creator.headline || ""} />
              </div>

              {contactOpen && creator.contact_email && (
                <div className="anim-fade-in mt-4 rounded-2xl bg-slate-50 px-5 py-4 dark:bg-slate-800">
                  <a
                    href={`mailto:${creator.contact_email}`}
                    className="rounded-full border border-slate-200 bg-white px-5 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:border-emerald-500 hover:text-emerald-700 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300"
                    dir="ltr"
                  >
                    📧 {creator.contact_email}
                  </a>
                </div>
              )}

              {socialLinks.length > 0 && (
                <nav className="mt-5 flex flex-wrap justify-center gap-2.5" aria-label={t("profile.social")}>
                  {socialLinks.map((s) => (
                    <a
                      key={s.key}
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="pressable inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-black text-slate-700 transition-colors hover:border-emerald-500 hover:text-emerald-700 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300"
                    >
                      <span aria-hidden="true">{s.icon}</span>
                      {s.label}
                    </a>
                  ))}
                </nav>
              )}
            </div>
          </section>

          {creator.bio && (
            <section className="mt-6 rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-900" aria-labelledby="cr-bio-heading">
              <h2 id="cr-bio-heading" className="text-base font-black text-slate-900 dark:text-slate-100">
                {t("profile.bio")}
              </h2>
              <p className="mt-3 text-sm leading-8 text-slate-600 dark:text-slate-400">{creator.bio}</p>
            </section>
          )}

          <section className="mt-6" aria-labelledby="cr-projects-heading">
            <h2 id="cr-projects-heading" className="text-base font-black text-slate-900 dark:text-slate-100">
              {t("profile.projects")}
            </h2>
            {projects.length === 0 ? (
              <p className="mt-3 rounded-3xl border border-dashed border-slate-300 px-6 py-10 text-center text-sm font-semibold text-slate-400 dark:border-slate-700 dark:text-slate-500">
                {t("profile.noProjects")}
              </p>
            ) : (
              <ul className="mt-3 grid gap-4 sm:grid-cols-2">
                {projects.map((p, i) => {
                  const img = p.image && safeImageUrl(p.image);
                  const card = (
                    <span className="block h-full overflow-hidden rounded-2xl border border-slate-200 bg-white transition-all hover:-translate-y-0.5 hover:border-emerald-400 hover:shadow-md dark:border-slate-700 dark:bg-slate-900 dark:hover:border-emerald-700">
                      {img && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={img} alt={p.title} loading="lazy" className="h-40 w-full object-cover" />
                      )}
                      <span className="block p-5">
                        <span className="flex items-center gap-2 text-xs font-black text-emerald-700 dark:text-emerald-400">
                          <span aria-hidden="true">🛠️</span>
                          {t("profile.project")} #{i + 1}
                        </span>
                        <span className="mt-2 block text-sm font-black leading-6 text-slate-900 dark:text-slate-100">{p.title}</span>
                        {p.description && (
                          <span className="mt-2 block text-sm leading-7 text-slate-500 dark:text-slate-400">{p.description}</span>
                        )}
                        {p.url && (
                          <span className="mt-3 inline-block text-xs font-bold text-emerald-700 dark:text-emerald-400" dir="ltr">
                            {t("profile.visit")} ↗
                          </span>
                        )}
                      </span>
                    </span>
                  );
                  return (
                    <li key={i}>
                      {p.url ? (
                        <a href={p.url} target="_blank" rel="noopener noreferrer nofollow" className="block h-full">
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

          <div className="mt-10 rounded-3xl bg-slate-900 px-6 py-8 text-center dark:bg-slate-800">
            <p className="text-sm font-bold text-slate-300 dark:text-slate-200">{t("profile.joinText")}</p>
            <Link
              href="/creator"
              className="mt-4 inline-block rounded-full bg-emerald-500 px-7 py-3 text-sm font-black text-white transition-colors hover:bg-emerald-400"
            >
              {t("profile.join")} →
            </Link>
          </div>
        </>
      )}
    </main>
  );
}

export default function CreatorProfile({ slug }) {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-background">
          <Header />
          <ProfileContent slug={slug} />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
