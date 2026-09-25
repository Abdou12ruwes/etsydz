"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { apiFetch } from "@/lib/apiClient";

function MyContent() {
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
        const { status, payload } = await apiFetch("/api/complaints/my");
        if (cancelled) return;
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

  if (phase === "loading") {
    return (
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-14 text-center sm:px-6">
        <p className="text-sm text-slate-500 dark:text-slate-400">{t("dash.loading")}</p>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100">{t("cmp.myTitle")}</h1>
      {phase === "error" || items.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 p-8 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400">{t("cmp.empty")}</p>
          <Link href="/complaints" className="mt-4 inline-block rounded-full bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white">
            {t("cmp.title")}
          </Link>
        </div>
      ) : (
        <ul className="mt-6 space-y-3">
          {items.map((c) => (
            <li key={c.id}>
              <Link
                href={`/complaints/${c.complaint_number}`}
                className="block rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm hover:border-emerald-500"
              >
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-extrabold text-slate-900 dark:text-slate-100">{c.subject}</span>
                  <span className="ms-auto rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1 text-[11px] font-bold text-slate-600 dark:text-slate-400">
                    {t(`cmp.status.${c.status}`)}
                  </span>
                </span>
                <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400" dir="ltr">{c.complaint_number}</span>
                <span className="mt-0.5 block text-xs text-slate-400 dark:text-slate-500">
                  {t(`cmp.cat.${c.category}`)} · {new Date(c.created_at).toLocaleDateString()}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

export default function MyComplaintsPage() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
          <Header />
          <MyContent />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
