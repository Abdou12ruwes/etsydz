"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { signedUpload } from "@/lib/signedUpload";
import { normalizeHttpsUrl } from "@/lib/safeUrl";
import { validateImageFile } from "@/lib/fileValidation";
import { WILAYAS, wilayaLabel } from "@/lib/wilayas";

function normalizeSlug(value) {
  return value
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function StatusCard({ store }) {
  const { t } = useLanguage();
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-sm">
      <h2 className="text-lg font-extrabold text-slate-900 dark:text-slate-100">{store.store_name}</h2>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        /{store.slug} · {t("sell.statusLabel")}: {t(`sell.status.${store.status}`)}
      </p>
      <p className="mt-4 rounded-xl bg-slate-50 dark:bg-slate-800 px-4 py-3 text-sm font-medium text-slate-700 dark:text-slate-300">
        {t(`sell.msg.${store.status}`)}
      </p>
      <Link
        href="/"
        className="mt-6 inline-block rounded-full bg-emerald-600 px-7 py-3 text-sm font-bold text-white transition-colors hover:bg-emerald-700"
      >
        {t("sell.backHome")}
      </Link>
    </div>
  );
}

function SellContent() {
  const { lang, t } = useLanguage();
  const { user, loading: authLoading } = useAuth();
  const [store, setStore] = useState(null);
  const [checking, setChecking] = useState(true);
  // A creator account is profile+messages only — never a store. Probed
  // alongside the store so /sell can swap the form for a blocked notice.
  const [isCreator, setIsCreator] = useState(false);
  // wilaya column needs a one-line DB migration; probed here so the form
  // works before and after (field appears once supported).
  const [wilayaSupported, setWilayaSupported] = useState(false);
  const [form, setForm] = useState({
    storeName: "",
    slug: "",
    description: "",
    website: "",
    logo: "",
    banner: "",
    storeType: "",
    phone: "",
    email: "",
    facebook: "",
    tiktok: "",
    wilaya: "",
  });
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);
  // Store images are picked as files and uploaded only after the seller
  // row exists (storage RLS requires an owned seller record).
  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState("");
  const [bannerFile, setBannerFile] = useState(null);
  const [bannerPreview, setBannerPreview] = useState("");
  const logoInputRef = useRef(null);
  const bannerInputRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    async function checkExisting() {
      if (authLoading) return;
      if (!user) {
        setChecking(false);
        return;
      }
      try {
        const supabase = getSupabaseClient();
        const probe = await supabase
          .from("sellers")
          .select("id,wilaya")
          .eq("user_id", user.id)
          .maybeSingle();
        // Missing column (pre-migration) errors; a null-data no-store
        // result does not. Only then is the field enabled.
        if (!probe.error) {
          if (!cancelled) setWilayaSupported(true);
        }
        const { data } = await supabase
          .from("sellers")
          .select("id,store_name,slug,status")
          .eq("user_id", user.id)
          .maybeSingle();
        if (!cancelled && data) setStore(data);
        const { data: creatorRow } = await supabase
          .from("creators")
          .select("id")
          .eq("user_id", user.id)
          .maybeSingle();
        if (!cancelled) setIsCreator(Boolean(creatorRow));
      } catch {
        // Error state surfaces on submit; keep form usable.
      } finally {
        if (!cancelled) setChecking(false);
      }
    }
    checkExisting();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user]);

  const set = (key) => (e) => {
    const value = e.target.value;
    setForm((f) => ({
      ...f,
      [key]: key === "slug" ? normalizeSlug(value) : value,
    }));
  };

  const pickFile = (which) => (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setError("");
    const check = validateImageFile(f.name, f.size, f.type);
    if (!check.ok) {
      return setError(t(check.reason === "size" ? "up.tooLarge" : "up.badType"));
    }
    if (which === "logo") {
      if (logoPreview.startsWith("blob:")) URL.revokeObjectURL(logoPreview);
      setLogoFile(f);
      setLogoPreview(URL.createObjectURL(f));
    } else {
      if (bannerPreview.startsWith("blob:")) URL.revokeObjectURL(bannerPreview);
      setBannerFile(f);
      setBannerPreview(URL.createObjectURL(f));
    }
  };

  const clearFile = (which) => () => {
    if (which === "logo") {
      if (logoPreview.startsWith("blob:")) URL.revokeObjectURL(logoPreview);
      setLogoFile(null);
      setLogoPreview("");
    } else {
      if (bannerPreview.startsWith("blob:")) URL.revokeObjectURL(bannerPreview);
      setBannerFile(null);
      setBannerPreview("");
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    const name = form.storeName.trim();
    const slug = form.slug.trim();
    const description = form.description.trim();
    // Link fields accept input without a scheme ("facebook.com/…");
    // https:// is added automatically, null means unparseable.
    const website = normalizeHttpsUrl(form.website);
    const storeType = form.storeType;
    const phone = form.phone.trim();
    const email = form.email.trim();
    const facebook = normalizeHttpsUrl(form.facebook);
    const tiktok = normalizeHttpsUrl(form.tiktok);
    const wilaya = form.wilaya;

    if (!name) return setError(t("sell.nameRequired"));
    if (name.length > 80) return setError(t("sell.nameTooLong"));
    if (!slug) return setError(t("sell.slugRequired"));
    if (!/^[a-z0-9-]+$/.test(slug)) return setError(t("sell.slugInvalid"));
    if (storeType !== "digital" && storeType !== "physical") return setError(t("store.typeRequired"));
    if (description.length > 500) return setError(t("sell.descTooLong"));
    if (!logoFile) return setError(t("sell.logoRequired"));
    if (website === null)
      return setError(t("sell.invalidUrl"));
    if (facebook === null || tiktok === null)
      return setError(t("store.urlInvalid"));
    if (storeType === "physical") {
      if (!description) return setError(t("sell.descTooLong"));
      if (!/^[+\d][\d\s-]{5,19}$/.test(phone)) return setError(t("store.phoneInvalid"));
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setError(t("store.emailInvalid"));
    }

    setBusy(true);
    try {
      const supabase = getSupabaseClient();
      if (!supabase || !user) throw new Error("not authenticated");
      // Phase 1: create the pending seller row first (or reuse the one
      // from a previous interrupted attempt). Storage RLS only allows
      // uploads under an owned seller record, and owners cannot delete
      // their row, so images are uploaded right after creation.
      // user_id comes ONLY from the session. status is hardcoded pending:
      // the client can never submit approved/suspended.
      const { data: existing } = await supabase
        .from("sellers")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle();
      const base = {
        store_name: name,
        slug,
        description: description || null,
        website_url: website || null,
        store_type: storeType,
        phone: storeType === "physical" ? phone : null,
        email: storeType === "physical" ? email : null,
        facebook_url: facebook || null,
        tiktok_url: tiktok || null,
      };
      if (wilayaSupported) base.wilaya = wilaya || null;
      let data;
      if (existing) {
        const { data: updated, error: updateError } = await supabase
          .from("sellers")
          .update(base)
          .eq("id", existing.id)
          .eq("user_id", user.id)
          .select("id,store_name,slug,status")
          .single();
        if (updateError) {
          if (updateError.code === "23505") return setError(t("sell.duplicate"));
          return setError(t("sell.submitFailed"));
        }
        data = updated;
      } else {
        const { data: created, error: insertError } = await supabase
          .from("sellers")
          .insert({ user_id: user.id, logo_url: null, banner_url: null, status: "pending", ...base })
          .select("id,store_name,slug,status")
          .single();
        if (insertError) {
          if (insertError.code === "23505") return setError(t("sell.duplicate"));
          return setError(t("sell.submitFailed"));
        }
        data = created;
      }
      // Phase 2: upload the picked images under the new seller folder.
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL.replace(/\/$/, "");
      const uploadImage = async (file, kind) => {
        const ext = file.name.toLowerCase().split(".").pop();
        const path = `sellers/${data.id}/${kind}.${ext}`;
        await signedUpload({ bucket: "product-images", path, file });
        return `${supabaseUrl}/storage/v1/object/public/product-images/${path}`;
      };
      let logoUrl;
      try {
        logoUrl = await uploadImage(logoFile, "logo");
      } catch {
        return setError(t("up.failed"));
      }
      let bannerUrl = null;
      if (bannerFile) {
        try {
          bannerUrl = await uploadImage(bannerFile, "banner");
        } catch {
          // Banner is optional: keep going with the logo only.
        }
      }
      // Phase 3: attach the uploaded URLs to the seller row.
      const { error: updateError } = await supabase
        .from("sellers")
        .update({ logo_url: logoUrl, banner_url: bannerUrl })
        .eq("id", data.id)
        .eq("user_id", user.id);
      if (updateError) return setError(t("sell.submitFailed"));
      setStore({ ...data, logo_url: logoUrl, banner_url: bannerUrl });
      setSuccess(true);
    } catch {
      setError(t("sell.submitFailed"));
    } finally {
      setBusy(false);
    }
  };

  const inputCls =
    "h-12 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 text-sm text-slate-900 dark:text-slate-100 outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-500 focus:bg-white";

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-14 sm:px-6">
      <h1 className="text-center text-2xl font-black text-slate-900 dark:text-slate-100 sm:text-3xl">
        {t("sell.pageTitle")}
      </h1>

      {authLoading || checking ? (
        <p className="mt-10 text-center text-sm text-slate-500 dark:text-slate-400">{t("sell.loading")}</p>
      ) : !user ? (
        <div className="mx-auto mt-8 max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 text-center shadow-sm">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">{t("sell.loginRequired")}</p>
          <div className="mt-5 flex gap-3">
            <Link
              href="/login"
              className="flex h-11 flex-1 items-center justify-center rounded-xl bg-emerald-600 text-sm font-bold text-white hover:bg-emerald-700"
            >
              {t("auth.loginButton")}
            </Link>
            <Link
              href="/signup"
              className="flex h-11 flex-1 items-center justify-center rounded-xl border border-emerald-600 text-sm font-bold text-emerald-700 dark:text-emerald-400"
            >
              {t("auth.createAccount")}
            </Link>
          </div>
        </div>
      ) : isCreator ? (
        // Creator accounts can't sell: profile editing and messages only.
        <div className="mx-auto mt-8 max-w-md rounded-2xl border border-violet-200 bg-violet-50 p-6 text-center shadow-sm dark:border-violet-900 dark:bg-violet-950">
          <p className="text-4xl" aria-hidden="true">🚫</p>
          <h2 className="mt-3 text-lg font-black text-violet-900 dark:text-violet-100">
            {t("sell.creatorBlocked")}
          </h2>
          <p className="mt-2 text-sm leading-6 text-violet-700 dark:text-violet-300">
            {t("sell.creatorBlockedHint")}
          </p>
          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/creator"
              className="flex h-11 flex-1 items-center justify-center rounded-xl bg-violet-600 text-sm font-bold text-white hover:bg-violet-700"
            >
              {t("nav.myProfile")}
            </Link>
            <Link
              href="/messages"
              className="flex h-11 flex-1 items-center justify-center rounded-xl border border-violet-600 text-sm font-bold text-violet-700 hover:bg-violet-100 dark:text-violet-300 dark:hover:bg-violet-900"
            >
              {t("nav.messages")}
            </Link>
          </div>
        </div>
      ) : store ? (
        <div className="mt-8">
          {success && (
            <p role="status" className="mb-4 rounded-xl bg-emerald-50 dark:bg-emerald-950 px-4 py-3 text-sm font-medium text-emerald-800 dark:text-emerald-300">
              {t("sell.success")}
            </p>
          )}
          <StatusCard store={store} />
        </div>
      ) : (
        <form onSubmit={submit} className="mt-8 flex flex-col gap-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-sm" noValidate>
          <div>
            <label htmlFor="sell-name" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
              {t("sell.storeName")}
            </label>
            <input
              id="sell-name"
              type="text"
              value={form.storeName}
              onChange={set("storeName")}
              placeholder={t("sell.storeNamePlaceholder")}
              maxLength={80}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="sell-slug" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
              {t("sell.slug")}
            </label>
            <input
              id="sell-slug"
              type="text"
              value={form.slug}
              onChange={set("slug")}
              placeholder="my-store"
              className={inputCls}
              dir="ltr"
            />
            <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">{t("sell.slugHint")}</p>
          </div>
          <div>
            <span className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("store.type")}</span>
            <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label={t("store.type")}>
              {["digital", "physical"].map((st) => (
                <button
                  key={st}
                  type="button"
                  role="radio"
                  aria-checked={form.storeType === st}
                  onClick={() => setForm((f) => ({ ...f, storeType: st }))}
                  className={`rounded-xl border p-4 text-center transition-colors ${
                    form.storeType === st
                      ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950"
                      : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300"
                  }`}
                >
                  <span aria-hidden="true" className="block text-2xl">{st === "digital" ? "💾" : "🏪"}</span>
                  <span className="mt-1 block text-sm font-bold text-slate-800 dark:text-slate-200">
                    {t(st === "digital" ? "store.digital" : "store.physical")}
                  </span>
                </button>
              ))}
            </div>
          </div>
          {form.storeType === "physical" && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="sell-phone" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
                    {t("store.phone")}
                  </label>
                  <input
                    id="sell-phone"
                    type="tel"
                    value={form.phone}
                    onChange={set("phone")}
                    maxLength={20}
                    className={inputCls}
                    dir="ltr"
                  />
                </div>
                <div>
                  <label htmlFor="sell-email" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
                    {t("store.email")}
                  </label>
                  <input
                    id="sell-email"
                    type="email"
                    value={form.email}
                    onChange={set("email")}
                    maxLength={160}
                    className={inputCls}
                    dir="ltr"
                  />
                </div>
              </div>
            </>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="sell-facebook" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
                {t("store.facebook")} <span className="font-normal text-slate-400">({t("store.optional")})</span>
              </label>
              <input
                id="sell-facebook"
                type="url"
                value={form.facebook}
                onChange={set("facebook")}
                placeholder="facebook.com/…"
                className={inputCls}
                dir="ltr"
              />
            </div>
            <div>
              <label htmlFor="sell-tiktok" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
                {t("store.tiktok")} <span className="font-normal text-slate-400">({t("store.optional")})</span>
              </label>
              <input
                id="sell-tiktok"
                type="url"
                value={form.tiktok}
                onChange={set("tiktok")}
                placeholder="tiktok.com/@…"
                className={inputCls}
                dir="ltr"
              />
            </div>
          </div>
          <div>
            <label htmlFor="sell-desc" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
              {t("sell.description")}
            </label>
            <textarea
              id="sell-desc"
              value={form.description}
              onChange={set("description")}
              rows={4}
              maxLength={500}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-3 text-sm text-slate-900 dark:text-slate-100 outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-500 focus:bg-white"
            />
          </div>
          <div>
            <label htmlFor="sell-website" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
              {t("sell.website")}
            </label>
            <input
              id="sell-website"
              type="url"
              value={form.website}
              onChange={set("website")}
              placeholder="example.com"
              className={inputCls}
              dir="ltr"
            />
          </div>
          {wilayaSupported && (
          <div>
            <label htmlFor="sell-wilaya" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
              {t("ord.wilaya")} <span className="font-normal text-slate-400">({t("store.optional")})</span>
            </label>
            <select id="sell-wilaya" value={form.wilaya} onChange={set("wilaya")} className={inputCls}>
              <option value="">{t("ord.selectWilaya")}</option>
              {WILAYAS.map((w) => (
                <option key={w.code} value={w.code}>
                  {w.code} - {wilayaLabel(w.code, lang)}
                </option>
              ))}
            </select>
          </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <span className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
                {t("sell.logo")} *
              </span>
              {logoPreview ? (
                <div className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={logoPreview} alt="" className="h-16 w-16 rounded-xl border border-slate-200 dark:border-slate-700 object-cover" />
                  <button type="button" onClick={clearFile("logo")} className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-bold text-red-600 dark:text-red-400 hover:border-red-300">
                    {t("up.remove")}
                  </button>
                </div>
              ) : (
                <div>
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 px-4 text-sm font-bold text-slate-700 dark:text-slate-300 hover:border-emerald-500"
                  >
                    {t("up.uploadImage")}
                  </button>
                  <input ref={logoInputRef} type="file" accept="image/*" onChange={pickFile("logo")} className="hidden" aria-label={t("sell.logo")} />
                </div>
              )}
            </div>
            <div>
              <span className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
                {t("sell.banner")}
              </span>
              {bannerPreview ? (
                <div className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={bannerPreview} alt="" className="h-16 w-16 rounded-xl border border-slate-200 dark:border-slate-700 object-cover" />
                  <button type="button" onClick={clearFile("banner")} className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-bold text-red-600 dark:text-red-400 hover:border-red-300">
                    {t("up.remove")}
                  </button>
                </div>
              ) : (
                <div>
                  <button
                    type="button"
                    onClick={() => bannerInputRef.current?.click()}
                    className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 px-4 text-sm font-bold text-slate-700 dark:text-slate-300 hover:border-emerald-500"
                  >
                    {t("up.uploadImage")}
                  </button>
                  <input ref={bannerInputRef} type="file" accept="image/*" onChange={pickFile("banner")} className="hidden" aria-label={t("sell.banner")} />
                </div>
              )}
            </div>
          </div>
          {error && (
            <p role="alert" className="rounded-xl bg-red-50 dark:bg-red-950 px-4 py-3 text-sm font-medium text-red-700 dark:text-red-400">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={busy}
            className="h-12 rounded-xl bg-emerald-600 text-sm font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
          >
            {busy ? "..." : t("sell.submit")}
          </button>
        </form>
      )}
    </main>
  );
}

export default function SellPage() {
  return (
    <LanguageProvider>
      <AuthProvider>
      <div className="flex min-h-screen flex-col bg-background">
        <Header />
        <SellContent />
        <Footer />
      </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
