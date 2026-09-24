"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";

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

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!email.trim()) return setError(t("auth.emailRequired"));
    if (!password) return setError(t("auth.passwordRequired"));
    setBusy(true);
    try {
      const supabase = getSupabaseClient();
      if (!supabase) throw new Error("Supabase not configured");
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) return setError(t(mapLoginError(signInError.message)));
      router.push("/");
    } catch {
      setError(t("auth.networkError"));
    } finally {
      setBusy(false);
    }
  };

  const inputCls =
    "h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white";

  return (
    <main className="mx-auto w-full max-w-md flex-1 px-4 py-14 sm:px-6">
      <h1 className="text-center text-2xl font-black text-slate-900">{t("auth.loginTitle")}</h1>
      <form onSubmit={submit} className="mt-8 flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm" noValidate>
        <div>
          <label htmlFor="login-email" className="mb-1.5 block text-sm font-semibold text-slate-700">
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
          <label htmlFor="login-password" className="mb-1.5 block text-sm font-semibold text-slate-700">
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
          <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy}
          className="h-12 rounded-xl bg-emerald-600 text-sm font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
        >
          {busy ? "..." : t("auth.loginButton")}
        </button>
        <p className="text-center text-sm text-slate-500">
          {t("auth.noAccount")}{" "}
          <Link href="/signup" className="font-bold text-emerald-700 hover:underline">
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
        <div className="flex min-h-screen flex-col bg-white">
          <Header />
          <LoginForm />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
