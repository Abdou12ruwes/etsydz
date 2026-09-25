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
import { categoryName } from "@/components/CategoriesSection";

function DetailContent({ postId }) {
  const { lang, t } = useLanguage();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [phase, setPhase] = useState("loading");
  const [post, setPost] = useState(null);
  const [category, setCategory] = useState(null);
  const [store, setStore] = useState(null);
  const [isOwner, setIsOwner] = useState(false);
  const [apps, setApps] = useState([]);
  const [myApp, setMyApp] = useState(null);
  const [showApply, setShowApply] = useState(false);
  const [message, setMessage] = useState("");
  const [budget, setBudget] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error("config");
    const { data: p } = await supabase.from("collaboration_posts").select("*").eq("id", postId).maybeSingle();
    if (!p) return { denied: true };
    const now = Date.now();
    const expired = p.expires_at && new Date(p.expires_at).getTime() <= now;
    const visible = p.status === "open" && !expired;
    const owner = user && p.creator_id === user.id;
    const { data: me } = user
      ? await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle()
      : { data: null };
    const admin = me?.role === "admin";
    if (!visible && !owner && !admin) return { denied: true };
    let cat = null;
    if (p.category_id) {
      const { data } = await supabase.from("categories").select("id,name_ar,name_fr,name_en,slug").eq("id", p.category_id).maybeSingle();
      cat = data || null;
    }
    let st = null;
    if (p.seller_id) {
      const { data } = await supabase.from("public_sellers").select("id,store_name,slug,status").eq("id", p.seller_id).maybeSingle();
      st = data || null;
    }
    return { post: p, category: cat, store: st, owner: Boolean(owner) };
  };

  const loadApps = async (supabase, ownerFlag) => {
    if (!user) return { mine: null, list: [] };
    if (ownerFlag) {
      const { data } = await supabase
        .from("collaboration_applications")
        .select("id,applicant_id,message,proposed_budget,status,created_at")
        .eq("collaboration_id", postId)
        .order("created_at", { ascending: false });
      const ids = [...new Set((data || []).map((a) => a.applicant_id))];
      let names = {};
      if (ids.length > 0) {
        const { data: profs } = await supabase.from("public_profile_names").select("id,full_name").in("id", ids);
        for (const x of profs || []) names[x.id] = x.full_name;
      }
      return { mine: null, list: (data || []).map((a) => ({ ...a, applicant_name: names[a.applicant_id] })), names };
    }
    const { data } = await supabase
      .from("collaboration_applications")
      .select("id,status,created_at")
      .eq("collaboration_id", postId)
      .eq("applicant_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1);
    return { mine: (data || [])[0] || null, list: [] };
  };

  const refresh = async () => {
    try {
      const supabase = getSupabaseClient();
      const [l, a] = await Promise.all([
        load(),
        (async () => {
          const s = getSupabaseClient();
          const { data: sess } = await s.auth.getSession();
          return sess?.session ? loadApps(s) : { mine: null, list: [] };
        })(),
      ]);
      if (!l || l.denied) {
        setPhase("denied");
        return;
      }
      setPost(l.post);
      setCategory(l.category);
      setStore(l.store);
      setIsOwner(l.owner);
      setMyApp(a.mine);
      setApps(a.list || []);
      setPhase("ready");
    } catch {
      setPhase("denied");
    }
  };

  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;
    (async () => {
      await refresh();
      if (cancelled) return;
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, postId]);

  const apply = async (e) => {
    e.preventDefault();
    setError("");
    if (!user) {
      router.push("/login");
      return;
    }
    if (!message.trim()) return;
    setBusy(true);
    try {
      const { status, payload } = await apiFetch("/api/collaborations/apply", {
        method: "POST",
        body: { collaborationId: postId, message: message.trim(), proposedBudget: budget.trim() || null },
      });
      if (status === 409) return setError(t("collab.alreadyApplied"));
      if (status !== 200 || !payload?.ok) return setError(t("cmp.failed"));
      setNotice(t("collab.appliedOk"));
      setShowApply(false);
      setMessage("");
      setBudget("");
      await refresh();
    } catch {
      setError(t("cmp.failed"));
    } finally {
      setBusy(false);
    }
  };

  const decide = async (appId, decision) => {
    try {
      const { status } = await apiFetch(`/api/collaborations/applications/${appId}/decide`, {
        method: "POST",
        body: { decision },
      });
      if (status !== 200) return setError(t("cmp.failed"));
      setNotice(t("cmp.saved"));
      await refresh();
    } catch {
      setError(t("cmp.failed"));
    }
  };

  const withdraw = async (appId) => {
    try {
      const { status } = await apiFetch(`/api/collaborations/applications/${appId}/withdraw`, { method: "POST", body: {} });
      if (status !== 200) return setError(t("cmp.failed"));
      setNotice(t("cmp.saved"));
      await refresh();
    } catch {
      setError(t("cmp.failed"));
    }
  };

  const editStatus = async (next) => {
    try {
      const { status } = await apiFetch(`/api/collaborations/${postId}`, { method: "PATCH", body: { status: next } });
      if (status !== 200) return setError(t("cmp.failed"));
      setNotice(t("cmp.saved"));
      await refresh();
    } catch {
      setError(t("cmp.failed"));
    }
  };

  if (phase === "loading") {
    return (
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-14 text-center sm:px-6">
        <p className="text-sm text-slate-500 dark:text-slate-400">{t("dash.loading")}</p>
      </main>
    );
  }

  if (phase === "denied" || !post) {
    return (
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-20 text-center sm:px-6">
        <p className="text-sm font-medium text-slate-600 dark:text-slate-300">{t("pd.notFound")}</p>
        <Link href="/collaborations" className="mt-6 inline-block rounded-full bg-emerald-600 px-7 py-3 text-sm font-bold text-white">
          {t("collab.title")}
        </Link>
      </main>
    );
  }

  // eslint-disable-next-line react-hooks/purity -- render-time expiry check against stored timestamp
  const expired = post.expires_at && new Date(post.expires_at).getTime() <= Date.now();
  const canApply = user && !isOwner && post.status === "open" && !expired && !myApp;

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6">
      <Link href="/collaborations" className="text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-emerald-700">
        ← {t("collab.title")}
      </Link>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-emerald-50 dark:bg-emerald-950 px-3 py-1 text-[11px] font-black uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
          {t(`collab.type.${post.collaboration_type}`)}
        </span>
        {post.product_type && (
          <span className="rounded-full bg-sky-50 dark:bg-sky-950 px-3 py-1 text-[11px] font-black uppercase tracking-wide text-sky-700 dark:text-sky-300">
            {post.product_type === "physical" ? t("phys.physical") : t("phys.digital")}
          </span>
        )}
        <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1 text-[11px] font-bold text-slate-600 dark:text-slate-300">
          {t(`collab.status.${expired ? "expired" : post.status}`)}
        </span>
      </div>

      <h1 className="mt-3 text-2xl font-black tracking-tight text-slate-900 dark:text-slate-100 sm:text-3xl">
        {post.title}
      </h1>
      <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-slate-600 dark:text-slate-400">{post.description}</p>

      <dl className="mt-5 grid gap-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 text-sm shadow-sm sm:grid-cols-2">
        {(post.budget_min != null || post.budget_max != null) && (
          <div>
            <dt className="text-xs font-bold text-slate-400">{t("collab.budgetLabel")}</dt>
            <dd className="font-extrabold text-slate-900 dark:text-slate-100" dir="ltr">
              {post.budget_min != null ? Number(post.budget_min).toLocaleString() : "…"} –{" "}
              {post.budget_max != null ? Number(post.budget_max).toLocaleString() : "…"} {post.currency || "DZD"}
            </dd>
          </div>
        )}
        {category && (
          <div>
            <dt className="text-xs font-bold text-slate-400">{t("prod.category")}</dt>
            <dd className="font-bold">{categoryName(category, lang)}</dd>
          </div>
        )}
        {post.location && (
          <div>
            <dt className="text-xs font-bold text-slate-400">{t("collab.locationLabel")}</dt>
            <dd className="font-bold">{post.location}</dd>
          </div>
        )}
        <div>
          <dt className="text-xs font-bold text-slate-400">{t("collab.formRemote")}</dt>
          <dd className="font-bold">{post.remote_allowed ? t("dash.confirmYes") : t("dash.confirmNo")}</dd>
        </div>
        <div>
          <dt className="text-xs font-bold text-slate-400">{t("collab.expires")}</dt>
          <dd className="font-bold">{post.expires_at ? new Date(post.expires_at).toLocaleDateString() : t("collab.noExpiry")}</dd>
        </div>
        {store && (
          <div>
            <dt className="text-xs font-bold text-slate-400">{t("page.storesTitle")}</dt>
            <dd>
              <Link href={`/stores/${store.slug}`} className="font-bold text-emerald-700 dark:text-emerald-400 hover:underline">
                {store.store_name}
              </Link>
            </dd>
          </div>
        )}
      </dl>

      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-red-50 dark:bg-red-950 px-4 py-3 text-sm font-medium text-red-700 dark:text-red-400">{error}</p>
      )}
      {notice && (
        <p role="status" className="mt-4 rounded-xl bg-emerald-50 dark:bg-emerald-950 px-4 py-3 text-sm font-medium text-emerald-800 dark:text-emerald-300">{notice}</p>
      )}

      {isOwner ? (
        <div className="mt-6 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">{t("collab.applications")}</h2>
            <span className="ms-auto flex flex-wrap gap-2">
              {post.status === "open" && (
                <>
                  <button type="button" onClick={() => editStatus("paused")} className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-bold text-slate-600 dark:text-slate-300">
                    {t("collab.pause")}
                  </button>
                  <button type="button" onClick={() => editStatus("closed")} className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-bold text-slate-600 dark:text-slate-300">
                    {t("collab.close")}
                  </button>
                </>
              )}
              {post.status !== "open" && post.status !== "removed" && (
                <button type="button" onClick={() => editStatus("open")} className="h-9 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white">
                  {t("collab.reopen")}
                </button>
              )}
              <Link href="/collaborations/mine" className="flex h-9 items-center rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-bold text-slate-600 dark:text-slate-300">
                {t("collab.edit")}
              </Link>
            </span>
          </div>
          {apps.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{t("collab.noApps")}</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {apps.map((a) => (
                <li key={a.id} className="rounded-xl bg-slate-50 dark:bg-slate-800 p-3 text-sm">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-extrabold text-slate-900 dark:text-slate-100">{a.applicant_name || t("rev.anonymous")}</span>
                    <span className="rounded-full bg-slate-200 dark:bg-slate-700 px-2 py-0.5 text-[10px] font-bold">{t(`collab.app.${a.status}`)}</span>
                    <span className="ms-auto text-[11px] text-slate-400">{new Date(a.created_at).toLocaleDateString()}</span>
                  </p>
                  <p className="mt-1 whitespace-pre-wrap leading-6 text-slate-600 dark:text-slate-400">{a.message}</p>
                  {a.proposed_budget != null && (
                    <p className="mt-1 text-xs font-bold text-emerald-700 dark:text-emerald-400" dir="ltr">{Number(a.proposed_budget).toLocaleString()}</p>
                  )}
                  {a.status === "pending" && (
                    <span className="mt-2 flex gap-2">
                      <button type="button" onClick={() => decide(a.id, "accepted")} className="h-8 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white">
                        {t("collab.accept")}
                      </button>
                      <button type="button" onClick={() => decide(a.id, "rejected")} className="h-8 rounded-lg border border-red-300 px-3 text-xs font-bold text-red-600 dark:text-red-400">
                        {t("collab.reject")}
                      </button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="mt-6">
          {!user ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 text-center shadow-sm">
              <p className="text-sm text-slate-500 dark:text-slate-400">{t("collab.loginRequired")}</p>
              <Link href="/login" className="mt-3 inline-block rounded-full bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white">
                {t("auth.loginButton")}
              </Link>
            </div>
          ) : myApp ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-sm">
              <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                {t("collab.applyTitle")}: {t(`collab.app.${myApp.status}`)}
              </p>
              {myApp.status === "pending" && (
                <button type="button" onClick={() => withdraw(myApp.id)} className="mt-3 h-9 rounded-lg border border-slate-200 dark:border-slate-700 px-4 text-xs font-bold text-slate-600 dark:text-slate-300">
                  {t("collab.withdraw")}
                </button>
              )}
            </div>
          ) : canApply ? (
            showApply ? (
              <form onSubmit={apply} className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-sm" noValidate>
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">{t("collab.applyTitle")}</h2>
                <label htmlFor="collab-msg" className="mb-1.5 mt-3 block text-xs font-bold text-slate-500 dark:text-slate-400">{t("collab.message")}</label>
                <textarea id="collab-msg" value={message} onChange={(e) => setMessage(e.target.value)} rows={4} maxLength={2000} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-sm outline-none focus:border-emerald-500" />
                <label htmlFor="collab-budget" className="mb-1.5 mt-3 block text-xs font-bold text-slate-500 dark:text-slate-400">{t("collab.budget")}</label>
                <input id="collab-budget" value={budget} onChange={(e) => setBudget(e.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" dir="ltr" className="h-11 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-sm outline-none focus:border-emerald-500" />
                <div className="mt-3 flex gap-2">
                  <button type="submit" className="h-11 flex-1 rounded-xl bg-emerald-600 text-sm font-bold text-white hover:bg-emerald-700">
                    {t("collab.submit")}
                  </button>
                  <button type="button" onClick={() => setShowApply(false)} className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 px-5 text-sm font-semibold text-slate-600 dark:text-slate-300">
                    {t("dash.cancel")}
                  </button>
                </div>
              </form>
            ) : (
              <button type="button" onClick={() => setShowApply(true)} className="h-12 w-full rounded-2xl bg-emerald-600 text-sm font-black text-white hover:bg-emerald-700">
                {t("collab.apply")}
              </button>
            )
          ) : null}
        </div>
      )}

      <div className="mt-6 text-center">
        <Link href="/complaints" className="text-xs font-semibold text-slate-400 hover:text-red-500">
          {t("collab.report")}
        </Link>
      </div>
    </main>
  );
}

export default function CollabDetailPage({ params }) {
  const [id, setId] = useState(null);
  useEffect(() => {
    Promise.resolve(params).then((p) => setId(p.id));
  }, [params]);
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
          <Header />
          {id ? <DetailLoader id={id} /> : null}
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}

function DetailLoader({ id }) {
  return <DetailContent postId={id} />;
}
