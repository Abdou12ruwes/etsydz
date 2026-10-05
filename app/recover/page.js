"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";

function RecoverForm() {
  const { t } = useLanguage();
  const { session, loading } = useAuth();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState(false);

  // The Supabase recovery link establishes a session on this route
  // (detectSessionInUrl). Only that session authorizes the change: no
  // user id, email, or token is ever taken from the URL by this code.
  useEffect(() => {
    if (!loading) {
      const timer = setTimeout(() => setChecked(true), 800);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [loading]);

  const hasSession = Boolean(session?.user);
  const showExpired = checked && !loading && !hasSession && !done;

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!password || password.length < 8) return setError(t("auth.passwordMin"));
    if (password !== confirm) return setError(t("auth.passwordMismatch"));
    setBusy(true);
    try {
      const supabase = getSupabaseClient();
      if (!supabase) throw new Error("config");
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) return setError(t("auth.recoverFailed"));
      setDone(true);
      setPassword("");
      setConfirm("");
    } catch {
      setError(t("auth.recoverFailed"));
    } finally {
      setBusy(false);
    }
  };

  const inputCls =
    "h-12 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 text-sm text-slate-900 dark:text-slate-100 outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-500 focus:bg-white";

  return (
    <main className="mx-auto w-full max-w-md flex-1 px-4 py-14 sm:px-6">
      <h1 className="text-center text-2xl font-black text-slate-900 dark:text-slate-100 sm:text-3xl">{t("auth.recoverTitle")}</h1>
      {done ? (
        <div className="mt-8 rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950 px-6 py-5 text-center">
          <p role="status" className="text-sm font-medium text-emerald-800 dark:text-emerald-300">
            {t("auth.recoverDone")}
          </p>
          <Link href="/login" className="mt-4 inline-block rounded-full bg-emerald-600 px-7 py-3 text-sm font-bold text-white hover:bg-emerald-700">
            {t("auth.loginButton")}
          </Link>
        </div>
      ) : showExpired ? (
        <div className="mt-8 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 text-center shadow-sm">
          <p role="alert" className="text-sm font-medium text-slate-600 dark:text-slate-400">
            {t("auth.recoverExpired")}
          </p>
          <Link href="/forgot" className="mt-4 inline-block rounded-full bg-emerald-600 px-7 py-3 text-sm font-bold text-white hover:bg-emerald-700">
            {t("auth.forgotButton")}
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="anim-fade-up mt-8 flex flex-col gap-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-sm" noValidate>
          <div>
            <label htmlFor="recover-password" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
              {t("auth.newPassword")}
            </label>
            <input
              id="recover-password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="recover-confirm" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
              {t("auth.confirmPassword")}
            </label>
            <input
              id="recover-confirm"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="••••••••"
              className={inputCls}
            />
          </div>
          {error && (
            <p role="alert" className="rounded-xl bg-red-50 dark:bg-red-950 px-4 py-3 text-sm font-medium text-red-700 dark:text-red-400">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={busy || loading || !hasSession}
            className="pressable h-12 rounded-xl bg-emerald-600 text-sm font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
          >
            {busy ? "..." : t("auth.recoverButton")}
          </button>
        </form>
      )}
    </main>
  );
}

export default function RecoverPage() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
          <Header />
          <RecoverForm />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
