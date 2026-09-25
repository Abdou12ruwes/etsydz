"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { apiFetch } from "@/lib/apiClient";

function MineContent() {
  const { t } = useLanguage();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [phase, setPhase] = useState("loading");
  const [posts, setPosts] = useState([]);
  const [apps, setApps] = useState([]);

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
        const [{ data: mine }, { data: received }] = await Promise.all([
          supabase.from("collaboration_posts").select("id,title,status,expires_at,created_at").eq("creator_id", user.id).order("created_at", { ascending: false }),
          supabase.from("collaboration_applications").select("id,collaboration_id,status,created_at").eq("applicant_id", user.id).order("created_at", { ascending: false }),
        ]);
        let titles = {};
        const cids = [...new Set((received || []).map((a) => a.collaboration_id))];
        if (cids.length > 0) {
          const { data: cposts } = await supabase.from("collaboration_posts").select("id,title").in("id", cids);
          for (const p of cposts || []) titles[p.id] = p.title;
        }
        if (!cancelled) {
          setPosts(mine || []);
          setApps((received || []).map((a) => ({ ...a, title: titles[a.collaboration_id] })));
          setPhase("ready");
        }
      } catch {
        if (!cancelled) setPhase("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user, router]);

  const withdraw = async (appId) => {
    try {
      const { status } = await apiFetch(`/api/collaborations/applications/${appId}/withdraw`, { method: "POST", body: {} });
      if (status !== 200) return;
      setApps((list) => list.map((a) => (a.id === appId ? { ...a, status: "withdrawn" } : a)));
    } catch {
      // Best-effort; detail page shows the authoritative state.
    }
  };

  if (phase === "loading") {
    return (
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-14 text-center sm:px-6">
        <p className="text-sm text-slate-500 dark:text-slate-400">{t("dash.loading")}</p>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100">{t("collab.myPosts")}</h1>
        <Link href="/collaborations/new" className="ms-auto h-10 rounded-full bg-emerald-600 px-5 text-sm font-bold text-white hover:bg-emerald-700 inline-flex items-center">
          {t("collab.new")}
        </Link>
      </div>
      {posts.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          {t("collab.noPosts")}
        </p>
      ) : (
        <ul className="mt-6 space-y-3">
          {posts.map((p) => (
            <li key={p.id}>
              <Link href={`/collaborations/${p.id}`} className="block rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm hover:border-emerald-500">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm font-extrabold text-slate-900 dark:text-slate-100">{p.title}</span>
                  <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    {t(`collab.status.${p.status}`)}
                  </span>
                </span>
                <span className="mt-1 block text-xs text-slate-400">{new Date(p.created_at).toLocaleDateString()}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-10 text-lg font-extrabold text-slate-900 dark:text-slate-100">{t("collab.myApps")}</h2>
      {apps.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          {t("collab.noApps")}
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {apps.map((a) => (
            <li key={a.id} className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm">
              <span className="flex flex-wrap items-center gap-2">
                <Link href={`/collaborations/${a.collaboration_id}`} className="min-w-0 flex-1 truncate text-sm font-extrabold text-slate-900 dark:text-slate-100 hover:text-emerald-700">
                  {a.title || a.collaboration_id.slice(0, 8)}
                </Link>
                <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  {t(`collab.app.${a.status}`)}
                </span>
              </span>
              <span className="mt-1 block text-xs text-slate-400">{new Date(a.created_at).toLocaleDateString()}</span>
              {a.status === "pending" && (
                <button
                  type="button"
                  onClick={() => withdraw(a.id)}
                  className="mt-2 h-8 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-bold text-slate-600 dark:text-slate-300"
                >
                  {t("collab.withdraw")}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

export default function MineCollabsPage() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
          <Header />
          <MineContent />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
