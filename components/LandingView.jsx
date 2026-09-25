"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import MetaPixel, { trackPixelEvent } from "@/components/MetaPixel";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { LOCALES } from "@/lib/i18n";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function track(landingSlug, event) {
  // M-4: landing events go through server-side ingestion (validated +
  // deduped + rate-limited); direct table INSERTs are no longer permitted.
  (async () => {
    try {
      const supabase = getSupabaseClient();
      let token = null;
      try {
        const { data } = await supabase.auth.getSession();
        token = data?.session?.access_token || null;
      } catch {
        token = null;
      }
      const headers = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;
      await fetch("/api/events/record", {
        method: "POST",
        headers,
        body: JSON.stringify({ kind: "landing_event", landingSlug, event }),
      });
    } catch {
      // Analytics is best-effort.
    }
  })();
}

function LandingContent({ slug }) {
  const { lang, setLang, t } = useLanguage();
  const { user } = useAuth();
  const router = useRouter();
  const [state, setState] = useState({ status: "loading", lp: null, product: null, seller: null });
  const [isOwner, setIsOwner] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", email: "", address: "", city: "", qty: "1", note: "" });
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const supabase = getSupabaseClient();
        if (!supabase) throw new Error("config");
        const { data: lp } = await supabase.from("landing_pages").select("*").eq("slug", slug).maybeSingle();
        if (!lp) {
          await Promise.resolve();
          if (!cancelled) setState({ status: "not-found", lp: null, product: null, seller: null });
          return;
        }
        const { data: product } = await supabase
          .from("products")
          .select("id,title,price,currency,image_url,description,seller_id,status,deleted_at,is_archived")
          .eq("id", lp.product_id)
          .maybeSingle();
        const { data: seller } = await supabase
          .from("public_sellers")
          .select("id,store_name,slug,status,closed_at")
          .eq("id", lp.seller_id)
          .maybeSingle();
        const eligible =
          product &&
          seller &&
          product.status === "published" &&
          !product.deleted_at &&
          !product.is_archived &&
          seller.status === "approved" &&
          !seller.closed_at;
        let owner = false;
        if ((!lp.is_published || !eligible) && user) {
          const { data: mine } = await supabase.from("sellers").select("id").eq("user_id", user.id);
          owner = (mine || []).some((s) => s.id === lp.seller_id);
        }
        if (cancelled) return;
        if ((!lp.is_published || !eligible) && !owner) {
          setState({ status: "not-found", lp: null, product: null, seller: null });
          return;
        }
        setIsOwner(owner);
        setState({ status: "ready", lp, product, seller });
        if (lp.is_published && eligible) {
          track(slug, "view");
          track(slug, "view_content");
        }
      } catch {
        if (!cancelled) setState({ status: "not-found", lp: null, product: null, seller: null });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [slug, user]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    const { lp } = state;
    const name = form.name.trim();
    const phone = form.phone.trim();
    const qty = Number(form.qty);
    const fields = lp.order_fields || {};
    if (!name) return setError(t("ord.nameRequired"));
    if (!phone) return setError(t("ord.phoneRequired"));
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) return setError(t("ord.qtyInvalid"));
    if (fields.email !== false && form.email.trim() && !EMAIL_RE.test(form.email.trim())) {
      return setError(t("ord.emailInvalid"));
    }
    setBusy(true);
    try {
      const supabase = getSupabaseClient();
      let token = null;
      if (supabase) {
        const { data } = await supabase.auth.getSession();
        token = data?.session?.access_token || null;
      }
      const headers = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch("/api/orders/create", {
        method: "POST",
        headers,
        body: JSON.stringify({
          landingSlug: slug,
          fullName: name,
          phone,
          email: form.email.trim(),
          address: form.address.trim(),
          city: form.city.trim(),
          quantity: qty,
          note: form.note.trim(),
        }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || !out?.ok) {
        if (out?.error === "rate-limited") return setError(t("msg.rateLimited"));
        return setError(t("ord.failed"));
      }
      setDone(true);
      track(slug, "order_submitted");
      trackPixelEvent("Lead", { content_name: state.product.title, value: out.total_amount, currency: out.currency });
      setTimeout(() => {
        router.push(`/stores/${state.seller.slug}`);
      }, 1800);
    } catch {
      setError(t("ord.failed"));
    } finally {
      setBusy(false);
    }
  };

  if (state.status === "loading") {
    return (
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-14 text-center sm:px-6">
        <p className="text-sm text-slate-500 dark:text-slate-400">{t("dash.loading")}</p>
      </main>
    );
  }
  if (state.status === "not-found" || !state.lp || !state.product || !state.seller) {
    return (
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-20 text-center sm:px-6">
        <p className="text-sm font-medium text-slate-600 dark:text-slate-400">{t("pd.notFound")}</p>
        <Link href="/" className="mt-6 inline-block rounded-full bg-emerald-600 px-7 py-3 text-sm font-bold text-white">
          {t("pd.backHome")}
        </Link>
      </main>
    );
  }

  const { lp, product, seller } = state;
  const fields = lp.order_fields || {};
  const inputCls = "h-12 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 text-sm text-slate-900 dark:text-slate-100 outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-500 focus:bg-white";

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 pb-14 sm:px-6">
      <MetaPixel pixelId={lp.meta_pixel_id} contentName={product.title} value={product.price} currency={product.currency} />
      {isOwner && !lp.is_published && (
        <p role="note" className="mb-4 rounded-xl bg-amber-50 dark:bg-amber-950 px-4 py-3 text-center text-sm font-bold text-amber-800 dark:text-amber-300">
          {t("land.draft")}
        </p>
      )}

      <section className="overflow-hidden rounded-3xl bg-slate-950 text-center">
        {(lp.hero_image || product.image_url) && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={lp.hero_image || product.image_url} alt={lp.title} className="max-h-80 w-full object-cover" />
        )}
        <div className="px-6 py-8">
          <h1 className="text-2xl font-black leading-snug text-white sm:text-3xl">{lp.title}</h1>
          <p className="mt-3 text-2xl font-black text-emerald-400">
            {Number(product.price).toLocaleString()} {product.currency}
          </p>
          {lp.description && (
            <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-slate-300">{lp.description}</p>
          )}
        </div>
      </section>

      {done ? (
        <div className="mt-6 rounded-3xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-950 p-8 text-center" role="status">
          <p className="text-3xl" aria-hidden="true">✓</p>
          <p className="mt-2 text-base font-extrabold text-emerald-900">{t("ord.success")}</p>
          <p className="mt-1 text-sm text-emerald-700 dark:text-emerald-400">{t("ord.redirecting")}</p>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-6 flex flex-col gap-4 rounded-3xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-sm sm:p-6" noValidate>
          <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">{t("ord.formTitle")}</h2>
          <div>
            <label htmlFor="ord-name" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("ord.fullName")}</label>
            <input id="ord-name" value={form.name} onChange={set("name")} autoComplete="name" maxLength={120} className={inputCls} />
          </div>
          <div>
            <label htmlFor="ord-phone" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("ord.phone")}</label>
            <input id="ord-phone" value={form.phone} onChange={set("phone")} autoComplete="tel" maxLength={40} dir="ltr" className={inputCls} />
          </div>
          {fields.email !== false && (
            <div>
              <label htmlFor="ord-email" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("ord.emailOptional")}</label>
              <input id="ord-email" type="email" value={form.email} onChange={set("email")} autoComplete="email" maxLength={160} dir="ltr" className={inputCls} />
            </div>
          )}
          {fields.city !== false && (
            <div>
              <label htmlFor="ord-city" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("ord.cityOptional")}</label>
              <input id="ord-city" value={form.city} onChange={set("city")} autoComplete="address-level2" maxLength={120} className={inputCls} />
            </div>
          )}
          {fields.address !== false && (
            <div>
              <label htmlFor="ord-address" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("ord.addressOptional")}</label>
              <input id="ord-address" value={form.address} onChange={set("address")} autoComplete="street-address" maxLength={300} className={inputCls} />
            </div>
          )}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="ord-qty" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("ord.quantity")}</label>
              <input id="ord-qty" type="number" min="1" max="99" value={form.qty} onChange={(e) => setForm((f) => ({ ...f, qty: e.target.value.replace(/[^0-9]/g, "").slice(0, 2) }))} dir="ltr" className={inputCls} />
            </div>
            <div className="flex items-end">
              <p className="pb-3 text-sm font-extrabold text-slate-900 dark:text-slate-100" aria-live="polite">
                {t("ord.total")}: {(Math.round(Number(form.qty || 0) * Number(product.price) * 100) / 100).toLocaleString()} {product.currency}
              </p>
            </div>
          </div>
          {fields.note !== false && (
            <div>
              <label htmlFor="ord-note" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("ord.noteOptional")}</label>
              <textarea id="ord-note" value={form.note} onChange={set("note")} rows={2} maxLength={1000} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-3 text-sm outline-none focus:border-emerald-500 focus:bg-white" />
            </div>
          )}
          {error && (
            <p role="alert" className="rounded-xl bg-red-50 dark:bg-red-950 px-4 py-3 text-sm font-medium text-red-700 dark:text-red-400">{error}</p>
          )}
          <button
            type="submit"
            disabled={busy}
            className="h-13 rounded-2xl bg-emerald-600 px-8 py-4 text-base font-black text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
          >
            {busy ? "..." : lp.cta_text?.trim() || t("ord.orderNow")}
          </button>
        </form>
      )}

      <section className="mt-6 rounded-3xl bg-slate-50 dark:bg-slate-800 p-6 text-center">
        <p className="text-xs text-slate-500 dark:text-slate-400">{t("store.soldBy")}</p>
        <Link href={`/stores/${seller.slug}`} className="mt-1 inline-block text-base font-extrabold text-slate-900 dark:text-slate-100 hover:text-emerald-700 dark:hover:text-emerald-400">
          {seller.store_name}
        </Link>
      </section>

      <div className="mt-8 flex items-center justify-center gap-1 text-xs text-slate-400 dark:text-slate-500">
        <span className="font-extrabold text-slate-500 dark:text-slate-400">Etsydz</span>
        <span aria-hidden="true">·</span>
        {LOCALES.map((l, i) => (
          <span key={l.code} className="flex items-center gap-1">
            {i > 0 && <span aria-hidden="true">·</span>}
            <button
              type="button"
              onClick={() => setLang(l.code)}
              aria-pressed={lang === l.code}
              className={lang === l.code ? "font-bold text-slate-600 dark:text-slate-400" : "hover:text-slate-600"}
            >
              {l.label}
            </button>
          </span>
        ))}
      </div>
    </main>
  );
}

export default function LandingPage({ slug }) {
  // Standalone landing experience: no site Header/Footer here (other pages
  // keep them). Providers remain for i18n/RTL and auth-aware actions.
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
          <LandingContent slug={slug} />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
