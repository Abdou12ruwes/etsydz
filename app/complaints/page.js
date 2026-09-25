"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { apiFetch } from "@/lib/apiClient";
import { COMPLAINT_CATEGORIES } from "@/lib/complaintValidation";

function toSlug(value) {
  const v = (value || "").trim();
  if (!v) return null;
  const last = v.split("/").filter(Boolean).pop() || "";
  const slug = last.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
  return slug || null;
}

function ComplaintForm() {
  const { t } = useLanguage();
  const { user, loading } = useAuth();
  const [form, setForm] = useState({ name: "", email: "", phone: "", category: "general", subject: "", message: "", product: "", seller: "", order: "" });
  const [error, setError] = useState("");
  const [number, setNumber] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (loading || !user) return;
    let cancelled = false;
    (async () => {
      try {
        const supabase = getSupabaseClient();
        const { data: prof } = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
        if (!cancelled && prof?.full_name) {
          setForm((f) => ({ ...f, name: f.name || prof.full_name, email: f.email || user.email || "" }));
        } else if (!cancelled && user.email) {
          setForm((f) => ({ ...f, email: f.email || user.email }));
        }
      } catch {
        // Prefill is best-effort.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loading, user]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!form.name.trim()) return setError(t("cmp.nameRequired"));
    if (!form.email.trim()) return setError(t("cmp.emailInvalid"));
    if (!form.subject.trim()) return setError(t("cmp.subjectRequired"));
    if (!form.message.trim()) return setError(t("cmp.messageRequired"));
    setBusy(true);
    try {
      const { status, payload } = await apiFetch("/api/complaints/create", {
        method: "POST",
        body: {
          name: form.name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          category: form.category,
          subject: form.subject.trim(),
          message: form.message.trim(),
          productSlug: toSlug(form.product),
          sellerSlug: toSlug(form.seller),
          orderId: form.order.trim() || null,
        },
      });
      if (status === 429) return setError(t("cmp.rateLimited"));
      if (status !== 200 || !payload?.ok) return setError(t("cmp.failed"));
      setNumber(payload.number);
    } catch {
      setError(t("cmp.failed"));
    } finally {
      setBusy(false);
    }
  };

  const inputCls = "h-12 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 text-sm text-slate-900 dark:text-slate-100 outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-500 focus:bg-white";

  if (number) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-950 p-8 text-center" role="status">
        <p className="text-3xl" aria-hidden="true">✓</p>
        <p className="mt-2 text-sm font-bold text-emerald-900">{t("cmp.success")}</p>
        <p className="mt-1 text-lg font-black text-emerald-700 dark:text-emerald-400" dir="ltr">{number}</p>
        <Link href="/" className="mt-5 inline-block rounded-full bg-emerald-600 px-7 py-3 text-sm font-bold text-white">
          {t("cmp.backHome")}
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-sm sm:p-6" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="cmp-name" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("cmp.name")}</label>
          <input id="cmp-name" value={form.name} onChange={set("name")} autoComplete="name" maxLength={120} className={inputCls} />
        </div>
        <div>
          <label htmlFor="cmp-email" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("cmp.email")}</label>
          <input id="cmp-email" type="email" value={form.email} onChange={set("email")} autoComplete="email" maxLength={160} dir="ltr" className={inputCls} />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="cmp-phone" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("cmp.phoneOptional")}</label>
          <input id="cmp-phone" value={form.phone} onChange={set("phone")} autoComplete="tel" maxLength={40} dir="ltr" className={inputCls} />
        </div>
        <div>
          <label htmlFor="cmp-cat" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("cmp.category")}</label>
          <select id="cmp-cat" value={form.category} onChange={set("category")} className={inputCls}>
            {COMPLAINT_CATEGORIES.map((c) => (
              <option key={c} value={c}>{t(`cmp.cat.${c}`)}</option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <label htmlFor="cmp-subject" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("cmp.subject")}</label>
        <input id="cmp-subject" value={form.subject} onChange={set("subject")} maxLength={160} className={inputCls} />
      </div>
      <div>
        <label htmlFor="cmp-message" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("cmp.message")}</label>
        <textarea id="cmp-message" value={form.message} onChange={set("message")} rows={5} maxLength={5000} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-3 text-sm outline-none focus:border-emerald-500 focus:bg-white" />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="cmp-product" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("cmp.product")}</label>
          <input id="cmp-product" value={form.product} onChange={set("product")} placeholder={t("cmp.productPh")} dir="ltr" className={inputCls} />
        </div>
        <div>
          <label htmlFor="cmp-seller" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("cmp.seller")}</label>
          <input id="cmp-seller" value={form.seller} onChange={set("seller")} placeholder={t("cmp.sellerPh")} dir="ltr" className={inputCls} />
        </div>
        <div>
          <label htmlFor="cmp-order" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("cmp.order")}</label>
          <input id="cmp-order" value={form.order} onChange={set("order")} dir="ltr" className={inputCls} />
        </div>
      </div>
      {error && (
        <p role="alert" className="rounded-xl bg-red-50 dark:bg-red-950 px-4 py-3 text-sm font-medium text-red-700 dark:text-red-400">{error}</p>
      )}
      <button type="submit" disabled={busy} className="h-12 rounded-xl bg-emerald-600 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60">
        {busy ? "..." : t("cmp.submit")}
      </button>
    </form>
  );
}

export default function ComplaintsPage() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
          <Header />
          <PageHead />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}

function PageHead() {
  const { t } = useLanguage();
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-10 sm:px-6">
      <h1 className="text-center text-2xl font-black text-slate-900 dark:text-slate-100 sm:text-3xl">{t("cmp.title")}</h1>
      <p className="mx-auto mt-2 max-w-xl text-center text-sm leading-7 text-slate-500 dark:text-slate-400">{t("cmp.desc")}</p>
      <div className="mt-6 flex justify-center gap-2">
        <MyLink />
      </div>
      <div className="mt-4">
        <ComplaintForm />
      </div>
    </main>
  );
}

function MyLink() {
  const { t } = useLanguage();
  const { user, loading } = useAuth();
  if (loading || !user) return null;
  return (
    <Link href="/complaints/my" className="rounded-full border border-slate-200 dark:border-slate-700 px-5 py-2 text-xs font-bold text-slate-700 dark:text-slate-300 hover:border-emerald-500">
      {t("cmp.myTitle")}
    </Link>
  );
}
