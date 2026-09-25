"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";

const STATUSES = ["NEW", "CONTACTED", "CONFIRMED", "COMPLETED", "CANCELLED"];

function OrdersContent() {
  const { t } = useLanguage();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [phase, setPhase] = useState("loading");
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState({});
  const [error, setError] = useState("");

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
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6">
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
          {orders.map((o) => (
            <article key={o.id} className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm sm:p-5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">{o.buyer_name}</h2>
                <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1 text-[11px] font-bold text-slate-600 dark:text-slate-400">
                  {t(`ord.status.${o.status}`)}
                </span>
                <span className="ms-auto text-[11px] text-slate-400 dark:text-slate-500">
                  {t("ord.date")}: {new Date(o.created_at).toLocaleString()}
                </span>
              </div>
              <dl className="mt-3 grid gap-x-6 gap-y-1.5 text-xs text-slate-600 dark:text-slate-400 sm:grid-cols-2">
                <div><dt className="inline font-bold">{t("ord.phone")}: </dt><dd className="inline" dir="ltr">{o.buyer_phone}</dd></div>
                {o.buyer_email && <div><dt className="inline font-bold">Email: </dt><dd className="inline" dir="ltr">{o.buyer_email}</dd></div>}
                {o.buyer_city && <div><dt className="inline font-bold">{t("ord.cityOptional")}: </dt><dd className="inline">{o.buyer_city}</dd></div>}
                {o.buyer_address && <div><dt className="inline font-bold">{t("ord.addressOptional")}: </dt><dd className="inline">{o.buyer_address}</dd></div>}
                <div><dt className="inline font-bold">{t("land.product")}: </dt><dd className="inline">{products[o.product_id] || o.product_id.slice(0, 8)}</dd></div>
                <div>
                  <dt className="inline font-bold">{t("ord.quantity")}: </dt><dd className="inline">{o.quantity}</dd>
                  <span className="ms-3 font-extrabold text-emerald-700 dark:text-emerald-400">
                    {Number(o.unit_price).toLocaleString()} × {o.quantity} = {Number(o.total_amount).toLocaleString()} {o.currency}
                  </span>
                </div>
                {o.buyer_note && <div className="sm:col-span-2"><dt className="inline font-bold">{t("ord.noteOptional")}: </dt><dd className="inline">{o.buyer_note}</dd></div>}
              </dl>
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
                <label htmlFor={`ord-st-${o.id}`} className="text-xs font-bold text-slate-500 dark:text-slate-400">{t("ord.status")}:</label>
                <select
                  id={`ord-st-${o.id}`}
                  value={o.status}
                  onChange={(e) => setStatus(o.id, e.target.value)}
                  className="h-9 cursor-pointer rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-bold outline-none focus:border-emerald-500"
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>{t(`ord.status.${s}`)}</option>
                  ))}
                </select>
              </div>
            </article>
          ))}
        </div>
      )}
      <Link href="/seller" className="mt-6 inline-block text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">
        ← {t("dash.title")}
      </Link>
    </main>
  );
}

export default function OrdersPage() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
          <Header />
          <OrdersContent />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
