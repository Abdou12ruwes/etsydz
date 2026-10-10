"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";

function AccountContent() {
  const { t } = useLanguage();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [phase, setPhase] = useState("loading");
  const [name, setName] = useState("");
  const [storeName, setStoreName] = useState("");
  const [storeSlug, setStoreSlug] = useState("");
  const [hasStore, setHasStore] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [savingStore, setSavingStore] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push("/login");
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const supabase = getSupabaseClient();
        if (!supabase) {
          await Promise.resolve();
          if (!cancelled) setPhase("error");
          return;
        }
        const [{ data: profile }, { data: seller }] = await Promise.all([
          supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
          supabase.from("sellers").select("id,store_name,slug").eq("user_id", user.id).maybeSingle(),
        ]);
        if (cancelled) return;
        setName(profile?.full_name || user.user_metadata?.full_name || "");
        if (seller) {
          setHasStore(true);
          setStoreName(seller.store_name || "");
          setStoreSlug(seller.slug || "");
        }
        setPhase("ready");
      } catch {
        if (!cancelled) setPhase("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user, router]);

  const saveName = async (e) => {
    e.preventDefault();
    setError("");
    setMsg("");
    const value = name.trim();
    if (!value) return setError(t("account.nameRequired"));
    setSavingName(true);
    try {
      const supabase = getSupabaseClient();
      // RLS "profiles_update_own" allows editing only your own row; the
      // anti-escalation trigger still blocks role changes.
      const { error } = await supabase
        .from("profiles")
        .update({ full_name: value })
        .eq("id", user.id);
      if (error) return setError(t("account.failed"));
      // Keep the auth display name (Header) in sync.
      try {
        await supabase.auth.updateUser({ data: { full_name: value } });
      } catch {
        // Profile row is the source of truth; metadata sync is best-effort.
      }
      setName(value);
      setMsg(t("account.saved"));
    } catch {
      setError(t("account.failed"));
    } finally {
      setSavingName(false);
    }
  };

  const saveStoreName = async (e) => {
    e.preventDefault();
    setError("");
    setMsg("");
    const value = storeName.trim();
    if (!value) return setError(t("account.storeNameRequired"));
    setSavingStore(true);
    try {
      const supabase = getSupabaseClient();
      // Slug stays unchanged so existing store links keep working.
      // RLS "sellers_update_own" + trigger: owners may edit the name,
      // but never the approval status.
      const { error } = await supabase
        .from("sellers")
        .update({ store_name: value })
        .eq("user_id", user.id);
      if (error) return setError(t("account.failed"));
      setStoreName(value);
      setMsg(t("account.saved"));
    } catch {
      setError(t("account.failed"));
    } finally {
      setSavingStore(false);
    }
  };

  if (phase === "loading" || phase === "error") {
    return (
      <main className="mx-auto w-full max-w-xl flex-1 px-4 py-14 text-center sm:px-6">
        <p className="text-sm text-slate-500 dark:text-slate-400">{t("dash.loading")}</p>
      </main>
    );
  }

  const inputCls =
    "h-11 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-sm text-slate-900 dark:text-slate-100 outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-500 focus:bg-white";

  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100">{t("account.title")}</h1>
      {user?.email && (
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400" dir="ltr">{user.email}</p>
      )}
      {msg && (
        <p role="status" className="mt-4 rounded-xl bg-emerald-50 dark:bg-emerald-950 px-4 py-3 text-sm font-medium text-emerald-800 dark:text-emerald-300">
          {msg}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-red-50 dark:bg-red-950 px-4 py-3 text-sm font-medium text-red-700 dark:text-red-400">
          {error}
        </p>
      )}

      <form onSubmit={saveName} className="mt-6 flex flex-col gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-sm">
        <label htmlFor="acc-name" className="text-sm font-semibold text-slate-700 dark:text-slate-300">
          {t("account.name")}
        </label>
        <input
          id="acc-name"
          value={name}
          onChange={(e) => setName(e.target.value.slice(0, 120))}
          maxLength={120}
          autoComplete="name"
          className={inputCls}
        />
        <button
          type="submit"
          disabled={savingName}
          className="h-11 rounded-xl bg-emerald-600 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
        >
          {savingName ? "..." : t("dash.save")}
        </button>
      </form>

      {hasStore && (
        <form onSubmit={saveStoreName} className="mt-4 flex flex-col gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-sm">
          <label htmlFor="acc-store" className="text-sm font-semibold text-slate-700 dark:text-slate-300">
            {t("account.storeName")}
          </label>
          <input
            id="acc-store"
            value={storeName}
            onChange={(e) => setStoreName(e.target.value.slice(0, 120))}
            maxLength={120}
            className={inputCls}
          />
          {storeSlug && (
            <p className="text-xs text-slate-500 dark:text-slate-400" dir="ltr">
              /stores/{storeSlug} · {t("account.slugNote")}
            </p>
          )}
          <button
            type="submit"
            disabled={savingStore}
            className="h-11 rounded-xl bg-emerald-600 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {savingStore ? "..." : t("dash.save")}
          </button>
        </form>
      )}
    </main>
  );
}

export default function AccountPage() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
          <Header />
          <AccountContent />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
