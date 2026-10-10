"use client";

import { useState } from "react";
import Link from "next/link";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider } from "@/components/AuthProvider";

const STEPS = ["NEW", "CONTACTED", "CONFIRMED", "COMPLETED"];

function OrderCard({ o }) {
  const { t } = useLanguage();
  const cancelled = o.status === "CANCELLED";
  const stepIdx = cancelled ? -1 : STEPS.indexOf(o.status);
  const tone = cancelled
    ? "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300"
    : o.status === "COMPLETED"
      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
      : o.status === "NEW"
        ? "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
        : "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300";
  return (
    <article className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-[11px] font-black tabular-nums text-slate-600 dark:text-slate-300" dir="ltr">
          #{o.id}
        </span>
        <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
          {new Date(o.created_at).toLocaleDateString()}
        </span>
        <span className={`rounded-full px-3 py-1 text-[11px] font-black ${tone}`}>
          {t(`ord.status.${o.status}`)}
        </span>
        <span className="ms-auto text-base font-black tabular-nums text-emerald-700 dark:text-emerald-400">
          {Number(o.total).toLocaleString()} {o.currency}
        </span>
      </div>
      {(o.product || o.store) && (
        <p className="mt-2 truncate text-sm font-bold text-slate-800 dark:text-slate-200">
          {o.product || ""}
          {o.product && o.store ? " · " : ""}
          {o.store || ""}
          <span className="ms-2 font-medium tabular-nums text-slate-400" dir="ltr">× {o.quantity}</span>
        </p>
      )}
      {!cancelled && stepIdx >= 0 && (
        <ol className="mt-3 flex items-center gap-1" aria-label={t("track.status")}>
          {STEPS.map((s, i) => (
            <li key={s} className="flex flex-1 items-center gap-1 last:flex-none">
              <span
                title={t(`ord.status.${s}`)}
                className={`h-2 flex-1 rounded-full ${i <= stepIdx ? "bg-emerald-500" : "bg-slate-200 dark:bg-slate-700"}`}
              />
            </li>
          ))}
        </ol>
      )}
      {!cancelled && stepIdx >= 0 && (
        <p className="mt-1.5 text-[11px] font-bold text-slate-500 dark:text-slate-400">
          {t(`ord.status.${STEPS[stepIdx]}`)}
        </p>
      )}
    </article>
  );
}

function TrackContent() {
  const { t } = useLanguage();
  const [phone, setPhone] = useState("");
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    const value = phone.trim();
    const isEmail = value.includes("@");
    if (isEmail ? !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) : value.replace(/[^0-9]/g, "").length < 9)
      return setError(t("track.phoneInvalid"));
    setBusy(true);
    try {
      const res = await fetch("/api/orders/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: value }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || !out?.ok) {
        if (out?.error === "bad-identifier") return setError(t("track.phoneInvalid"));
        if (out?.error === "rate-limited") return setError(t("msg.rateLimited"));
        return setError(t("track.failed"));
      }
      setOrders(out.orders || []);
    } catch {
      setError(t("track.failed"));
    } finally {
      setBusy(false);
    }
  };

  const inputCls =
    "h-12 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 text-sm text-slate-900 dark:text-slate-100 outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-500 focus:bg-white";

  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100">{t("track.title")}</h1>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("track.subtitle")}</p>
      <form onSubmit={submit} className="mt-5 flex gap-2" noValidate>
        <label htmlFor="track-phone" className="sr-only">{t("track.phone")}</label>
        <input
          id="track-phone"
          type="text"
          value={phone}
          onChange={(e) => setPhone(e.target.value.slice(0, 160))}
          maxLength={160}
          dir="ltr"
          placeholder="05... / email@example.com"
          autoComplete="email"
          className={`${inputCls} min-w-0 flex-1`}
        />
        <button
          type="submit"
          disabled={busy}
          className="h-12 shrink-0 rounded-xl bg-emerald-600 px-6 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
        >
          {busy ? "..." : t("track.search")}
        </button>
      </form>
      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-red-50 dark:bg-red-950 px-4 py-3 text-sm font-medium text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
      {orders !== null && orders.length === 0 && !error && (
        <p className="mt-6 rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          {t("track.empty")}
        </p>
      )}
      {orders !== null && orders.length > 0 && (
        <div className="mt-6 space-y-4">
          {orders.map((o) => (
            <OrderCard key={o.id} o={o} />
          ))}
        </div>
      )}
      <Link href="/" className="mt-6 inline-block text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">
        ← {t("nav.home")}
      </Link>
    </main>
  );
}

export default function TrackPage() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
          <Header />
          <TrackContent />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
