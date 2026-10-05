"use client";

import { useState } from "react";
import Link from "next/link";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function ForgotForm() {
  const { t } = useLanguage();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!email.trim() || !EMAIL_RE.test(email.trim())) return setError(t("auth.emailInvalid"));
    setBusy(true);
    try {
      const supabase = getSupabaseClient();
      if (!supabase || typeof window === "undefined") throw new Error("config");
      // Fixed application route only: never a user-supplied redirect.
      const redirectTo = `${window.location.origin}/recover`;
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo,
      });
      // Generic response either way: never reveal whether the email exists.
      // Only transport/config failures surface as errors.
      if (resetError) {
        const m = (resetError.message || "").toLowerCase();
        if (m.includes("failed to fetch") || m.includes("network") || m.includes("fetch")) {
          return setError(t("auth.networkError"));
        }
      }
      setSent(true);
    } catch {
      setError(t("auth.networkError"));
    } finally {
      setBusy(false);
    }
  };

  const inputCls =
    "h-12 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 text-sm text-slate-900 dark:text-slate-100 outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-500 focus:bg-white";

  return (
    <main className="mx-auto w-full max-w-md flex-1 px-4 py-14 sm:px-6">
      <h1 className="text-center text-2xl font-black text-slate-900 dark:text-slate-100 sm:text-3xl">{t("auth.forgotTitle")}</h1>
      {sent ? (
        <p role="status" className="mt-8 rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950 px-6 py-5 text-center text-sm font-medium text-emerald-800 dark:text-emerald-300">
          {t("auth.forgotSent")}
        </p>
      ) : (
        <form onSubmit={submit} className="anim-fade-up mt-8 flex flex-col gap-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-sm" noValidate>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t("auth.forgotHint")}</p>
          <div>
            <label htmlFor="forgot-email" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
              {t("auth.email")}
            </label>
            <input
              id="forgot-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className={inputCls}
              dir="ltr"
            />
          </div>
          {error && (
            <p role="alert" className="rounded-xl bg-red-50 dark:bg-red-950 px-4 py-3 text-sm font-medium text-red-700 dark:text-red-400">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={busy}
            className="pressable h-12 rounded-xl bg-emerald-600 text-sm font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
          >
            {busy ? "..." : t("auth.forgotButton")}
          </button>
          <p className="text-center text-sm text-slate-500 dark:text-slate-400">
            <Link href="/login" className="font-bold text-emerald-700 dark:text-emerald-400 hover:underline">
              {t("auth.forgotLogin")}
            </Link>
          </p>
        </form>
      )}
    </main>
  );
}

export default function ForgotPage() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
          <Header />
          <ForgotForm />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
