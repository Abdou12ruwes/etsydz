"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { Breadcrumbs } from "@/components/StoreDetail";
import { categoryName } from "@/components/CategoriesSection";
import FavoriteButton from "@/components/FavoriteButton";
import FollowButton from "@/components/FollowButton";
import ShareButton from "@/components/ShareButton";
import ReviewSection from "@/components/ReviewSection";
import { safeExternalUrl, safeImageUrl } from "@/lib/safeUrl";
import { tagLabel } from "@/lib/productTags";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { notifyEvent } from "@/lib/notifyClient";
import { WILAYAS, wilayaLabel } from "@/lib/wilayas";
function ContactSeller({ productSlug, sellerId, big }) {
  const { t } = useLanguage();
  const { user, loading } = useAuth();
  const router = useRouter();
  const [own, setOwn] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (loading || !user) return;
    let cancelled = false;
    (async () => {
      try {
        const supabase = getSupabaseClient();
        const { data } = await supabase.from("sellers").select("id").eq("user_id", user.id);
        if (!cancelled) setOwn((data || []).some((s) => s.id === sellerId));
      } catch {
        if (!cancelled) setOwn(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loading, user, sellerId]);

  const start = async () => {
    if (!user) {
      router.push("/login");
      return;
    }
    setBusy(true);
    try {
      const supabase = getSupabaseClient();
      const { data } = await supabase.auth.getSession();
      const token = data?.session?.access_token;
      if (!token) {
        router.push("/login");
        return;
      }
      const res = await fetch("/api/conversations/start", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ productSlug }),
      });
      const out = await res.json().catch(() => ({}));
      if (out?.id) router.push(`/messages/${out.id}`);
    } finally {
      setBusy(false);
    }
  };

  if (own === true) return null;
  if (own === null && user) return null;
  if (big) {
    return (
      <button
        type="button"
        onClick={start}
        disabled={busy}
        className="flex w-full items-center justify-center rounded-2xl bg-emerald-600 px-8 py-4 text-base font-black text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
      >
        {t("phys.contactSeller")}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={start}
      disabled={busy}
      className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 px-4 text-sm font-bold text-slate-700 dark:text-slate-300 hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-400 disabled:opacity-60"
    >
      {t("msg.contactSeller")}
    </button>
  );
}

