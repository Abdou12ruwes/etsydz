"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/components/LanguageProvider";
import { useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import ConfirmModal from "@/components/ConfirmModal";

const PAGE_SIZE = 20;

function NotificationsContent() {
  const { t } = useLanguage();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [phase, setPhase] = useState("loading");
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [showClear, setShowClear] = useState(false);
  const [clearBusy, setClearBusy] = useState(false);

  const load = async (supabase, uid, p) => {
    const { data, count } = await supabase
      .from("notifications")
      .select("id,type,title,message,product_id,seller_id,is_read,created_at", { count: "exact" })
      .eq("recipient_user_id", uid)
      .order("created_at", { ascending: false })
      .range((p - 1) * PAGE_SIZE, p * PAGE_SIZE - 1);
    return { rows: data || [], total: count || 0 };
  };

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push("/login");
      return;
    }
    let cancelled = false;
    (async () => {
      const supabase = getSupabaseClient();
      if (!supabase) {
        await Promise.resolve();
        if (!cancelled) setPhase("error");
        return;
      }
      const { data: seller } = await supabase.from("sellers").select("id").eq("user_id", user.id).maybeSingle();
      if (cancelled) return;
      if (!seller) {
        setPhase("no-store");
        return;
      }
      const { rows, total: n } = await load(supabase, user.id, 1);
      if (!cancelled) {
        setItems(rows);
        setTotal(n);
        setPhase("ready");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user, router]);

  const refresh = async (p = page) => {
    const supabase = getSupabaseClient();
    const { rows, total: n } = await load(supabase, user.id, p);
    setItems(rows);
    setTotal(n);
  };

  const markRead = async (id) => {
    const supabase = getSupabaseClient();
    await supabase.from("notifications").update({ is_read: true }).eq("id", id).eq("recipient_user_id", user.id);
    setItems((list) => list.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
  };

  const markAll = async () => {
    const supabase = getSupabaseClient();
    await supabase.from("notifications").update({ is_read: true }).eq("recipient_user_id", user.id).eq("is_read", false);
    setItems((list) => list.map((n) => ({ ...n, is_read: true })));
  };

  const remove = async (id) => {
    const supabase = getSupabaseClient();
    // RLS: recipient deletes own rows only; scope the filter explicitly.
    const { error: err } = await supabase
      .from("notifications")
      .delete()
      .eq("id", id)
      .eq("recipient_user_id", user.id);
    if (err) return setError(t("dash.saveFailed"));
    setError("");
    setItems((list) => list.filter((n) => n.id !== id));
    setTotal((n) => Math.max(0, n - 1));
  };

  const clearAll = async () => {
    setClearBusy(true);
    try {
      const supabase = getSupabaseClient();
      const { error: err } = await supabase.from("notifications").delete().eq("recipient_user_id", user.id);
      if (err) {
        setError(t("dash.saveFailed"));
        setShowClear(false);
        return;
      }
      setError("");
      setItems([]);
      setTotal(0);
      setShowClear(false);
    } finally {
      setClearBusy(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  if (phase === "loading" || phase === "error") {
    return (
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-14 text-center sm:px-6">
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
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100">{t("nt.title")}</h1>
        <div className="ms-auto flex items-center gap-2">
          {items.some((n) => !n.is_read) && (
            <button
              type="button"
              onClick={markAll}
              className="h-9 rounded-full border border-slate-200 dark:border-slate-700 px-4 text-xs font-bold text-slate-700 dark:text-slate-300 hover:border-emerald-500"
            >
              {t("nt.markAllRead")}
            </button>
          )}
          {items.length > 0 && (
            <button
              type="button"
              onClick={() => setShowClear(true)}
              className="h-9 rounded-full border border-slate-200 dark:border-slate-700 px-4 text-xs font-bold text-red-600 dark:text-red-400 hover:border-red-300"
            >
              {t("nt.clearAll")}
            </button>
          )}
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-red-50 dark:bg-red-950 px-4 py-3 text-sm font-medium text-red-700 dark:text-red-400">{error}</p>
      )}
      {items.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          {t("nt.empty")}
        </p>
      ) : (
        <ul className="mt-6 space-y-3">
          {items.map((n) => (
            <li
              key={n.id}
              className={`rounded-2xl border p-4 shadow-sm ${n.is_read ? "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" : "border-emerald-300 bg-emerald-50/50"}`}
            >
              <div className="flex items-center gap-2">
                {n.type === "order_update" ? (
                  <Link href="/seller/orders" className="text-sm font-extrabold text-emerald-700 dark:text-emerald-400 hover:underline">
                    {t("nt.orderTitle")}
                  </Link>
                ) : (
                  <p className="text-sm font-extrabold text-slate-900 dark:text-slate-100">{n.title}</p>
                )}
                {!n.is_read && (
                  <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] font-bold text-white">
                    {t("nt.unread")}
                  </span>
                )}
                <span className="ms-auto shrink-0 text-[11px] text-slate-400 dark:text-slate-500">
                  {new Date(n.created_at).toLocaleDateString()}
                </span>
              </div>
              {n.message && <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">{n.message}</p>}
              <div className="mt-2 flex gap-2">
                {!n.is_read && (
                  <button
                    type="button"
                    onClick={() => markRead(n.id)}
                    className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-600 dark:text-slate-400 hover:border-emerald-500"
                  >
                    {t("nt.markRead")}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => remove(n.id)}
                  className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-red-600 dark:text-red-400 hover:border-red-300"
                >
                  {t("nt.delete")}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {totalPages > 1 && (
        <div className="mt-6 flex items-center justify-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => {
              const p = page - 1;
              setPage(p);
              refresh(p);
            }}
            className="h-9 rounded-full border border-slate-200 dark:border-slate-700 px-4 text-xs font-bold disabled:opacity-40"
          >
            ‹
          </button>
          <span className="text-xs font-bold text-slate-600 dark:text-slate-400">
            {page} / {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => {
              const p = page + 1;
              setPage(p);
              refresh(p);
            }}
            className="h-9 rounded-full border border-slate-200 dark:border-slate-700 px-4 text-xs font-bold disabled:opacity-40"
          >
            ›
          </button>
        </div>
      )}
      <Link href="/seller" className="mt-6 inline-block text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">
        ← {t("dash.title")}
      </Link>
      {showClear && (
        <ConfirmModal
          title={t("nt.clearAll")}
          lines={[t("nt.clearAllHint")]}
          onConfirm={clearAll}
          onCancel={() => !clearBusy && setShowClear(false)}
          busy={clearBusy}
        />
      )}
    </main>
  );
}

export default function NotificationsPage() {
  return <NotificationsContent />;
}
