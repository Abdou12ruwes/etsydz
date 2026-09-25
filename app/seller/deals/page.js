"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import DealCountdown from "@/components/DealCountdown";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { dealPhase, dealDiscountPct, dealRemaining, toLocalInput, fromLocalInput } from "@/lib/flashDeals";

function DealsContent() {
  const { t } = useLanguage();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [phase, setPhase] = useState("loading");
  const [sellerId, setSellerId] = useState(null);
  const [products, setProducts] = useState([]);
  const [deals, setDeals] = useState([]);
  const [filter, setFilter] = useState("all");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ product_id: "", deal_price: "", starts_at: "", ends_at: "", max_quantity: "" });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(null);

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
      setSellerId(seller.id);
      const [{ data: prods }, { data: rows }] = await Promise.all([
        supabase
          .from("products")
          .select("id,title,price")
          .eq("seller_id", seller.id)
          .eq("status", "published")
          .is("deleted_at", null)
          .eq("is_archived", false)
          .order("created_at", { ascending: false }),
        supabase.from("flash_deals").select("*").eq("seller_id", seller.id).order("created_at", { ascending: false }),
      ]);
      if (!cancelled) {
        setProducts(prods || []);
        setDeals(rows || []);
        setPhase("ready");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user, router]);

  const reload = async () => {
    const supabase = getSupabaseClient();
    const { data } = await supabase.from("flash_deals").select("*").eq("seller_id", sellerId).order("created_at", { ascending: false });
    setDeals(data || []);
  };

  const openCreate = () => {
    setEditing(null);
    setForm({ product_id: "", deal_price: "", starts_at: "", ends_at: "", max_quantity: "" });
    setError("");
    setNotice("");
    setShowForm(true);
  };

  const openEdit = (d) => {
    // Only upcoming deals are editable (started deals keep their terms).
    // eslint-disable-next-line react-hooks/purity -- event-handler timestamp check, not render output
    if (new Date(d.starts_at).getTime() <= Date.now()) return;
    setEditing(d);
    setForm({
      product_id: d.product_id,
      deal_price: String(d.deal_price),
      starts_at: toLocalInput(d.starts_at),
      ends_at: toLocalInput(d.ends_at),
      max_quantity: d.max_quantity == null ? "" : String(d.max_quantity),
    });
    setError("");
    setNotice("");
    setShowForm(true);
  };

  const validate = (product) => {
    const price = Number(form.deal_price);
    const start = fromLocalInput(form.starts_at);
    const end = fromLocalInput(form.ends_at);
    if (!form.product_id || !product) return t("land.selectProduct");
    if (form.deal_price === "" || Number.isNaN(price) || price <= 0 || price >= Number(product.price)) {
      return t("deal.priceInvalid");
    }
    if (!start || !end || end <= start) return t("deal.datesInvalid");
    if (form.max_quantity !== "") {
      const q = Number(form.max_quantity);
      if (!Number.isInteger(q) || q <= 0) return t("deal.qtyInvalid");
    }
    return null;
  };

  const save = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    const supabase = getSupabaseClient();
    const product = products.find((p) => p.id === form.product_id);
    const problem = validate(product);
    if (problem) return setError(problem);
    setBusy(true);
    try {
      const payload = {
        seller_id: sellerId,
        product_id: form.product_id,
        deal_price: Number(form.deal_price),
        starts_at: fromLocalInput(form.starts_at),
        ends_at: fromLocalInput(form.ends_at),
        max_quantity: form.max_quantity === "" ? null : Number(form.max_quantity),
        status: "active",
      };
      if (editing) {
        const { error } = await supabase.from("flash_deals").update(payload).eq("id", editing.id).eq("seller_id", sellerId);
        if (error) {
          if (error.code === "23505") return setError(t("deal.duplicate"));
          return setError(t("deal.saveFailed"));
        }
      } else {
        const { error } = await supabase.from("flash_deals").insert(payload);
        if (error) {
          if (error.code === "23505") return setError(t("deal.duplicate"));
          return setError(t("deal.saveFailed"));
        }
      }
      await reload();
      setShowForm(false);
      setEditing(null);
      setNotice(t("deal.saved"));
    } catch {
      setError(t("deal.saveFailed"));
    } finally {
      setBusy(false);
    }
  };

  const cancelDeal = async (id) => {
    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase.from("flash_deals").update({ status: "cancelled" }).eq("id", id).eq("seller_id", sellerId);
      if (error) return setError(t("deal.saveFailed"));
      setConfirmCancel(null);
      setNotice(t("deal.saved"));
      await reload();
    } catch {
      setError(t("deal.saveFailed"));
    }
  };

  if (phase === "loading") {
    return (
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-14 text-center sm:px-6">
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

  const visible = deals.filter((d) => {
    if (filter === "all") return true;
    return dealPhase(d) === filter;
  });
  const inputCls = "h-11 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-emerald-500";

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100">{t("deal.myDeals")}</h1>
        {!showForm && (
          <button type="button" onClick={openCreate} className="ms-auto h-10 rounded-full bg-emerald-600 px-5 text-sm font-bold text-white hover:bg-emerald-700">
            {t("deal.new")}
          </button>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label={t("deal.myDeals")}>
        {["all", "active", "upcoming", "expired", "cancelled"].map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            aria-pressed={filter === f}
            className={`h-9 rounded-full px-4 text-xs font-bold ${filter === f ? "bg-emerald-600 text-white" : "border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"}`}
          >
            {f === "all" ? t("disc.allCategories") : t(`deal.${f}`)}
          </button>
        ))}
      </div>

      {notice && (
        <p role="status" className="mt-4 rounded-xl bg-emerald-50 dark:bg-emerald-950 px-4 py-3 text-sm font-medium text-emerald-800 dark:text-emerald-300">{notice}</p>
      )}
      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-red-50 dark:bg-red-950 px-4 py-3 text-sm font-medium text-red-700 dark:text-red-400">{error}</p>
      )}

      {showForm && (
        <form onSubmit={save} className="mt-6 flex flex-col gap-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-sm" noValidate>
          <div>
            <label htmlFor="deal-product" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("land.product")}</label>
            <select id="deal-product" value={form.product_id} onChange={(e) => setForm((f) => ({ ...f, product_id: e.target.value }))} disabled={Boolean(editing)} className={`${inputCls} disabled:opacity-60`}>
              <option value="">{t("deal.selectProduct")}</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.title} — {Number(p.price).toLocaleString()}</option>
              ))}
            </select>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="deal-price" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("deal.price")}</label>
              <input id="deal-price" type="number" min="0" step="0.01" value={form.deal_price} onChange={(e) => setForm((f) => ({ ...f, deal_price: e.target.value }))} dir="ltr" className={inputCls} />
            </div>
            <div>
              <label htmlFor="deal-start" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("deal.start")}</label>
              <input id="deal-start" type="datetime-local" value={form.starts_at} onChange={(e) => setForm((f) => ({ ...f, starts_at: e.target.value }))} dir="ltr" className={inputCls} />
            </div>
            <div>
              <label htmlFor="deal-end" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("deal.end")}</label>
              <input id="deal-end" type="datetime-local" value={form.ends_at} onChange={(e) => setForm((f) => ({ ...f, ends_at: e.target.value }))} dir="ltr" className={inputCls} />
            </div>
          </div>
          <div>
            <label htmlFor="deal-qty" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("deal.maxQty")}</label>
            <input id="deal-qty" type="number" min="1" step="1" value={form.max_quantity} onChange={(e) => setForm((f) => ({ ...f, max_quantity: e.target.value.replace(/[^0-9]/g, "") }))} dir="ltr" className={inputCls} />
          </div>
          <div className="flex gap-3">
            <button type="submit" disabled={busy} className="h-11 flex-1 rounded-xl bg-emerald-600 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60">
              {busy ? "..." : t("deal.save")}
            </button>
            <button type="button" onClick={() => { setShowForm(false); setEditing(null); setError(""); }} className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 px-6 text-sm font-semibold text-slate-700 dark:text-slate-300">
              {t("dash.cancel")}
            </button>
          </div>
        </form>
      )}

      {visible.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          {t("deal.empty")}
        </p>
      ) : (
        <ul className="mt-6 space-y-3">
          {visible.map((d) => {
            const phaseName = dealPhase(d);
            const remaining = d.max_quantity == null ? null : Math.max(0, d.max_quantity - (d.sold_quantity || 0));
            const product = products.find((p) => p.id === d.product_id);
            return (
              <li key={d.id} className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="min-w-0 flex-1 truncate text-sm font-extrabold text-slate-900 dark:text-slate-100">
                    {product?.title || d.product_id.slice(0, 8)}
                  </p>
                  <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    {t(`deal.${phaseName}`)}
                  </span>
                </div>
                <p className="mt-1 text-sm font-extrabold text-emerald-700 dark:text-emerald-400">
                  {Number(d.deal_price).toLocaleString()} <s className="text-xs font-medium text-slate-400">{Number(d.original_price).toLocaleString()}</s>{" "}
                  <span className="text-xs font-black text-red-600 dark:text-red-400">-{dealDiscountPct(d)}%</span>
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {new Date(d.starts_at).toLocaleString()} → {new Date(d.ends_at).toLocaleString()} ·{" "}
                  {remaining === null ? t("deal.unlimited") : `${t("deal.remaining")}: ${remaining}`}
                </p>
                {phaseName === "active" && <div className="mt-2"><DealCountdown endsAt={d.ends_at} compact /></div>}
                <div className="mt-3 flex flex-wrap gap-2">
                  {phaseName === "upcoming" && (
                    <button type="button" onClick={() => openEdit(d)} className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-bold text-slate-700 dark:text-slate-300">
                      {t("deal.edit")}
                    </button>
                  )}
                  {(phaseName === "active" || phaseName === "upcoming") && (
                    confirmCancel === d.id ? (
                      <>
                        <span className="self-center text-xs font-semibold text-red-700 dark:text-red-400">{t("deal.confirmCancel")}</span>
                        <button type="button" onClick={() => cancelDeal(d.id)} className="h-8 rounded-lg bg-red-600 px-3 text-xs font-bold text-white">
                          {t("dash.confirmYes")}
                        </button>
                        <button type="button" onClick={() => setConfirmCancel(null)} className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold text-slate-600 dark:text-slate-300">
                          {t("dash.confirmNo")}
                        </button>
                      </>
                    ) : (
                      <button type="button" onClick={() => setConfirmCancel(d.id)} className="h-8 rounded-lg border border-red-300 px-3 text-xs font-bold text-red-600 dark:text-red-400">
                        {t("deal.cancelDeal")}
                      </button>
                    )
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Link href="/seller" className="mt-6 inline-block text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">
        ← {t("dash.title")}
      </Link>
    </main>
  );
}

export default function SellerDealsPage() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
          <Header />
          <DealsContent />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
