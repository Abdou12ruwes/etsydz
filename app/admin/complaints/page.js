"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { apiFetch } from "@/lib/apiClient";
import { COMPLAINT_CATEGORIES, COMPLAINT_STATUSES, COMPLAINT_PRIORITIES } from "@/lib/complaintValidation";

function AdminComplaints() {
  const { t } = useLanguage();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [phase, setPhase] = useState("loading");
  const [items, setItems] = useState([]);
  const [stores, setStores] = useState({});
  const [products, setProducts] = useState({});
  const [filters, setFilters] = useState({ status: "", priority: "", category: "", search: "" });
  const [openId, setOpenId] = useState(null);
  const [edit, setEdit] = useState({ status: "", priority: "", notes: "" });
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (f) => {
    const qs = new URLSearchParams();
    if (f.status) qs.set("status", f.status);
    if (f.priority) qs.set("priority", f.priority);
    if (f.category) qs.set("category", f.category);
    if (f.search.trim()) qs.set("search", f.search.trim());
    const s = qs.toString();
    const { status, payload } = await apiFetch(`/api/admin/complaints${s ? `?${s}` : ""}`);
    if (status === 403) return "denied";
    if (status !== 200) throw new Error("failed");
    return payload;
  }, []);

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
        const { data: me } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
        if (cancelled) return;
        if (!me || me.role !== "admin") {
          setPhase("denied");
          return;
        }
        const payload = await load(filters);
        if (cancelled) return;
        if (payload === "denied") {
          setPhase("denied");
          return;
        }
        setItems(payload.items || []);
        setStores(payload.stores || {});
        setProducts(payload.products || {});
        setPhase("ready");
      } catch {
        if (!cancelled) setPhase("denied");
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, user, router]);

  const applyFilters = async (e) => {
    e.preventDefault();
    try {
      const payload = await load(filters);
      if (payload === "denied") {
        setPhase("denied");
        return;
      }
      setItems(payload.items || []);
      setStores(payload.stores || {});
      setProducts(payload.products || {});
    } catch {
      // Keep current list on error.
    }
  };

  const openDetail = (c) => {
    if (openId === c.id) {
      setOpenId(null);
      return;
    }
    setOpenId(c.id);
    setEdit({ status: c.status, priority: c.priority, notes: c.admin_notes || "" });
    setNotice("");
  };

  const save = async (id) => {
    setBusy(true);
    setNotice("");
    try {
      const { status } = await apiFetch(`/api/admin/complaints/${id}`, {
        method: "PATCH",
        body: { status: edit.status, priority: edit.priority, admin_notes: edit.notes },
      });
      if (status !== 200) return;
      setItems((list) => list.map((x) => (x.id === id ? { ...x, status: edit.status, priority: edit.priority, admin_notes: edit.notes || null, updated_at: new Date().toISOString() } : x)));
      setNotice(t("cmp.saved"));
    } finally {
      setBusy(false);
    }
  };

  if (phase === "loading") {
    return (
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-14 text-center sm:px-6">
        <p className="text-sm text-slate-500 dark:text-slate-400">{t("dash.loading")}</p>
      </main>
    );
  }

  if (phase === "denied") {
    return (
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-20 text-center sm:px-6">
        <p className="text-sm font-medium text-slate-600 dark:text-slate-400">{t("admin.unauthorized")}</p>
        <Link href="/" className="mt-6 inline-block rounded-full bg-emerald-600 px-7 py-3 text-sm font-bold text-white">
          {t("admin.backHome")}
        </Link>
      </main>
    );
  }

  const selCls = "h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-medium outline-none focus:border-emerald-500";

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100">{t("cmp.adminTitle")}</h1>

      <form onSubmit={applyFilters} className="mt-5 flex flex-wrap gap-2">
        <label className="sr-only" htmlFor="ac-search">{t("cmp.search")}</label>
        <input
          id="ac-search"
          value={filters.search}
          onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
          placeholder={t("cmp.search")}
          className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-xs outline-none focus:border-emerald-500"
        />
        <select aria-label={t("cmp.status")} value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))} className={selCls}>
          <option value="">{t("cmp.status")}: {t("cmp.all")}</option>
          {COMPLAINT_STATUSES.map((s) => (
            <option key={s} value={s}>{t(`cmp.status.${s}`)}</option>
          ))}
        </select>
        <select aria-label={t("cmp.priority")} value={filters.priority} onChange={(e) => setFilters((f) => ({ ...f, priority: e.target.value }))} className={selCls}>
          <option value="">{t("cmp.priority")}: {t("cmp.all")}</option>
          {COMPLAINT_PRIORITIES.map((s) => (
            <option key={s} value={s}>{t(`cmp.pri.${s}`)}</option>
          ))}
        </select>
        <select aria-label={t("cmp.category")} value={filters.category} onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))} className={selCls}>
          <option value="">{t("cmp.category")}: {t("cmp.all")}</option>
          {COMPLAINT_CATEGORIES.map((s) => (
            <option key={s} value={s}>{t(`cmp.cat.${s}`)}</option>
          ))}
        </select>
        <button type="submit" className="h-10 rounded-xl bg-slate-900 px-5 text-xs font-bold text-white dark:bg-slate-100 dark:text-slate-900">
          {t("nav.search")}
        </button>
      </form>

      {notice && (
        <p role="status" className="mt-4 rounded-xl bg-emerald-50 dark:bg-emerald-950 px-4 py-2.5 text-sm font-medium text-emerald-800 dark:text-emerald-300">{notice}</p>
      )}

      {items.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          {t("cmp.empty")}
        </p>
      ) : (
        <ul className="mt-6 space-y-3">
          {items.map((c) => (
            <li key={c.id} className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm">
              <button type="button" onClick={() => openDetail(c)} aria-expanded={openId === c.id} className="flex w-full flex-wrap items-center gap-2 text-start">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-extrabold text-slate-900 dark:text-slate-100">{c.subject}</span>
                  <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400" dir="ltr">{c.complaint_number}</span>
                </span>
                <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1 text-[11px] font-bold text-slate-600 dark:text-slate-400">
                  {t(`cmp.status.${c.status}`)} · {t(`cmp.pri.${c.priority}`)}
                </span>
              </button>
              {openId === c.id && (
                <div className="mt-3 space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3 text-xs text-slate-600 dark:text-slate-400">
                  <p><span className="font-bold">{t("cmp.complainant")}: </span>{c.name} · <span dir="ltr">{c.email}</span>{c.phone ? ` · ${c.phone}` : ""} ({t(`cmp.role.${c.user_role || "guest"}`)})</p>
                  <p className="whitespace-pre-wrap leading-6">{c.message}</p>
                  <p>
                    {t(`cmp.cat.${c.category}`)}
                    {c.product_id && products[c.product_id] ? ` · ${products[c.product_id].title}` : ""}
                    {c.seller_id && stores[c.seller_id] ? ` · ${stores[c.seller_id].store_name}` : ""}
                    {c.order_id ? <span dir="ltr"> · {c.order_id.slice(0, 8)}</span> : ""}
                  </p>
                  <div className="grid gap-2 sm:grid-cols-3">
                    <label className="flex flex-col gap-1 font-bold">{t("cmp.status")}
                      <select value={edit.status} onChange={(e) => setEdit((x) => ({ ...x, status: e.target.value }))} className={selCls}>
                        {COMPLAINT_STATUSES.map((s) => (
                          <option key={s} value={s}>{t(`cmp.status.${s}`)}</option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1 font-bold">{t("cmp.priority")}
                      <select value={edit.priority} onChange={(e) => setEdit((x) => ({ ...x, priority: e.target.value }))} className={selCls}>
                        {COMPLAINT_PRIORITIES.map((s) => (
                          <option key={s} value={s}>{t(`cmp.pri.${s}`)}</option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1 font-bold">{t("cmp.notes")}
                      <input value={edit.notes} onChange={(e) => setEdit((x) => ({ ...x, notes: e.target.value }))} maxLength={2000} className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 px-2 text-xs font-normal outline-none focus:border-emerald-500" />
                    </label>
                  </div>
                  <p className="text-[11px] text-slate-400 dark:text-slate-500">
                    {t("cmp.timeline.created")}: {new Date(c.created_at).toLocaleString()}
                    {c.resolved_at ? ` · ${t("cmp.timeline.resolved")}: ${new Date(c.resolved_at).toLocaleString()}` : ""}
                  </p>
                  <button type="button" disabled={busy} onClick={() => save(c.id)} className="h-9 rounded-xl bg-emerald-600 px-5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60">
                    {t("cmp.save")}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <Link href="/admin" className="mt-6 inline-block text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">
        ← {t("nav.admin")}
      </Link>
    </main>
  );
}

export default function AdminComplaintsPage() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
          <Header />
          <AdminComplaints />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
