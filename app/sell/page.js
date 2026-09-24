"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";

function normalizeSlug(value) {
  return value
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function isHttpsUrl(value) {
  if (!value) return true;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

function StatusCard({ store }) {
  const { t } = useLanguage();
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-extrabold text-slate-900">{store.store_name}</h2>
      <p className="mt-1 text-sm text-slate-500">
        /{store.slug} · {t("sell.statusLabel")}: {t(`sell.status.${store.status}`)}
      </p>
      <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm font-medium text-slate-700">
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
  const { t } = useLanguage();
  const { user, loading: authLoading } = useAuth();
  const [store, setStore] = useState(null);
  const [checking, setChecking] = useState(true);
  const [form, setForm] = useState({
    storeName: "",
    slug: "",
    description: "",
    website: "",
    logo: "",
    banner: "",
  });
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);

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
        const { data } = await supabase
          .from("sellers")
          .select("id,store_name,slug,status")
          .eq("user_id", user.id)
          .maybeSingle();
        if (!cancelled && data) setStore(data);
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

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    const name = form.storeName.trim();
    const slug = form.slug.trim();
    const description = form.description.trim();
    const website = form.website.trim();
    const logo = form.logo.trim();
    const banner = form.banner.trim();

    if (!name) return setError(t("sell.nameRequired"));
    if (name.length > 80) return setError(t("sell.nameTooLong"));
    if (!slug) return setError(t("sell.slugRequired"));
    if (!/^[a-z0-9-]+$/.test(slug)) return setError(t("sell.slugInvalid"));
    if (description.length > 500) return setError(t("sell.descTooLong"));
    if (!isHttpsUrl(website) || !isHttpsUrl(logo) || !isHttpsUrl(banner))
      return setError(t("sell.invalidUrl"));

    setBusy(true);
    try {
      const supabase = getSupabaseClient();
      if (!supabase || !user) throw new Error("not authenticated");
      // user_id comes ONLY from the session. status is hardcoded pending:
      // the client can never submit approved/suspended.
      const { data, error: insertError } = await supabase
        .from("sellers")
        .insert({
          user_id: user.id,
          store_name: name,
          slug,
          description: description || null,
          website_url: website || null,
          logo_url: logo || null,
          banner_url: banner || null,
          status: "pending",
        })
        .select("id,store_name,slug,status")
        .single();
      if (insertError) {
        if (insertError.code === "23505") return setError(t("sell.duplicate"));
        return setError(t("sell.submitFailed"));
      }
      setStore(data);
      setSuccess(true);
    } catch {
      setError(t("sell.submitFailed"));
    } finally {
      setBusy(false);
    }
  };

  const inputCls =
    "h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white";

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-14 sm:px-6">
      <h1 className="text-center text-2xl font-black text-slate-900 sm:text-3xl">
        {t("sell.pageTitle")}
      </h1>

      {authLoading || checking ? (
        <p className="mt-10 text-center text-sm text-slate-500">{t("sell.loading")}</p>
      ) : !user ? (
        <div className="mx-auto mt-8 max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <p className="text-sm font-medium text-slate-700">{t("sell.loginRequired")}</p>
          <div className="mt-5 flex gap-3">
            <Link
              href="/login"
              className="flex h-11 flex-1 items-center justify-center rounded-xl bg-emerald-600 text-sm font-bold text-white hover:bg-emerald-700"
            >
              {t("auth.loginButton")}
            </Link>
            <Link
              href="/signup"
              className="flex h-11 flex-1 items-center justify-center rounded-xl border border-emerald-600 text-sm font-bold text-emerald-700"
            >
              {t("auth.createAccount")}
            </Link>
          </div>
        </div>
      ) : store ? (
        <div className="mt-8">
          {success && (
            <p role="status" className="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
              {t("sell.success")}
            </p>
          )}
          <StatusCard store={store} />
        </div>
      ) : (
        <form onSubmit={submit} className="mt-8 flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm" noValidate>
          <div>
            <label htmlFor="sell-name" className="mb-1.5 block text-sm font-semibold text-slate-700">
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
            <label htmlFor="sell-slug" className="mb-1.5 block text-sm font-semibold text-slate-700">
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
            <p className="mt-1 text-xs text-slate-400">{t("sell.slugHint")}</p>
          </div>
          <div>
            <label htmlFor="sell-desc" className="mb-1.5 block text-sm font-semibold text-slate-700">
              {t("sell.description")}
            </label>
            <textarea
              id="sell-desc"
              value={form.description}
              onChange={set("description")}
              rows={4}
              maxLength={500}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white"
            />
          </div>
          <div>
            <label htmlFor="sell-website" className="mb-1.5 block text-sm font-semibold text-slate-700">
              {t("sell.website")}
            </label>
            <input
              id="sell-website"
              type="url"
              value={form.website}
              onChange={set("website")}
              placeholder="https://"
              className={inputCls}
              dir="ltr"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="sell-logo" className="mb-1.5 block text-sm font-semibold text-slate-700">
                {t("sell.logo")}
              </label>
              <input
                id="sell-logo"
                type="url"
                value={form.logo}
                onChange={set("logo")}
                placeholder="https://"
                className={inputCls}
                dir="ltr"
              />
            </div>
            <div>
              <label htmlFor="sell-banner" className="mb-1.5 block text-sm font-semibold text-slate-700">
                {t("sell.banner")}
              </label>
              <input
                id="sell-banner"
                type="url"
                value={form.banner}
                onChange={set("banner")}
                placeholder="https://"
                className={inputCls}
                dir="ltr"
              />
            </div>
          </div>
          {error && (
            <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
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
      <div className="flex min-h-screen flex-col bg-white">
        <Header />
        <SellContent />
        <Footer />
      </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
