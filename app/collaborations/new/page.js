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
import { COLLAB_TYPES } from "@/lib/collabValidation";
import { categoryName } from "@/components/CategoriesSection";

function NewContent() {
  const { lang, t } = useLanguage();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [phase, setPhase] = useState("loading");
  const [sellers, setSellers] = useState([]);
  const [cats, setCats] = useState([]);
  const [form, setForm] = useState({
    title: "",
    description: "",
    collaboration_type: "partnership",
    product_type: "",
    category_id: "",
    seller_id: "",
    budget_min: "",
    budget_max: "",
    location: "",
    remote: true,
    expires_at: "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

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
        const [{ data: own }, { data: c }] = await Promise.all([
          supabase.from("sellers").select("id,store_name").eq("user_id", user.id),
          supabase.from("categories").select("id,name_ar,name_fr,name_en,slug").order("created_at"),
        ]);
        if (!cancelled) {
          setSellers(own || []);
          setCats(c || []);
          setPhase("ready");
        }
      } catch {
        if (!cancelled) setPhase("ready");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user, router]);

  const set = (key) => (e) => {
    const v = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [key]: v }));
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!form.title.trim() || !form.description.trim()) {
      return setError(t("cmp.failed"));
    }
    setBusy(true);
    try {
      const { status, payload } = await apiFetch("/api/collaborations/create", {
        method: "POST",
        body: {
          title: form.title.trim(),
          description: form.description.trim(),
          collaboration_type: form.collaboration_type,
          product_type: form.product_type || null,
          category_id: form.category_id || null,
          seller_id: form.seller_id || null,
          budget_min: form.budget_min === "" ? null : Number(form.budget_min),
          budget_max: form.budget_max === "" ? null : Number(form.budget_max),
          location: form.location.trim() || null,
          remote_allowed: form.remote,
          expires_at: form.expires_at || null,
        },
      });
      if (status !== 200 || !payload?.ok) return setError(t("cmp.failed"));
      router.push(`/collaborations/${payload.id}`);
    } catch {
      setError(t("cmp.failed"));
    } finally {
      setBusy(false);
    }
  };

  if (phase === "loading") {
    return (
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-14 text-center sm:px-6">
        <p className="text-sm text-slate-500 dark:text-slate-400">{t("dash.loading")}</p>
      </main>
    );
  }

  const inputCls = "h-11 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-sm text-slate-900 dark:text-slate-100 outline-none placeholder:text-slate-400 focus:border-emerald-500";

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100">{t("collab.new")}</h1>
      <form onSubmit={submit} className="mt-6 flex flex-col gap-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-sm" noValidate>
        <div>
          <label htmlFor="nc-title" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("collab.formTitle")}</label>
          <input id="nc-title" value={form.title} onChange={set("title")} maxLength={160} className={inputCls} />
        </div>
        <div>
          <label htmlFor="nc-desc" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("collab.formDesc")}</label>
          <textarea id="nc-desc" value={form.description} onChange={set("description")} rows={5} maxLength={5000} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-sm outline-none focus:border-emerald-500" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="nc-type" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("collab.formType")}</label>
            <select id="nc-type" value={form.collaboration_type} onChange={set("collaboration_type")} className={inputCls}>
              {COLLAB_TYPES.map((ct) => (
                <option key={ct} value={ct}>{t(`collab.type.${ct}`)}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="nc-ptype" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("collab.formPType")}</label>
            <select id="nc-ptype" value={form.product_type} onChange={set("product_type")} className={inputCls}>
              <option value="">—</option>
              <option value="digital">{t("phys.digital")}</option>
              <option value="physical">{t("phys.physical")}</option>
            </select>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="nc-cat" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("collab.formCategory")}</label>
            <select id="nc-cat" value={form.category_id} onChange={set("category_id")} className={inputCls}>
              <option value="">—</option>
              {cats.map((c) => (
                <option key={c.id} value={c.id}>{categoryName(c, lang)}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="nc-seller" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("page.storesTitle")}</label>
            <select id="nc-seller" value={form.seller_id} onChange={set("seller_id")} className={inputCls}>
              <option value="">—</option>
              {sellers.map((s) => (
                <option key={s.id} value={s.id}>{s.store_name}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="nc-bmin" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("collab.formBudgetMin")}</label>
            <input id="nc-bmin" value={form.budget_min} onChange={(e) => setForm((f) => ({ ...f, budget_min: e.target.value.replace(/[^0-9.]/g, "") }))} inputMode="decimal" dir="ltr" className={inputCls} />
          </div>
          <div>
            <label htmlFor="nc-bmax" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("collab.formBudgetMax")}</label>
            <input id="nc-bmax" value={form.budget_max} onChange={(e) => setForm((f) => ({ ...f, budget_max: e.target.value.replace(/[^0-9.]/g, "") }))} inputMode="decimal" dir="ltr" className={inputCls} />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="nc-loc" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("collab.formLocation")}</label>
            <input id="nc-loc" value={form.location} onChange={set("location")} maxLength={120} className={inputCls} />
          </div>
          <div>
            <label htmlFor="nc-exp" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("collab.formExpires")}</label>
            <input id="nc-exp" type="date" value={form.expires_at} onChange={set("expires_at")} dir="ltr" className={inputCls} />
          </div>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
          <input type="checkbox" checked={form.remote} onChange={set("remote")} className="h-4 w-4 accent-emerald-600" />
          {t("collab.formRemote")}
        </label>
        {error && (
          <p role="alert" className="rounded-xl bg-red-50 dark:bg-red-950 px-4 py-3 text-sm font-medium text-red-700 dark:text-red-400">{error}</p>
        )}
        <button type="submit" disabled={busy} className="h-12 rounded-xl bg-emerald-600 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60">
          {busy ? "..." : t("collab.create")}
        </button>
      </form>
    </main>
  );
}

export default function NewCollabPage() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
          <Header />
          <NewContent />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
