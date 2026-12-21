"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ImageUploader from "@/components/ImageUploader";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { normalizeHttpsUrl } from "@/lib/safeUrl";

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const SLUG_RE = /^[a-z0-9-]{3,40}$/;
const MAX_PROJECTS = 20;
const MAX_SKILLS = 3;

const SPECIALTY_OPTIONS = [
  { key: "designer", ar: "مصمم", fr: "Designer", en: "Designer" },
  { key: "content", ar: "صانع محتوى", fr: "Créateur de contenu", en: "Content creator" },
  { key: "developer", ar: "مبرمج", fr: "Développeur", en: "Developer" },
  { key: "ai", ar: "خبير ذكاء اصطناعي", fr: "Expert en IA", en: "AI expert" },
  { key: "video", ar: "مصمم فيديوهات", fr: "Vidéaste", en: "Video creator" },
  { key: "ebook", ar: "صانع كتب رقمية", fr: "Créateur de livres numériques", en: "Digital book creator" },
];

const inputCls =
  "h-11 w-full rounded-xl border border-slate-200 bg-white px-4 text-sm text-slate-800 outline-none transition-colors focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100";
const labelCls = "mb-1.5 block text-sm font-bold text-slate-700 dark:text-slate-200";

const SOCIALS = [
  { key: "facebook", icon: "📘", placeholder: "facebook.com/…" },
  { key: "tiktok", icon: "🎵", placeholder: "tiktok.com/@…" },
  { key: "instagram", icon: "📸", placeholder: "instagram.com/…" },
  { key: "youtube", icon: "▶️", placeholder: "youtube.com/…" },
];

