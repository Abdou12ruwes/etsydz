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

function mapLoginError(message) {
  if (!message) return "auth.invalidCredentials";
  const m = message.toLowerCase();
  if (m.includes("email not confirmed")) return "auth.confirmRequired";
  if (m.includes("invalid login credentials")) return "auth.invalidCredentials";
  if (m.includes("failed to fetch") || m.includes("network")) return "auth.networkError";
  return "auth.invalidCredentials";
}

function LoginForm() {
  const { t } = useLanguage();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // Shown only when Supabase reports "email not confirmed": lets the user
  // request another confirmation message (M-5 email-verification support).
  const [canResend, setCanResend] = useState(false);
  const [resent, setResent] = useState(false);
  const [resending, setResending] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const turnstileEnabled = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setCanResend(false);
    setResent(false);
    if (!email.trim()) return setError(t("auth.emailRequired"));
    if (!password) return setError(t("auth.passwordRequired"));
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
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) {
        const key = mapLoginError(signInError.message);
        setError(t(key));
        setCanResend(key === "auth.confirmRequired");
        return;
      }
      router.push("/");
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

  const resend = async () => {
    setResent(false);
    setResending(true);
    try {
      const supabase = getSupabaseClient();
      if (!supabase || !email.trim()) throw new Error("no client");
      const { error: resendError } = await supabase.auth.resend({
        type: "signup",
        email: email.trim(),
      });
      setResent(!resendError);
      if (resendError) setError(t("auth.resendFailed"));
    } catch {
      setError(t("auth.resendFailed"));
    } finally {
      setResending(false);
    }
  };

  const inputCls =
    "h-12 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 text-sm text-slate-900 dark:text-slate-100 outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-500 focus:bg-white";

  return (
    <main className="mx-auto w-full max-w-md flex-1 px-4 py-14 sm:px-6">
      <h1 className="text-center text-2xl font-black text-slate-900 dark:text-slate-100 sm:text-3xl">{t("auth.loginTitle")}</h1>
      <form onSubmit={submit} className="anim-fade-up mt-8 flex flex-col gap-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-sm" noValidate>
        <div>
          <label htmlFor="login-email" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
            {t("auth.email")}
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="login-password" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
            {t("auth.password")}
          </label>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className={inputCls}
          />
        </div>
        {error && (
          <p role="alert" className="rounded-xl bg-red-50 dark:bg-red-950 px-4 py-3 text-sm font-medium text-red-700 dark:text-red-400">
            {error}
          </p>
        )}
        {canResend && !resent && (
          <button
            type="button"
            onClick={resend}
            disabled={resending}
            className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 px-4 text-sm font-bold text-emerald-700 dark:text-emerald-400 transition-colors hover:border-emerald-500 disabled:opacity-60"
          >
            {resending ? "..." : t("auth.resendConfirm")}
          </button>
        )}
        {resent && (
          <p role="status" className="rounded-xl bg-emerald-50 dark:bg-emerald-950 px-4 py-3 text-sm font-medium text-emerald-800 dark:text-emerald-300">
            {t("auth.resentConfirm")}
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
          {busy ? "..." : t("auth.loginButton")}
        </button>
          <p className="text-center text-sm text-slate-500 dark:text-slate-400">
            <Link href="/forgot" className="font-bold text-emerald-700 dark:text-emerald-400 hover:underline">
              {t("auth.forgotTitle")}
            </Link>
          </p>
          <p className="text-center text-sm text-slate-500 dark:text-slate-400">
          {t("auth.noAccount")}{" "}
          <Link href="/signup" className="font-bold text-emerald-700 dark:text-emerald-400 hover:underline">
            {t("auth.createAccount")}
          </Link>
        </p>
      </form>
    </main>
  );
}

export default function LoginPage() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
          <Header />
          <LoginForm />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
