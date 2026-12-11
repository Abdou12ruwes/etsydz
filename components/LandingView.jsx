"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { safeImageUrl } from "@/lib/safeUrl";
import { WILAYAS, wilayaLabel } from "@/lib/wilayas";
import { communesFor } from "@/lib/communes";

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

function TruckIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M1 8h13v9H1z" />
      <path d="M14 11h4l3 3v3h-7z" />
      <circle cx="6" cy="19" r="1.8" />
      <circle cx="17.5" cy="19" r="1.8" />
    </svg>
  );
}

function LandingContent({ slug }) {
  const { lang, t } = useLanguage();
  const { user } = useAuth();
  const router = useRouter();
  const [state, setState] = useState({ status: "loading", lp: null, product: null, seller: null, eligible: false });
  const [isOwner, setIsOwner] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", wilaya: "", commune: "", communeCustom: "", delivery: "home", qty: 1 });
  const [activeImg, setActiveImg] = useState(0);
  const [zoom, setZoom] = useState(false);
  const touchX = useRef(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [contactBusy, setContactBusy] = useState(false);

  const contactSeller = async () => {
    if (!user) {
      router.push("/login");
      return;
    }
    setContactBusy(true);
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
        body: JSON.stringify({ productSlug: product.slug }),
      });
      const out = await res.json().catch(() => ({}));
      if (out?.id) router.push(`/messages/${out.id}`);
    } finally {
      setContactBusy(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const supabase = getSupabaseClient();
        if (!supabase) throw new Error("config");
        const { data: lp } = await supabase.from("landing_pages").select("*").eq("slug", slug).maybeSingle();
        if (!lp) {
          await Promise.resolve();
          if (!cancelled) setState({ status: "not-found", lp: null, product: null, seller: null, eligible: false });
          return;
        }
        const { data: product } = await supabase
          .from("products")
          .select("id,title,slug,price,currency,image_url,images,description,seller_id,status,deleted_at,is_archived,discount_price")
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
          // F-3: the product must actually belong to the landing's store —
          // otherwise a landing could impersonate another seller's product.
          product.seller_id === lp.seller_id &&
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
          setState({ status: "not-found", lp: null, product: null, seller: null, eligible: false });
          return;
        }
        setIsOwner(owner);
        setState({ status: "ready", lp, product, seller, eligible });
        if (lp.is_published && eligible) {
          track(slug, "view");
          track(slug, "view_content");
        }
      } catch {
        if (!cancelled) setState({ status: "not-found", lp: null, product: null, seller: null, eligible: false });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [slug, user]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const setQty = (d) =>
    setForm((f) => {
      const q = Math.min(99, Math.max(1, (Number(f.qty) || 1) + d));
      return { ...f, qty: q };
    });

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    const name = form.name.trim();
    const phone = form.phone.trim();
    const address = form.commune === "__other" ? form.communeCustom.trim() : form.commune;
    if (!name) return setError(t("ord.nameRequired"));
    if (!phone) return setError(t("ord.phoneRequired"));
    if (!form.wilaya) return setError(t("ord.wilayaRequired"));
    if (!address) return setError(t("ord.communeRequired"));
    // Owner preview of an ineligible page (draft/unpublished/deleted
    // product, unpublished landing, closed store): the server always
    // rejects these orders, so block early with a clear message instead
    // of a generic failure.
    if (!state.eligible) return setError(t("ord.notEligible"));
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
          email: "",
          address,
          city: wilayaLabel(form.wilaya, lang),
          quantity: Number(form.qty) || 1,
          delivery: form.delivery,
          note: form.delivery === "office" ? "الاستلام من المكتب" : "التوصيل إلى المنزل",
        }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || !out?.ok) {
        if (out?.error === "too-soon") return setError(t("ord.tooSoon"));
        if (out?.error === "rate-limited") return setError(t("msg.rateLimited"));
        if (out?.error === "not-eligible") return setError(t("ord.notEligible"));
        return setError(t("ord.failed"));
      }
      setDone(true);
      track(slug, "order_submitted");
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
      <main className="mx-auto w-full max-w-xl flex-1 px-4 py-14 text-center sm:px-6">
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

  const { lp, product } = state;
  const inputCls = "h-13 w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-3.5 text-base text-slate-900 dark:text-slate-100 outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-500 focus:bg-white";
  const btnCls = "rounded-2xl bg-emerald-600 px-8 py-4 text-lg font-black text-white transition-colors hover:bg-emerald-700 disabled:opacity-60";

  // Gallery: hero + product images, sanitized and deduplicated.
  // Top gallery (max 3): the seller's landing gallery when set, otherwise
  // hero + product images as fallback.
  const sellerTop = (Array.isArray(lp.gallery) ? lp.gallery : [])
    .map((u) => safeImageUrl(u))
    .filter(Boolean)
    .filter((u, i, arr) => arr.indexOf(u) === i);
  const fallbackTop = [lp.hero_image, product.image_url, ...(Array.isArray(product.images) ? product.images : [])]
    .map((u) => safeImageUrl(u))
    .filter(Boolean)
    .filter((u, i, arr) => arr.indexOf(u) === i);
  const gallery = (sellerTop.length > 0 ? sellerTop : fallbackTop).slice(0, 3);
  const active = gallery.length > 0 ? gallery[Math.min(activeImg, gallery.length - 1)] : "/window.svg";
  const activeIdx = gallery.length > 0 ? Math.min(activeImg, gallery.length - 1) : 0;
  const goImg = (d) => setActiveImg((a) => (gallery.length <= 1 ? 0 : (a + d + gallery.length) % gallery.length));
  // Bottom single image: the hero image, shown only when the seller set a
  // custom top gallery (otherwise it would duplicate the fallback above).
  const tallImages = sellerTop.length > 0 ? [safeImageUrl(lp.hero_image)].filter(Boolean) : [];

  const salePrice = product.discount_price != null ? Number(product.discount_price) : Number(product.price);
  const hasDiscount = product.discount_price != null && Number(product.discount_price) < Number(product.price);
  // Manual per-method shipping set by the seller in the landing editor
  // (sections JSON). Added to the total of the selected method only.
  const shipHome = Math.max(0, Number(lp.sections?.shipping_home) || 0);
  const shipOffice = Math.max(0, Number(lp.sections?.shipping_office) || 0);
  const shipping = form.delivery === "office" ? shipOffice : shipHome;
  const total = Math.round((salePrice * (Number(form.qty) || 1) + shipping) * 100) / 100;

  const communeList = communesFor(form.wilaya);
  const showCustomCommune = form.commune === "__other";

  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-4 pb-14 sm:px-6">
      {isOwner && !lp.is_published && (
        <p role="note" className="mb-4 rounded-xl bg-amber-50 dark:bg-amber-950 px-4 py-3 text-center text-sm font-bold text-amber-800 dark:text-amber-300">
          {t("land.draft")}
        </p>
      )}
      {isOwner && !state.eligible && (
        <p role="note" className="mb-4 rounded-xl bg-red-50 dark:bg-red-950 px-4 py-3 text-center text-sm font-bold text-red-700 dark:text-red-400">
          {t("ord.notEligible")}
        </p>
      )}

      {/* 0 — Cash-on-delivery banner */}
      <div className="mb-4 flex items-center justify-center gap-3 rounded-3xl bg-gradient-to-l from-emerald-700 via-emerald-600 to-teal-600 px-5 py-3.5 text-white shadow-lg">
        <TruckIcon className="h-9 w-9 shrink-0" />
        <div className="text-center">
          <p className="text-base font-black leading-tight">{t("ord.codTitle")}</p>
          <p className="text-xs font-medium text-emerald-100">{t("ord.codSub")}</p>
        </div>
      </div>

      {/* 1 — Gallery: full uncropped image, arrows, dots, zoom */}
      <section
        className="relative overflow-hidden rounded-3xl bg-gradient-to-b from-slate-900 via-slate-950 to-black shadow-xl ring-1 ring-slate-900/10"
        onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => {
          if (touchX.current == null) return;
          const dx = e.changedTouches[0].clientX - touchX.current;
          touchX.current = null;
          if (dx < -40) goImg(1);
          else if (dx > 40) goImg(-1);
        }}
      >
        <button
          type="button"
          onClick={() => gallery.length > 0 && setZoom(true)}
          aria-label="zoom"
          className="block w-full cursor-zoom-in"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={active}
            src={active}
            alt={lp.title}
            className="anim-fade-in h-[380px] w-full object-contain sm:h-[520px]"
          />
        </button>
        {gallery.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => goImg(-1)}
              aria-label="previous"
              className="absolute start-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-xl font-black text-white backdrop-blur transition-colors hover:bg-black/65"
            >
              ›
            </button>
            <button
              type="button"
              onClick={() => goImg(1)}
              aria-label="next"
              className="absolute end-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-xl font-black text-white backdrop-blur transition-colors hover:bg-black/65"
            >
              ‹
            </button>
            <div className="absolute top-3 start-3 rounded-full bg-black/55 px-3 py-1 text-[11px] font-black tabular-nums text-white backdrop-blur" dir="ltr">
              {activeIdx + 1} / {gallery.length}
            </div>
            <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5" aria-hidden="true">
              {gallery.map((u, i) => (
                <span
                  key={`${i}-${u}`}
                  className={`h-1.5 rounded-full transition-all ${i === activeIdx ? "w-5 bg-emerald-400" : "w-1.5 bg-white/50"}`}
                />
              ))}
            </div>
          </>
        )}
        <div className="absolute bottom-3 end-3 rounded-2xl bg-emerald-600 px-5 py-2.5 text-xl font-black text-white shadow-lg">
          {salePrice.toLocaleString()} {product.currency}
        </div>
        {hasDiscount && (
          <div className="absolute bottom-12 start-3 rounded-2xl bg-red-600 px-4 py-2 text-sm font-black text-white shadow-lg">
            <s className="opacity-80">{Number(product.price).toLocaleString()}</s>
          </div>
        )}
      </section>

      {/* 2 — Thumbnail filmstrip */}
      {gallery.length > 1 && (
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {gallery.map((u, i) => (
            <button
              key={`${i}-${u}`}
              type="button"
              onClick={() => setActiveImg(i)}
              aria-label={`${i + 1}`}
              className={`h-[72px] w-[72px] shrink-0 overflow-hidden rounded-2xl border-2 bg-slate-950 shadow transition-all ${i === activeIdx ? "border-emerald-500" : "border-transparent opacity-60 hover:opacity-100"}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={u} alt="" loading="lazy" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}

      {/* 3 — Product name + sale price */}
      <section className="mt-4 rounded-3xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 text-center shadow-sm">
        <h1 className="text-xl font-black leading-snug text-slate-900 dark:text-slate-100 sm:text-2xl">{lp.title}</h1>
        <p className="mt-2 text-3xl font-black text-emerald-600 dark:text-emerald-400">
          {salePrice.toLocaleString()} {product.currency}
        </p>
        {hasDiscount && (
          <p className="mt-1 text-sm font-bold text-slate-400">
            <s>{Number(product.price).toLocaleString()} {product.currency}</s>
          </p>
        )}
        {lp.description && (
          <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-slate-600 dark:text-slate-400">{lp.description}</p>
        )}
        <div>
          <button
            type="button"
            onClick={contactSeller}
            disabled={contactBusy}
            className="mt-3 inline-block rounded-2xl border border-slate-200 dark:border-slate-700 px-8 py-2.5 text-sm font-bold text-slate-700 dark:text-slate-300 transition-colors hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-400 disabled:opacity-60"
          >
            {t("msg.contactSeller")}
          </button>
        </div>
      </section>

      {done ? (
        <div className="mt-4 rounded-3xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-950 p-8 text-center" role="status">
          <p className="text-3xl" aria-hidden="true">✓</p>
          <p className="mt-2 text-base font-extrabold text-emerald-900">{t("ord.success")}</p>
          <p className="mt-1 text-sm text-emerald-700 dark:text-emerald-400">{t("ord.redirecting")}</p>
          <Link href="/track" className="mt-3 inline-block rounded-full border border-emerald-600 px-6 py-2 text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900">
            {t("track.title")}
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-4 flex flex-col gap-4 rounded-3xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-sm sm:p-6" noValidate>
          <div>
            <label htmlFor="ord-name" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("ord.fullName")}</label>
            <input id="ord-name" value={form.name} onChange={set("name")} autoComplete="name" maxLength={120} placeholder={t("ord.fullName")} className={inputCls} />
          </div>
          <div>
            <label htmlFor="ord-phone" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("ord.phone")}</label>
            <input id="ord-phone" type="tel" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value.replace(/[^0-9+\s]/g, "").slice(0, 20) }))} autoComplete="tel" maxLength={20} dir="ltr" placeholder="05 / 06 / 07" className={inputCls} />
          </div>
          <div>
            <label htmlFor="ord-wilaya" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("ord.wilaya")}</label>
            <select
              id="ord-wilaya"
              value={form.wilaya}
              onChange={(e) => setForm((f) => ({ ...f, wilaya: e.target.value, commune: "", communeCustom: "" }))}
              className={inputCls}
            >
              <option value="">{t("ord.selectWilaya")}</option>
              {WILAYAS.map((w) => (
                <option key={w.code} value={w.code}>
                  {w.code} - {lang === "ar" ? w.ar : lang === "fr" ? w.fr : w.ar}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ord-commune" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("ord.commune")}</label>
            <select
              id="ord-commune"
              value={form.commune}
              onChange={set("commune")}
              disabled={!form.wilaya}
              className={`${inputCls} disabled:opacity-50`}
            >
              <option value="">{t("ord.selectCommune")}</option>
              {communeList.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
              {form.wilaya && <option value="__other">{t("ord.otherCommune")}</option>}
            </select>
          </div>
          {showCustomCommune && (
            <div>
              <input
                value={form.communeCustom}
                onChange={(e) => setForm((f) => ({ ...f, communeCustom: e.target.value.slice(0, 120) }))}
                maxLength={120}
                placeholder={t("ord.typeCommune")}
                className={inputCls}
              />
            </div>
          )}
          <div>
            <span className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("ord.deliveryType")}</span>
            <div className="grid grid-cols-2 gap-3">
              {[
                { v: "home", label: t("ord.homeDelivery"), price: shipHome },
                { v: "office", label: t("ord.officeDelivery"), price: shipOffice },
              ].map((o) => (
                <button
                  key={o.v}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, delivery: o.v }))}
                  aria-pressed={form.delivery === o.v}
                  className={`rounded-2xl border-2 px-4 py-3 text-sm font-bold transition-all ${form.delivery === o.v ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300" : "border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-emerald-300"}`}
                >
                  <span className="block">{o.label}</span>
                  <span className="mt-1 block text-xs font-black tabular-nums opacity-80" dir="ltr">
                    +{o.price.toLocaleString()} {product.currency}
                  </span>
                </button>
              ))}
            </div>
          </div>
          <div>
            <span className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("ord.quantity")}</span>
            <div className="flex items-center justify-between rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1.5">
              <button
                type="button"
                onClick={() => setQty(1)}
                aria-label="+"
                className="flex h-10 w-12 items-center justify-center rounded-xl bg-emerald-600 text-xl font-black text-white hover:bg-emerald-700"
              >
                +
              </button>
              <span className="text-lg font-black tabular-nums text-slate-900 dark:text-slate-100" aria-live="polite">
                {form.qty} · {total.toLocaleString()} {product.currency}
              </span>
              <button
                type="button"
                onClick={() => setQty(-1)}
                aria-label="-"
                className="flex h-10 w-12 items-center justify-center rounded-xl bg-emerald-600 text-xl font-black text-white hover:bg-emerald-700"
              >
                −
              </button>
            </div>
            <p className="mt-1.5 text-xs font-bold text-slate-500 dark:text-slate-400">
              {t("ord.shipping")}: {shipping.toLocaleString()} {product.currency} · {t("ord.total")}: {total.toLocaleString()} {product.currency}
            </p>
          </div>
          {error && (
            <p role="alert" className="rounded-xl bg-red-50 dark:bg-red-950 px-4 py-3 text-sm font-medium text-red-700 dark:text-red-400">{error}</p>
          )}
          <button
            type="submit"
            disabled={busy}
            className={btnCls}
          >
            {busy ? "..." : lp.cta_text?.trim() || t("ord.orderNow")}
          </button>
        </form>
      )}

      {/* 4 — Tall product images shown at natural size */}
      {tallImages.length > 0 && (
        <section className="mt-4 flex flex-col gap-4">
          {tallImages.map((u, i) => (
            <div key={`${i}-${u}`} className="overflow-hidden rounded-3xl bg-slate-950 shadow-lg">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={u}
                alt={`${lp.title} ${i + 2}`}
                loading="lazy"
                className="h-auto max-h-[85vh] w-full object-contain"
              />
            </div>
          ))}
        </section>
      )}

      {/* Zoom lightbox */}
      {zoom && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setZoom(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 cursor-zoom-out"
        >
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); setActiveImg((a) => (a + 1) % gallery.length); }}
            aria-label="next"
            className="absolute end-4 top-1/2 -translate-y-1/2 rounded-full bg-white/10 px-4 py-3 text-2xl font-black text-white hover:bg-white/20"
          >
            ‹
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={active}
            alt={lp.title}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] max-w-full rounded-2xl object-contain"
          />
          <button
            type="button"
            onClick={() => setZoom(false)}
            aria-label="close"
            className="absolute start-4 top-4 rounded-full bg-white/10 px-4 py-2 text-lg font-black text-white hover:bg-white/20"
          >
            ✕
          </button>
        </div>
      )}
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