function CreatorContent() {
  const { t, lang } = useLanguage();
  const { user, loading } = useAuth();
  const router = useRouter();

  const [profile, setProfile] = useState(null);
  const [fetching, setFetching] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [savedMsg, setSavedMsg] = useState("");

  const [form, setForm] = useState({
    displayName: "",
    headline: "",
    bio: "",
    email: "",
    slug: "",
  });
  const [avatar, setAvatar] = useState("");
  const [cover, setCover] = useState("");
  const [social, setSocial] = useState({ facebook: "", tiktok: "", instagram: "", youtube: "" });
  const [projects, setProjects] = useState([]);
  const [skills, setSkills] = useState([]);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.push("/login");
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const supabase = getSupabaseClient();
        const { data } = await supabase
          .from("creators")
          .select("*")
          .eq("user_id", user.id)
          .maybeSingle();
        if (cancelled || !data) return;
        setProfile(data);
        setForm({
          displayName: data.display_name || "",
          headline: data.headline || "",
          bio: data.bio || "",
          email: data.contact_email || "",
          slug: data.slug || "",
        });
        setAvatar(data.avatar_url || "");
        setCover(data.cover_url || "");
        setSocial({
          facebook: data.social_facebook || "",
          tiktok: data.social_tiktok || "",
          instagram: data.social_instagram || "",
          youtube: data.social_youtube || "",
        });
        setProjects(Array.isArray(data.projects) ? data.projects : []);
        setSkills((Array.isArray(data.skills) ? data.skills : []).slice(0, MAX_SKILLS));
      } catch {
        // Form stays empty; saving will still work.
      } finally {
        if (!cancelled) setFetching(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loading, user, router]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const toggleSkill = (key) => {
    setSkills((list) => {
      if (list.includes(key)) return list.filter((s) => s !== key);
      if (list.length >= MAX_SKILLS) return list;
      return [...list, key];
    });
  };

  const setProject = (i, key, value) =>
    setProjects((list) => list.map((p, idx) => (idx === i ? { ...p, [key]: value } : p)));

  const addProject = () => {
    if (projects.length >= MAX_PROJECTS) return;
    setProjects((list) => [...list, { title: "", description: "", url: "", image: "" }]);
  };

  const removeProject = (i) => setProjects((list) => list.filter((_, idx) => idx !== i));

  const save = async (e) => {
    e.preventDefault();
    setError("");
    setSavedMsg("");
    const displayName = form.displayName.trim();
    if (displayName.length < 2) return setError(t("creator.nameRequired"));

    const slug = form.slug.trim() || `c-${crypto.randomUUID().slice(0, 6)}`;
    if (!SLUG_RE.test(slug)) return setError(t("creator.slugInvalid"));

    const email = form.email.trim();
    if (email && !EMAIL_RE.test(email)) return setError(t("creator.emailInvalid"));

    const cleanSocial = {};
    for (const { key } of SOCIALS) {
      // Accepts "facebook.com/…" — https:// is added automatically.
      const url = normalizeHttpsUrl(social[key]);
      if (url === null) return setError(t("creator.linkInvalid"));
      cleanSocial[`social_${key}`] = url || null;
    }

    const cleanProjects = [];
    for (const p of projects) {
      const title = (p.title || "").trim();
      if (!title) continue;
      // Stored projects keep an optional link as null, so coerce it back to
      // an empty string before validating; otherwise an old project would
      // block saving every time a new one is added.
      const url = normalizeHttpsUrl(typeof p.url === "string" ? p.url : "");
      if (url === null) return setError(t("creator.linkInvalid"));
      cleanProjects.push({
        title,
        description: (p.description || "").trim(),
        url: url || null,
        image: (p.image || "").trim(),
      });
    }
    if (cleanProjects.length > MAX_PROJECTS) return setError(t("creator.projectsTooMany"));

    const payload = {
      display_name: displayName,
      headline: form.headline.trim() || null,
      bio: form.bio.trim() || null,
      avatar_url: avatar || null,
      cover_url: cover || null,
      skills,
      projects: cleanProjects,
      contact_email: email || null,
      ...cleanSocial,
      slug,
    };
    // A rejected request goes back into the review queue on resubmit.
    // (The DB guard only allows admins to move a row TO "active".)
    if (profile && profile.status === "rejected") payload.status = "pending";

    setBusy(true);
    try {
      const supabase = getSupabaseClient();
      const { data, error: err } = profile
        ? await supabase.from("creators").update(payload).eq("id", profile.id).select().single()
        : await supabase
            .from("creators")
            .insert({ user_id: user.id, ...payload })
            .select()
            .single();
      if (err) {
        if (err.code === "23505") setError(t("creator.slugTaken"));
        else setError(t("creator.failed"));
        return;
      }
      setProfile(data);
      setSavedMsg(
        data.status === "pending"
          ? t("creator.requestPending")
          : profile
            ? t("creator.updated")
            : t("creator.created"),
      );
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setError(t("creator.failed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100">{t("creator.title")}</h1>
      <p className="mt-2 text-sm leading-7 text-slate-500 dark:text-slate-400">{t("creator.subtitle")}</p>

      {profile && (
        <div
          role="status"
          className={`mt-4 flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3 ring-1 ${
            profile.status === "active"
              ? "bg-emerald-50 ring-emerald-200 dark:bg-emerald-950 dark:ring-emerald-900"
              : profile.status === "rejected"
                ? "bg-red-50 ring-red-200 dark:bg-red-950 dark:ring-red-900"
                : "bg-amber-50 ring-amber-200 dark:bg-amber-950 dark:ring-amber-900"
          }`}
        >
          <span
            className={`text-sm font-bold ${
              profile.status === "active"
                ? "text-emerald-700 dark:text-emerald-300"
                : profile.status === "rejected"
                  ? "text-red-700 dark:text-red-300"
                  : "text-amber-700 dark:text-amber-300"
            }`}
          >
            {savedMsg ||
              (profile.status === "active"
                ? "✓ " + t("creator.statusActive")
                : profile.status === "rejected"
                  ? "✕ " + t("creator.statusRejected")
                  : "⏳ " + t("creator.statusPending"))}
          </span>
          {profile.status === "active" && (
            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
              {t("creator.boosted")}
            </span>
          )}
          <Link
            href={`/creators/${profile.slug}`}
            className="ms-auto rounded-full bg-emerald-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-emerald-700"
          >
            {t("creator.view")} ←
          </Link>
        </div>
      )}

      {fetching ? (
        <p className="mt-8 text-sm font-semibold text-slate-400">…</p>
      ) : (
        <form onSubmit={save} className="mt-6 flex flex-col gap-5" noValidate>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cr-name" className={labelCls}>
                  {t("creator.name")} *
                </label>
                <input id="cr-name" value={form.displayName} onChange={set("displayName")} className={inputCls} maxLength={80} required />
              </div>
              <div>
                <label htmlFor="cr-headline" className={labelCls}>
                  {t("creator.headline")}
                </label>
                <input id="cr-headline" value={form.headline} onChange={set("headline")} className={inputCls} maxLength={140} placeholder={t("creator.headlineHint")} />
              </div>
            </div>

            <div className="mt-5">
              <div className="mb-2 flex items-center justify-between gap-3">
                <span className={labelCls + " mb-0"}>{t("creator.specialties")}</span>
                <span className="text-xs font-bold text-slate-400 dark:text-slate-500">
                  {skills.length}/{MAX_SKILLS}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {SPECIALTY_OPTIONS.map((s) => {
                  const active = skills.includes(s.key);
                  return (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => toggleSkill(s.key)}
                      aria-pressed={active}
                      className={`rounded-xl border px-4 py-2 text-xs font-bold transition-colors ${
                        active
                          ? "border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                          : "border-slate-200 bg-white text-slate-600 hover:border-emerald-300 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-emerald-800"
                      }`}
                    >
                      {s[lang] || s.ar}
                    </button>
                  );
                })}
              </div>
              <p className="mt-1.5 text-xs text-slate-400 dark:text-slate-500">{t("creator.specialtiesHint")}</p>
            </div>

            <div className="mt-4">
              <label htmlFor="cr-bio" className={labelCls}>
                {t("creator.bio")}
              </label>
              <textarea id="cr-bio" value={form.bio} onChange={set("bio")} rows={4} maxLength={1000} className={`${inputCls} h-auto py-3 leading-7`} placeholder={t("creator.bioHint")} />
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <span className={labelCls}>{t("creator.avatar")}</span>
                <ImageUploader basePath={`creators/${user?.id || ""}`} value={avatar} onChange={setAvatar} />
              </div>
              <div>
                <span className={labelCls}>{t("creator.cover")}</span>
                <ImageUploader basePath={`creators/${user?.id || ""}/cover`} value={cover} onChange={setCover} />
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
            <h2 className="text-base font-black text-slate-900 dark:text-slate-100">{t("creator.contact")}</h2>
            <div className="mt-4">
              <label htmlFor="cr-email" className={labelCls}>
                {t("creator.email")}
              </label>
              <input id="cr-email" type="email" dir="ltr" value={form.email} onChange={set("email")} className={inputCls} />
            </div>
            <div className="mt-4">
              <label htmlFor="cr-slug" className={labelCls}>
                {t("creator.slug")}
              </label>
              <input id="cr-slug" dir="ltr" value={form.slug} onChange={set("slug")} className={inputCls} placeholder="your-name" maxLength={40} />
              <p className="mt-1.5 text-xs text-slate-400 dark:text-slate-500">{t("creator.slugHint")}</p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
            <h2 className="text-base font-black text-slate-900 dark:text-slate-100">{t("creator.social")}</h2>
            <p className="mt-1.5 text-xs text-slate-400 dark:text-slate-500">{t("creator.socialHint")}</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {SOCIALS.map(({ key, icon, placeholder }) => (
                <div key={key} className="flex items-center gap-2">
                  <span aria-hidden="true" className="text-lg">{icon}</span>
                  <input
                    aria-label={t(`creator.${key}`)}
                    value={social[key]}
                    onChange={(e) => setSocial((s) => ({ ...s, [key]: e.target.value }))}
                    className={inputCls}
                    dir="ltr"
                    maxLength={300}
                    placeholder={placeholder}
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-black text-slate-900 dark:text-slate-100">{t("creator.projects")}</h2>
              <button
                type="button"
                onClick={addProject}
                disabled={projects.length >= MAX_PROJECTS}
                className="rounded-full border border-emerald-500 px-4 py-2 text-xs font-bold text-emerald-700 transition-colors hover:bg-emerald-50 disabled:opacity-50 dark:text-emerald-400 dark:hover:bg-emerald-950"
              >
                + {t("creator.addProject")}
              </button>
            </div>
            <p className="mt-1.5 text-xs text-slate-400 dark:text-slate-500">{t("creator.projectsHint")}</p>

            <div className="mt-4 flex flex-col gap-4">
              {projects.length === 0 && (
                <p className="rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-400 dark:bg-slate-800 dark:text-slate-500">
                  {t("creator.projectsEmpty")}
                </p>
              )}
              {projects.map((p, i) => (
                <div key={i} className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-xs font-black text-slate-400">#{i + 1}</span>
                    <button
                      type="button"
                      onClick={() => removeProject(i)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-red-600 transition-colors hover:border-red-300 dark:border-slate-700 dark:text-red-400"
                    >
                      {t("creator.remove")}
                    </button>
                  </div>
                  <input
                    value={p.title}
                    onChange={(e) => setProject(i, "title", e.target.value)}
                    className={`${inputCls} mt-3`}
                    maxLength={120}
                    placeholder={t("creator.pTitle")}
                  />
                  <textarea
                    value={p.description}
                    onChange={(e) => setProject(i, "description", e.target.value)}
                    rows={2}
                    maxLength={600}
                    className={`${inputCls} mt-2 h-auto py-2.5`}
                    placeholder={t("creator.pDesc")}
                  />
                  <input
                    value={p.url}
                    onChange={(e) => setProject(i, "url", e.target.value)}
                    dir="ltr"
                    className={`${inputCls} mt-2`}
                    maxLength={300}
                    placeholder={t("creator.pLink")}
                  />
                  <div className="mt-3">
                    <span className="mb-1.5 block text-xs font-bold text-slate-500 dark:text-slate-400">
                      {t("creator.pImage")}
                    </span>
                    <ImageUploader
                      basePath={`creators/${user?.id || ""}`}
                      value={p.image || ""}
                      onChange={(url) => setProject(i, "image", url)}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {error && (
            <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-bold text-red-600 dark:bg-red-950 dark:text-red-400">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="h-12 rounded-2xl bg-emerald-600 px-8 text-base font-black text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
          >
            {busy ? "…" : profile ? t("creator.save") : t("creator.create")}
          </button>
        </form>
      )}
    </main>
  );
}

export default function CreatorPage() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-background">
          <Header />
          <CreatorContent />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
