"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/components/LanguageProvider";
import { useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import ConfirmModal from "@/components/ConfirmModal";

const STATUSES = ["NEW", "CONTACTED", "CONFIRMED", "COMPLETED", "CANCELLED"];

function OrdersContent() {
  const { t } = useLanguage();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [phase, setPhase] = useState("loading");
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState({});
  const [error, setError] = useState("");
  const [delId, setDelId] = useState(null);
  const [delBusy, setDelBusy] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push("/login");
      return;
    }
    let cancelled = false;
    (async () => {
      const supabase = getSupabaseClient();
      const { data: seller } = await supabase.from("sellers").select("id").eq("user_id", user.id).maybeSingle();
      if (cancelled) return;
      if (!seller) {
        setPhase("no-store");
        return;
      }
      const [{ data: rows }, { data: prods }] = await Promise.all([
        supabase.from("orders").select("*").eq("seller_id", seller.id).order("created_at", { ascending: false }).limit(200),
        supabase.from("products").select("id,title").eq("seller_id", seller.id),
      ]);
      if (!cancelled) {
        const map = {};
        for (const p of prods || []) map[p.id] = p.title;
        setProducts(map);
        setOrders(rows || []);
        setPhase("ready");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user, router]);

  const removeOrder = async () => {
    if (!delId) return;
    setDelBusy(true);
    try {
      const supabase = getSupabaseClient();
      const { data } = await supabase.auth.getSession();
      const token = data?.session?.access_token;
      if (!token) {
        router.push("/login");
        return;
      }
      const res = await fetch(`/api/seller/orders/${delId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return setError(t("dash.saveFailed"));
      setOrders((list) => list.filter((o) => o.id !== delId));
      setDelId(null);
    } catch {
      setError(t("dash.saveFailed"));
    } finally {
      setDelBusy(false);
    }
  };
  const messageOrder = async (orderId, hasBuyer) => {
    if (!hasBuyer) return;
    setError("");
    try {
      const supabase = getSupabaseClient();
      const { data } = await supabase.auth.getSession();
      const token = data?.session?.access_token;
      if (!token) {
        router.push("/login");
        return;
      }
      const res = await fetch("/api/conversations/seller-start", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ orderId }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || !out?.id) return setError(t("msg.failed"));
      router.push(`/messages/${out.id}`);
    } catch {
      setError(t("msg.failed"));
    }
  };

  const setStatus = async (id, status) => {
    setError("");
    try {
      const supabase = getSupabaseClient();
      const { data: seller } = await supabase.from("sellers").select("id").eq("user_id", user.id).maybeSingle();
      if (!seller) return;
      // RLS + trigger enforce: own orders only, ownership/pricing immutable.
      const { error } = await supabase.from("orders").update({ status }).eq("id", id).eq("seller_id", seller.id);
      if (error) return setError(t("dash.saveFailed"));
      setOrders((list) => list.map((o) => (o.id === id ? { ...o, status } : o)));
    } catch {
      setError(t("dash.saveFailed"));
    }
  };

  if (phase === "loading") {
    return (
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-14 text-center sm:px-6">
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
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100">{t("ord.title")}</h1>
      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-red-50 dark:bg-red-950 px-4 py-3 text-sm font-medium text-red-700 dark:text-red-400">{error}</p>
      )}
      {orders.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          {t("ord.empty")}
        </p>
      ) : (
        <div className="mt-6 space-y-4">
          {orders.map((o) => {
            const unit = Number(o.unit_price);
            const qtyN = Number(o.quantity) || 1;
            const ship = Number.isFinite(unit) ? Math.round((Number(o.total_amount) - unit * qtyN) * 100) / 100 : 0;
            const tone =
              o.status === "COMPLETED"
                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                : o.status === "CANCELLED"
                  ? "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300"
                  : o.status === "NEW"
                    ? "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                    : "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300";
            return (
              <article key={o.id} className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm sm:p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-[11px] font-black tabular-nums text-slate-600 dark:text-slate-300" dir="ltr">
                    #{o.id.slice(0, 8)}
                  </span>
                  <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                    {new Date(o.created_at).toLocaleString()}
                  </span>
                  <span className={`rounded-full px-3 py-1 text-[11px] font-black ${tone}`}>
                    {t(`ord.status.${o.status}`)}
                  </span>
                  <span className="ms-auto text-base font-black tabular-nums text-emerald-700 dark:text-emerald-400">
                    {Number(o.total_amount).toLocaleString()} {o.currency}
                  </span>
                </div>

                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3">
                    <p className="truncate text-sm font-extrabold text-slate-900 dark:text-slate-100">{o.buyer_name}</p>
                    <a href={`tel:${o.buyer_phone}`} className="mt-1 block text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline" dir="ltr">
                      {o.buyer_phone}
                    </a>
                    {o.buyer_email && <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400" dir="ltr">{o.buyer_email}</p>}
                    {(o.buyer_city || o.buyer_address) && (
                      <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400">
                        {[o.buyer_city, o.buyer_address].filter(Boolean).join(" · ")}
                      </p>
                    )}
                    {o.buyer_note && (
                      <p className="mt-1.5 rounded-lg bg-amber-50 dark:bg-amber-950 px-2.5 py-1.5 text-xs font-medium leading-5 text-amber-800 dark:text-amber-300">
                        {o.buyer_note}
                      </p>
                    )}
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3">
                    <p className="truncate text-sm font-bold text-slate-800 dark:text-slate-200">{products[o.product_id] || o.product_id.slice(0, 8)}</p>
                    <p className="mt-1 text-xs tabular-nums text-slate-500 dark:text-slate-400" dir="ltr">
                      {Number.isFinite(unit) ? unit.toLocaleString() : "—"} × {qtyN}
                      {ship > 0 && ` + ${ship.toLocaleString()}`} {o.currency}
                    </p>
                    <p className="mt-1 text-sm font-black tabular-nums text-slate-900 dark:text-slate-100">
                      {t("ord.total")}: {Number(o.total_amount).toLocaleString()} {o.currency}
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
                  <select
                    value={o.status}
                    onChange={(e) => setStatus(o.id, e.target.value)}
                    aria-label={t("ord.status")}
                    className="h-10 min-w-[140px] flex-1 cursor-pointer rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-bold outline-none focus:border-emerald-500 sm:flex-none"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>{t(`ord.status.${s}`)}</option>
                    ))}
                  </select>
                  <span className="ms-auto flex gap-2">
                    {o.buyer_id ? (
                      <button
                        type="button"
                        onClick={() => messageOrder(o.id, true)}
                        aria-label={t("msg.contactSeller")}
                        title={t("msg.contactSeller")}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-base text-emerald-700 dark:text-emerald-400 transition-colors hover:border-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-950"
                      >
                        ✉
                      </button>
                    ) : (
                      <a
                        href={`tel:${o.buyer_phone}`}
                        aria-label={o.buyer_phone}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-base text-emerald-700 dark:text-emerald-400 transition-colors hover:border-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-950"
                      >
                        ✆
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => setDelId(o.id)}
                      aria-label={t("dash.delete")}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-base text-red-600 dark:text-red-400 transition-colors hover:border-red-300 hover:bg-red-50 dark:hover:bg-red-950"
                    >
                      ✕
                    </button>
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}
      <Link href="/seller" className="mt-6 inline-block text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">
        ← {t("dash.title")}
      </Link>
      {delId && (
        <ConfirmModal
          title={t("dash.delete")}
          lines={[orders.find((o) => o.id === delId)?.buyer_name || delId.slice(0, 8)]}
          onConfirm={removeOrder}
          onCancel={() => !delBusy && setDelId(null)}
          busy={delBusy}
        />
      )}
    </main>
  );
}

export default function OrdersPage() {
  return <OrdersContent />;
}
