"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { apiFetch } from "@/lib/apiClient";

function DetailContent({ refNumber }) {
  const { t } = useLanguage();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [phase, setPhase] = useState("loading");
  const [item, setItem] = useState(null);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push("/login");
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const { status, payload } = await apiFetch(`/api/complaints/by-ref?ref=${encodeURIComponent(refNumber)}`);
        if (cancelled) return;
        if (status !== 200 || !payload?.item) {
          setPhase("denied");
          return;
        }
        setItem(payload.item);
        setPhase("ready");
      } catch {
        if (!cancelled) setPhase("denied");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user, router, refNumber]);

  if (phase === "loading") {
    return (
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-14 text-center sm:px-6">
        <p className="text-sm text-slate-500 dark:text-slate-400">{t("dash.loading")}</p>
      </main>
    );
  }

  if (phase === "denied" || !item) {
    return (
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-20 text-center sm:px-6">
        <p className="text-sm font-medium text-slate-600 dark:text-slate-400">{t("pd.notFound")}</p>
        <Link href="/complaints/my" className="mt-6 inline-block rounded-full bg-emerald-600 px-7 py-3 text-sm font-bold text-white">
          {t("cmp.back")}
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-10 sm:px-6">
      <p className="text-xs font-bold text-slate-400 dark:text-slate-500" dir="ltr">{item.complaint_number}</p>
      <h1 className="mt-1 text-2xl font-black text-slate-900 dark:text-slate-100">{item.subject}</h1>
      <div className="mt-2 flex flex-wrap gap-2 text-xs">
        <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1 font-bold text-slate-600 dark:text-slate-400">{t(`cmp.status.${item.status}`)}</span>
        <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1 font-bold text-slate-600 dark:text-slate-400">{t(`cmp.pri.${item.priority}`)}</span>
        <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1 font-bold text-slate-600 dark:text-slate-400">{t(`cmp.cat.${item.category}`)}</span>
      </div>
      <div className="mt-5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-sm">
        <p className="whitespace-pre-wrap text-sm leading-7 text-slate-700 dark:text-slate-300">{item.message}</p>
      </div>
      <dl className="mt-4 space-y-1 text-xs text-slate-500 dark:text-slate-400">
        <div><dt className="inline font-bold">{t("cmp.timeline.created")}: </dt><dd className="inline">{new Date(item.created_at).toLocaleString()}</dd></div>
        <div><dt className="inline font-bold">{t("cmp.timeline.updated")}: </dt><dd className="inline">{new Date(item.updated_at).toLocaleString()}</dd></div>
        {item.resolved_at && <div><dt className="inline font-bold">{t("cmp.timeline.resolved")}: </dt><dd className="inline">{new Date(item.resolved_at).toLocaleString()}</dd></div>}
      </dl>
      <Link href="/complaints/my" className="mt-6 inline-block text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">
        ← {t("cmp.back")}
      </Link>
    </main>
  );
}

export default function ComplaintDetailPage({ params }) {
  const [refNumber, setRefNumber] = useState(null);
  useEffect(() => {
    Promise.resolve(params).then((p) => setRefNumber(p.ref));
  }, [params]);
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
          <Header />
          {refNumber ? <DetailContent refNumber={refNumber} /> : null}
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
