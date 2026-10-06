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
        <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
          <table className="w-full min-w-[900px] border-collapse bg-white dark:bg-slate-900 text-start text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-start font-bold">{t("ord.fullName")}</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-start font-bold">{t("ord.phone")}</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-start font-bold">{t("ord.wilaya")}</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-start font-bold">{t("ord.commune")}</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-start font-bold">{t("land.product")}</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-center font-bold">{t("ord.quantity")}</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-end font-bold">{t("ord.total")}</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-start font-bold">{t("ord.date")}</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-start font-bold">{t("ord.status")}</th>
                <th scope="col" className="w-16 whitespace-nowrap px-4 py-3 text-center font-bold">{t("dash.delete")}</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id} className="border-t border-slate-100 dark:border-slate-800 align-top transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60">
                  <td className="max-w-[160px] px-4 py-3">
                    <p className="truncate font-extrabold text-slate-900 dark:text-slate-100">{o.buyer_name}</p>
                    {o.buyer_email && <p className="mt-0.5 truncate text-slate-400 dark:text-slate-500" dir="ltr">{o.buyer_email}</p>}
                    {o.buyer_note && <p className="mt-0.5 line-clamp-2 text-slate-500 dark:text-slate-400">{o.buyer_note}</p>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-bold text-slate-700 dark:text-slate-300" dir="ltr">{o.buyer_phone}</td>
                  <td className="max-w-[140px] truncate px-4 py-3 text-slate-600 dark:text-slate-400">{o.buyer_city || "—"}</td>
                  <td className="max-w-[140px] truncate px-4 py-3 text-slate-600 dark:text-slate-400">{o.buyer_address || "—"}</td>
                  <td className="max-w-[160px] truncate px-4 py-3 font-semibold text-slate-700 dark:text-slate-300">{products[o.product_id] || o.product_id.slice(0, 8)}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-center font-black tabular-nums text-slate-800 dark:text-slate-200">{o.quantity}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-end font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {Number(o.total_amount).toLocaleString()} {o.currency}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-400 dark:text-slate-500">
                    {new Date(o.created_at).toLocaleString()}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <span className="mb-1.5 inline-block rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1 text-[11px] font-bold text-slate-600 dark:text-slate-400">
                      {t(`ord.status.${o.status}`)}
                    </span>
                    <select
                      value={o.status}
                      onChange={(e) => setStatus(o.id, e.target.value)}
                      aria-label={t("ord.status")}
                      className="block h-9 w-full cursor-pointer rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-bold outline-none focus:border-emerald-500"
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>{t(`ord.status.${s}`)}</option>
                      ))}
                    </select>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-center">
                    {o.buyer_id ? (
                      <button
                        type="button"
                        onClick={() => messageOrder(o.id, true)}
                        aria-label={t("msg.contactSeller")}
                        title={t("msg.contactSeller")}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-sm text-emerald-700 dark:text-emerald-400 transition-colors hover:border-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-950"
                      >
                        ✉
                      </button>
                    ) : (
                      <a
                        href={`tel:${o.buyer_phone}`}
                        aria-label={o.buyer_phone}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-sm text-emerald-700 dark:text-emerald-400 transition-colors hover:border-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-950"
                      >
                        ✆
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => setDelId(o.id)}
                      aria-label={t("dash.delete")}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-sm text-red-600 dark:text-red-400 transition-colors hover:border-red-300 hover:bg-red-50 dark:hover:bg-red-950"
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
