"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import Turnstile from "@/components/Turnstile";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function SignupForm() {
  const { t } = useLanguage();
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const turnstileEnabled = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    if (!fullName.trim()) return setError(t("auth.nameRequired"));
    if (!email.trim() || !EMAIL_RE.test(email.trim())) return setError(t("auth.emailInvalid"));
    if (!password || password.length < 8) return setError(t("auth.passwordMin"));
    if (password !== confirm) return setError(t("auth.passwordMismatch"));
    if (turnstileEnabled && !turnstileToken) return setError(t("auth.turnstileRequired"));
    setBusy(true);
    try {
      if (turnstileEnabled) {
        const verifyRes = await fetch("/api/turnstile/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: turnstileToken }),
        });
        const verifyData = await verifyRes.json().catch(() => ({}));
        if (!verifyRes.ok || !verifyData.success) {
          setTurnstileToken("");
          throw new Error("turnstile");
        }
      }
      const supabase = getSupabaseClient();
      if (!supabase) throw new Error("Supabase not configured");
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { full_name: fullName.trim() } },
      });
      if (signUpError) {
        const m = (signUpError.message || "").toLowerCase();
        if (m.includes("already registered") || m.includes("already exists"))
          return setError(t("auth.emailExists"));
        if (m.includes("failed to fetch") || m.includes("network"))
          return setError(t("auth.networkError"));
        return setError(t("auth.signupFailed"));
      }
      // Email confirmation ON: no session yet -> profile is created on first
      // sign-in by AuthProvider. Confirmation OFF: session exists -> redirect.
      if (data.session) {
        router.push("/");
      } else {
        setNotice(t("auth.checkEmail"));
      }
    } catch (err) {
      if (err?.message === "turnstile") {
        setError(t("auth.turnstileFailed"));
      } else {
        setError(t("auth.networkError"));
      }
    } finally {
      setBusy(false);
    }
  };

  const inputCls =
    "h-12 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 text-sm text-slate-900 dark:text-slate-100 outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-500 focus:bg-white";

  return (
    <main className="mx-auto w-full max-w-md flex-1 px-4 py-14 sm:px-6">
      <h1 className="text-center text-2xl font-black text-slate-900 dark:text-slate-100 sm:text-3xl">{t("auth.signupTitle")}</h1>
      <form onSubmit={submit} className="anim-fade-up mt-8 flex flex-col gap-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-sm" noValidate>
        <div>
          <label htmlFor="signup-name" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
            {t("auth.fullName")}
          </label>
          <input
            id="signup-name"
            type="text"
            autoComplete="name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="signup-email" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
            {t("auth.email")}
          </label>
          <input
            id="signup-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="signup-password" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
            {t("auth.password")}
          </label>
          <input
            id="signup-password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="signup-confirm" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
            {t("auth.confirmPassword")}
          </label>
          <input
            id="signup-confirm"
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
        {notice && (
          <p role="status" className="rounded-xl bg-emerald-50 dark:bg-emerald-950 px-4 py-3 text-sm font-medium text-emerald-800 dark:text-emerald-300">
            {notice}
          </p>
        )}
        {turnstileEnabled && (
          <Turnstile
            onVerify={setTurnstileToken}
            onExpire={() => setTurnstileToken("")}
            onError={() => setTurnstileToken("")}
          />
        )}
        <button
          type="submit"
          disabled={busy}
          className="pressable h-12 rounded-xl bg-emerald-600 text-sm font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
        >
          {busy ? "..." : t("auth.signupButton")}
        </button>
        <p className="text-center text-sm text-slate-500 dark:text-slate-400">
          {t("auth.hasAccount")}{" "}
          <Link href="/login" className="font-bold text-emerald-700 dark:text-emerald-400 hover:underline">
            {t("auth.loginButton")}
          </Link>
        </p>
      </form>
    </main>
  );
}

export default function SignupPage() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
          <Header />
          <SignupForm />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
