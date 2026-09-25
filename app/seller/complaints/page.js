"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { apiFetch } from "@/lib/apiClient";

function SellerComplaints() {
  const { t } = useLanguage();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [phase, setPhase] = useState("loading");
  const [items, setItems] = useState([]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push("/login");
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const { status, payload } = await apiFetch("/api/seller/complaints");
        if (cancelled) return;
        if (status === 403) {
          setPhase("no-store");
          return;
        }
        if (status !== 200) {
          setPhase("error");
          return;
        }
        setItems(payload.items || []);
        setPhase("ready");
      } catch {
        if (!cancelled) setPhase("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user, router]);

  if (phase === "loading" || phase === "error") {
    return (
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-14 text-center sm:px-6">
        <p className="text-sm text-slate-500 dark:text-slate-400">{t("dash.loading")}</p>
      </main>
    );
  }

  if (phase === "no-store") {
    return (
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-14 text-center sm:px-6">
        <p className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 text-sm font-medium text-slate-700 dark:text-slate-300">
          {t("dash.noStore")}
        </p>
        <Link href="/sell" className="mt-5 inline-block rounded-full bg-emerald-600 px-7 py-3 text-sm font-bold text-white">
          {t("dash.createStore")}
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100">{t("cmp.sellerTitle")}</h1>
      {items.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          {t("cmp.empty")}
        </p>
      ) : (
        <ul className="mt-6 space-y-3">
          {items.map((c) => (
            <li key={c.id} className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm">
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-extrabold text-slate-900 dark:text-slate-100">{c.subject}</span>
                <span className="ms-auto rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1 text-[11px] font-bold text-slate-600 dark:text-slate-400">
                  {t(`cmp.status.${c.status}`)} · {t(`cmp.pri.${c.priority}`)}
                </span>
              </span>
              <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400" dir="ltr">{c.complaint_number}</span>
              <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-sm leading-6 text-slate-600 dark:text-slate-400">{c.message}</p>
              <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">
                {t(`cmp.cat.${c.category}`)} · {t("cmp.userType")}: {t(`cmp.role.${c.user_role || "guest"}`)} · {new Date(c.created_at).toLocaleDateString()}
              </p>
            </li>
          ))}
        </ul>
      )}
      <Link href="/seller" className="mt-6 inline-block text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">
        ← {t("dash.title")}
      </Link>
    </main>
  );
}

export default function SellerComplaintsPage() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
          <Header />
          <SellerComplaints />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