function BuyModal({ product, user, onClose, digital }) {
  const { lang, t } = useLanguage();
  const [form, setForm] = useState({ name: "", email: "", phone: "", wilaya: "", commune: "", address: "", qty: 1 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);

  // Prefill from the account: profile name + last order contact details.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const supabase = getSupabaseClient();
        if (!supabase) return;
        const [{ data: prof }, { data: last }] = await Promise.all([
          supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
          supabase
            .from("orders")
            .select("buyer_name,buyer_phone,buyer_city,buyer_address")
            .eq("buyer_id", user.id)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
        ]);
        if (cancelled) return;
        setForm((f) => ({
          ...f,
          name: prof?.full_name || last?.buyer_name || "",
          email: user?.email || "",
          phone: last?.buyer_phone || "",
          address: last?.buyer_address || "",
        }));
      } catch {
        // Prefill is best-effort; the buyer types manually otherwise.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    const name = form.name.trim();
    const phone = form.phone.trim();
    const emailVal = form.email.trim();
    if (!name) return setError(t("ord.nameRequired"));
    if (!phone) return setError(t("ord.phoneRequired"));
    // Digital orders need only name + email + phone: no wilaya, commune,
    // address or quantity.
    if (digital) {
      if (!emailVal || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) return setError(t("ord.emailInvalid"));
    }
    const address = form.address.trim();
    if (!digital && !form.wilaya) return setError(t("ord.wilayaRequired"));
    if (!digital && !form.commune.trim()) return setError(t("ord.communeRequired"));
    if (!digital && !address) return setError(t("ord.addressRequired"));
    const qty = digital ? 1 : Number(form.qty) || 1;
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
      const res = await fetch("/api/orders/direct", {
        method: "POST",
        headers,
        body: JSON.stringify({
          productSlug: product.slug,
          fullName: name,
          phone,
          email: digital ? emailVal : undefined,
          address,
          city: wilayaLabel(form.wilaya, lang),
          quantity: qty,
          note: form.commune.trim(),
        }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || !out?.ok) {
        if (out?.error === "too-soon") return setError(t("ord.tooSoon"));
        if (out?.error === "rate-limited") return setError(t("msg.rateLimited"));
        return setError(t("ord.failed"));
      }
      setDone(out);
    } catch {
      setError(t("ord.failed"));
    } finally {
      setBusy(false);
    }
  };

  const inputCls = "h-12 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 text-sm text-slate-900 dark:text-slate-100 outline-none placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white";

  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-4 sm:items-center" onClick={onClose}>
      <div className="anim-pop-in w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 p-5 shadow-2xl sm:p-6" onClick={(e) => e.stopPropagation()}>
        {done ? (
          <div className="p-4 text-center" role="status">
            <p className="text-3xl" aria-hidden="true">✓</p>
            <p className="mt-2 text-base font-extrabold text-emerald-800 dark:text-emerald-300">{t("ord.success")}</p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {t("ord.total")}: {Number(done.total_amount).toLocaleString()} {done.currency}
            </p>
            <Link href="/track" className="mt-3 inline-block text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">
              {t("track.title")}
            </Link>
            <button type="button" onClick={onClose} className="mt-3 h-11 w-full rounded-xl bg-emerald-600 text-sm font-bold text-white hover:bg-emerald-700">
              {t("dash.confirmYes") === "dash.confirmYes" ? "OK" : t("ord.success")}
            </button>
          </div>
        ) : (
          <form onSubmit={submit} noValidate>
            <div className="mb-4 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="truncate text-base font-extrabold text-slate-900 dark:text-slate-100">{product.title}</h2>
                <p className="mt-0.5 text-sm font-black text-emerald-700 dark:text-emerald-400">
                  {Number(product.price).toLocaleString()} {product.currency}
                </p>
              </div>
              <button type="button" onClick={onClose} aria-label="✕" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500">
                ✕
              </button>
            </div>
            <div className="flex flex-col gap-3">
              <input value={form.name} onChange={set("name")} autoComplete="name" maxLength={120} placeholder={t("ord.fullName")} className={inputCls} />
              <input value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value.replace(/[^0-9+\s]/g, "").slice(0, 20) }))} type="tel" autoComplete="tel" maxLength={20} dir="ltr" placeholder={t("ord.phone")} className={inputCls} />
              {digital && (
                <input value={form.email} onChange={set("email")} type="email" autoComplete="email" maxLength={160} dir="ltr" placeholder={t("ord.field.email")} className={inputCls} />
              )}
              {!digital && (
              <>
              <div className="grid grid-cols-2 gap-3">
                <select value={form.wilaya} onChange={set("wilaya")} className={inputCls} aria-label={t("ord.wilaya")}>
                  <option value="">{t("ord.wilaya")}</option>
                  {WILAYAS.map((w) => (
                    <option key={w.code} value={w.code}>
                      {w.code} - {lang === "ar" ? w.ar : lang === "fr" ? w.fr : w.ar}
                    </option>
                  ))}
                </select>
                <input value={form.commune} onChange={set("commune")} maxLength={120} placeholder={t("ord.commune")} className={inputCls} />
              </div>
              <input value={form.address} onChange={set("address")} autoComplete="street-address" maxLength={300} placeholder={t("ord.address")} className={inputCls} />
              <div className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2">
                <span className="text-sm font-bold text-slate-600 dark:text-slate-300">{t("ord.quantity")}</span>
                <span className="flex items-center gap-3">
                  <button type="button" onClick={() => setForm((f) => ({ ...f, qty: Math.max(1, (Number(f.qty) || 1) - 1) }))} aria-label="-" className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 text-lg font-black">−</button>
                  <span className="min-w-6 text-center text-sm font-black tabular-nums" aria-live="polite">{form.qty}</span>
                  <button type="button" onClick={() => setForm((f) => ({ ...f, qty: Math.min(99, (Number(f.qty) || 1) + 1) }))} aria-label="+" className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-lg font-black text-white">+</button>
                </span>
              </div>
              </>
              )}
            </div>
            {error && (
              <p role="alert" className="mt-3 rounded-xl bg-red-50 dark:bg-red-950 px-4 py-3 text-sm font-medium text-red-700 dark:text-red-400">{error}</p>
            )}
            <button type="submit" disabled={busy} className="mt-4 h-12 w-full rounded-2xl bg-emerald-600 text-base font-black text-white transition-colors hover:bg-emerald-700 disabled:opacity-60">
              {busy ? "..." : t("ord.orderNow")}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

function ProductDetail({ slug }) {
  const { lang, t } = useLanguage();
  const { user } = useAuth();
  const router = useRouter();
  const [state, setState] = useState({ status: "loading", product: null, seller: null, category: null, variants: [] });
  const [dlBusy, setDlBusy] = useState(false);
  const [dlError, setDlError] = useState("");
  const [showBuy, setShowBuy] = useState(false);
  const viewRecorded = useRef(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const supabase = getSupabaseClient();
        if (!supabase) throw new Error("Supabase not configured");
        const { data: product } = await supabase
          .from("products")
          .select(
            "id,title,slug,description,price,currency,image_url,external_checkout_url,product_format,file_size,tags,category_id,seller_id,status,file_path,product_type,discount_price,stock_quantity,weight,images,shipping_available,shipping_fee,delivery_regions,estimated_delivery_days,pickup_available"
          )
          .eq("slug", slug)
          .is("deleted_at", null)
          .eq("is_archived", false)
          .maybeSingle();
        // Only published active products of approved open sellers are public.
        if (!product || product.status !== "published") {
          await Promise.resolve();
          if (!cancelled) setState({ status: "not-found", product: null, seller: null, category: null });
          return;
        }
        const { data: seller } = await supabase
          .from("public_sellers")
          .select("id,store_name,slug,status,closed_at")
          .eq("id", product.seller_id)
          .maybeSingle();
        if (!seller || seller.status !== "approved" || seller.closed_at) {
          await Promise.resolve();
          if (!cancelled) setState({ status: "not-found", product: null, seller: null, category: null });
          return;
        }
        let category = null;
        if (product.category_id) {
          const { data } = await supabase
            .from("categories")
            .select("id,name_ar,name_fr,name_en,slug")
            .eq("id", product.category_id)
            .maybeSingle();
          category = data || null;
        }
        let variants = [];
        if (product.product_type === "physical") {
          const { data: vars } = await supabase
            .from("product_variants")
            .select("id,name,sku,price_override,stock_quantity,image_url")
            .eq("product_id", product.id)
            .order("position");
          variants = vars || [];
        }
        if (!cancelled) {
          setState({ status: "ready", product, seller, category, variants });
        }
      } catch {
        if (!cancelled) setState({ status: "not-found", product: null, seller: null, category: null });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  // Record one view per product per browser session. Never blocks rendering;
  // failures are swallowed so analytics can never break the page.
  useEffect(() => {
    if (state.status !== "ready" || !state.product || viewRecorded.current) return;
    viewRecorded.current = true;
    try {
      const key = `etsydz-viewed-${state.product.id}`;
      if (window.sessionStorage.getItem(key)) return;
      window.sessionStorage.setItem(key, "1");
    } catch {
      return;
    }
    (async () => {
      try {
        const supabase = getSupabaseClient();
        if (!supabase) return;
        // M-4: views go through server-side ingestion (validated + deduped
        // + rate-limited); direct table INSERTs are no longer permitted.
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
          body: JSON.stringify({ kind: "product_view", productSlug: state.product.slug }),
        });
      } catch {
        // Analytics must never break the customer experience.
      }
    })();
  }, [state, user]);

  const recordBuyClick = () => {
    // Fire-and-forget: the checkout page must open even if this fails.
    // M-4: seller_id is re-derived server-side; the client only names the
    // product slug.
    (async () => {
      try {
        const supabase = getSupabaseClient();
        if (!supabase || !state.product) return;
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
          body: JSON.stringify({ kind: "buy_click", productSlug: state.product.slug }),
        });
        if (user) notifyEvent({ type: "buy_click", productId: state.product.id });
      } catch {
        // Buyer still continues to checkout.
      }
    })();
  };

  // Secure free download: authenticated buyers get a 10-minute signed URL
  // from the server (max 3 per user). The private path is never exposed.
  const downloadFile = async () => {
    if (!user) {
      router.push("/login");
      return;
    }
    setDlBusy(true);
    setDlError("");
    try {
      const supabase = getSupabaseClient();
      const { data } = await supabase.auth.getSession();
      const token = data?.session?.access_token;
      if (!token) {
        router.push("/login");
        return;
      }
      const res = await fetch("/api/downloads/request", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ slug }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload.url) {
        setDlError(t(payload.error === "limit-reached" ? "dl.limitReached" : "dl.failed"));
        return;
      }
      // Only open server-issued https URLs; never a javascript:/data: URL,
      // even if stored data were tampered with.
      if (typeof payload.url !== "string" || !/^https:\/\//i.test(payload.url.trim())) {
        setDlError(t("dl.failed"));
        return;
      }
      window.open(payload.url, "_blank", "noopener,noreferrer");
    } catch {
      setDlError(t("dl.failed"));
    } finally {
      setDlBusy(false);
    }
  };

  if (state.status === "loading") {
    return (
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-14 sm:px-6">
        <div className="grid gap-8 md:grid-cols-2">
          <div className="aspect-square animate-pulse rounded-3xl bg-slate-100 dark:bg-slate-800" />
          <div className="flex flex-col gap-3">
            <div className="h-8 w-3/4 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
            <div className="h-5 w-1/3 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
            <div className="h-24 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
          </div>
        </div>
      </main>
    );
  }

  if (state.status === "not-found" || !state.product || !state.seller) {
    return (
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-20 text-center sm:px-6">
        <p className="text-sm font-medium text-slate-600 dark:text-slate-400">{t("pd.notFound")}</p>
        <Link
          href="/"
          className="mt-6 inline-block rounded-full bg-emerald-600 px-7 py-3 text-sm font-bold text-white hover:bg-emerald-700"
        >
          {t("pd.backHome")}
        </Link>
      </main>
    );
  }

  const { product, seller, category } = state;
  const variants = state.variants || [];
  const physical = product.product_type === "physical";
  // Render-time URL safety (H-1): only https checkout links become <a href>.
  const checkoutUrl = safeExternalUrl(product.external_checkout_url);
  const isFree = Number(product.price) === 0;
  const canDownload = !physical && isFree && Boolean(product.file_path);
  const qty = product.stock_quantity ?? 0;
  const pct =
    physical && product.discount_price != null && Number(product.price) > 0
      ? Math.round((1 - Number(product.discount_price) / Number(product.price)) * 100)
      : 0;

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
      <Breadcrumbs
        trail={[
          { label: t("crumb.home"), href: "/" },
          { label: t("crumb.stores"), href: "/stores" },
          { label: seller.store_name, href: `/stores/${seller.slug}` },
          { label: product.title },
        ]}
      />

      <div className="grid gap-8 md:grid-cols-2">
        <div>
          <div className="overflow-hidden rounded-3xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={safeImageUrl(product.image_url) || product.slug}
            src={safeImageUrl(product.image_url) || "/window.svg"}
            alt={product.title}
            className="anim-fade-in aspect-square w-full object-cover"
          />
          </div>
          {physical && product.images && product.images.length > 1 && (
            <div className="mt-3 grid grid-cols-4 gap-2">
              {product.images.slice(0, 8).map((url, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={i} src={safeImageUrl(url) || "/window.svg"} alt="" loading="lazy" className="aspect-square w-full rounded-xl border border-slate-200 dark:border-slate-700 object-cover" />
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col">
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
            {t("store.soldBy")}{" "}
            <Link href={`/stores/${seller.slug}`} className="font-bold text-emerald-700 dark:text-emerald-400 hover:underline">
              {seller.store_name}
            </Link>
            <span className={`ms-2 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wide text-white ${physical ? "bg-emerald-600" : "bg-sky-600"}`}>
              {physical ? t("phys.physical") : t("phys.digital")}
            </span>
          </p>
          <h1 className="mt-2 text-xl font-black leading-snug text-slate-900 dark:text-slate-100 sm:text-2xl">
            {product.title}
          </h1>
          <p className="mt-3 text-2xl font-black text-emerald-700 dark:text-emerald-400">
            {physical && product.discount_price != null ? (
              <>
                {Number(product.discount_price).toLocaleString()} {product.currency}{" "}
                <s className="text-base font-medium text-slate-400 dark:text-slate-500">{Number(product.price).toLocaleString()}</s>{" "}
                <span className="text-sm font-bold text-red-600 dark:text-red-400">-{pct}%</span>
              </>
            ) : (
              <>{Number(product.price).toLocaleString()} {product.currency}</>
            )}
          </p>
          {physical && (
            <p className="mt-2 text-sm font-bold">
              <span className={qty <= 0 ? "text-red-600 dark:text-red-400" : qty <= 5 ? "text-amber-600" : "text-emerald-600"}>
                {t(`phys.${qty <= 0 ? "outOfStock" : qty <= 5 ? "lowStock" : "inStock"}`)}
              </span>
              <span className="ms-2 font-medium text-slate-500 dark:text-slate-400">{t("phys.stock")}: {qty}</span>
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <FavoriteButton productId={product.id} />
            <ContactSeller productSlug={product.slug} sellerId={product.seller_id} />
            {physical && <FollowButton sellerId={product.seller_id} />}
            <ShareButton title={product.title} text={`${product.title} — ${Number(product.price).toLocaleString()} ${product.currency}`} />
          </div>

          <dl className="mt-5 flex flex-wrap gap-2 text-xs">
            {product.product_format && (
              <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1.5 font-semibold text-slate-600 dark:text-slate-400">
                {t("pd.format")}: {product.product_format}
              </span>
            )}
            {product.file_size && (
              <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1.5 font-semibold text-slate-600 dark:text-slate-400">
                {t("pd.fileSize")}: {product.file_size}
              </span>
            )}
            {category && (
              <Link
                href={`/products?category=${encodeURIComponent(category.slug)}`}
                className="rounded-full bg-emerald-50 dark:bg-emerald-950 px-3 py-1.5 font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900"
              >
                {t("pd.category")}: {categoryName(category, lang)}
              </Link>
            )}
          </dl>

          {physical && variants.length > 0 && (
            <div className="mt-5">
              <h2 className="mb-2 text-sm font-extrabold text-slate-900 dark:text-slate-100">{t("phys.variants")}</h2>
              <ul className="space-y-2">
                {variants.map((v) => (
                  <li key={v.id} className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm">
                      {safeImageUrl(v.image_url) && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={safeImageUrl(v.image_url)} alt="" className="h-10 w-10 rounded-lg object-cover" />
                      )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold text-slate-800 dark:text-slate-200">{v.name}</span>
                      {v.sku && <span className="block text-[11px] text-slate-400 dark:text-slate-500" dir="ltr">{v.sku}</span>}
                    </span>
                    <span className="shrink-0 text-xs font-extrabold text-emerald-700 dark:text-emerald-400">
                      {v.price_override != null ? <>{Number(v.price_override).toLocaleString()} {product.currency}</> : null}
                    </span>
                    <span className={`shrink-0 text-[11px] font-bold ${Number(v.stock_quantity) <= 0 ? "text-red-600 dark:text-red-400" : "text-slate-500 dark:text-slate-400"}`}>
                      {t("phys.stock")}: {v.stock_quantity ?? 0}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {physical && (product.weight || product.shipping_available || product.pickup_available) && (
            <div className="mt-5 rounded-2xl bg-slate-50 dark:bg-slate-800 p-4 text-sm leading-7 text-slate-600 dark:text-slate-400">
              <p className="font-extrabold text-slate-800 dark:text-slate-200">{t("phys.shipping")}</p>
              {product.weight && <p>{t("phys.weight")}: {product.weight}</p>}
              {product.shipping_available && (
                <p>
                  {t("phys.shippingAvailable")}
                  {product.shipping_fee != null ? ` · ${Number(product.shipping_fee).toLocaleString()} ${product.currency}` : ""}
                  {product.delivery_regions?.length > 0 ? ` · ${product.delivery_regions.join("، ")}` : ""}
                  {product.estimated_delivery_days ? ` · ${product.estimated_delivery_days}` : ""}
                </p>
              )}
              {product.pickup_available && <p>{t("phys.pickup")}</p>}
            </div>
          )}

          {product.description && (
            <p className="mt-5 text-sm leading-7 text-slate-600 dark:text-slate-400">{product.description}</p>
          )}

          {product.tags && product.tags.length > 0 && (
            <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-bold">{t("pd.tags")}: </span>
              {product.tags.map((x) => tagLabel(x, t)).join("، ")}
            </p>
          )}

          <div className="mt-6">
            {physical ? (
              <div>
                <button
                  type="button"
                  onClick={() => setShowBuy(true)}
                  disabled={qty <= 0}
                  className="flex w-full items-center justify-center rounded-2xl bg-emerald-600 px-8 py-4 text-base font-black text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
                >
                  {t("ord.orderNow")}
                </button>
                <div className="mt-3">
                  <ContactSeller productSlug={product.slug} sellerId={product.seller_id} big />
                </div>
                <p className="mt-3 text-xs leading-5 text-slate-400 dark:text-slate-500">
                  {qty <= 0 ? t("phys.outOfStock") : t("phys.contactSeller")}
                </p>
              </div>
            ) : canDownload ? (
              <div>
                <button
                  type="button"
                  onClick={downloadFile}
                  disabled={dlBusy}
                  className="flex w-full items-center justify-center rounded-2xl bg-sky-600 px-8 py-4 text-base font-black text-white transition-colors hover:bg-sky-700 disabled:opacity-60"
                >
                  {dlBusy ? "..." : t("dl.download")}
                </button>
                {!user && (
                  <p className="mt-2 text-sm font-medium text-slate-500 dark:text-slate-400">{t("dl.loginRequired")}</p>
                )}
                {dlError && (
                  <p role="alert" className="mt-2 text-sm font-medium text-red-600 dark:text-red-400">{dlError}</p>
                )}
              </div>
            ) : (
              <div>
                <button
                  type="button"
                  onClick={() => setShowBuy(true)}
                  className="flex w-full items-center justify-center rounded-2xl bg-emerald-600 px-8 py-4 text-base font-black text-white transition-colors hover:bg-emerald-700"
                >
                  {t("ord.orderNow")}
                </button>
                {checkoutUrl && (
                  <a
                    href={checkoutUrl}
                    target="_blank"
                    rel="noopener noreferrer sponsored"
                    onClick={recordBuyClick}
                    className="mt-3 flex w-full items-center justify-center rounded-2xl border border-slate-200 dark:border-slate-700 px-8 py-3.5 text-sm font-black text-slate-700 dark:text-slate-300 transition-colors hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-400"
                  >
                    {t("card.buyNow")}
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <ReviewSection productId={product.id} />
      {showBuy && <BuyModal product={product} user={user} digital={!physical} onClose={() => setShowBuy(false)} />}
    </main>
  );
}

export default function ProductPage({ slug }) {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-background">
          <Header />
          <ProductDetail slug={slug} />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
