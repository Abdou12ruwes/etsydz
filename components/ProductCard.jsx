"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useLanguage } from "@/components/LanguageProvider";
import { useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { safeExternalUrl, safeImageUrl } from "@/lib/safeUrl";

function formatPrice(price, currency) {
  if (price === null || price === undefined) return "";
  const num = Number(price);
  if (Number.isNaN(num)) return String(price);
  return `${num.toLocaleString()} ${currency || ""}`.trim();
}

export default function ProductCard({ product, storeName, rating }) {
  const { t } = useLanguage();
  const { user } = useAuth();
  const router = useRouter();
  const [contactBusy, setContactBusy] = useState(false);
  // Render-time URL safety (H-1): only https checkout links become <a href>.
  const checkoutUrl = safeExternalUrl(product.external_checkout_url);
  const physical = product.product_type === "physical";
  const qty = product.stock_quantity ?? 0;
  const pct =
    physical && product.discount_price != null && Number(product.price) > 0
      ? Math.round((1 - Number(product.discount_price) / Number(product.price)) * 100)
      : 0;

  const contact = async () => {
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

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm ring-1 ring-slate-950/5 transition-all hover:-translate-y-0.5 hover:shadow-md dark:border-slate-700 dark:bg-slate-900 dark:ring-white/10">
      <Link
        href={`/products/${product.slug}`}
        className="relative block aspect-[6/5] overflow-hidden bg-slate-100 dark:bg-slate-800"
        aria-label={product.title}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={safeImageUrl(product.image_url) || "/window.svg"}
          alt={product.title}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        {product.product_format && !physical && (
          <span className="absolute start-3 top-3 rounded-full bg-slate-950/75 px-3 py-1 text-[11px] font-semibold text-white">
            {product.product_format}
          </span>
        )}
        <span
          className={`absolute end-3 top-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-black uppercase tracking-wide text-white ${
            physical ? "bg-emerald-600" : "bg-sky-600"
          }`}
        >
          <span aria-hidden="true" className="block h-3 w-3">
            {physical ? (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="h-3 w-3">
                <path d="M6 7h15l-1.5 9h-12z" />
                <path d="M6 7l-1-4H2" />
                <circle cx="9" cy="20" r="1.5" />
                <circle cx="17" cy="20" r="1.5" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="h-3 w-3">
                <path d="M12 3v12" />
                <path d="M7 8l5-5 5 5" />
                <path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" />
              </svg>
            )}
          </span>
          {physical ? t("phys.physical") : t("phys.digital")}
        </span>
        {physical && pct > 0 && (
          <span className="absolute start-3 top-3 rounded-full bg-red-600 px-3 py-1 text-[11px] font-black text-white">
            -{pct}%
          </span>
        )}
        {physical && qty <= 0 && (
          <span className="absolute bottom-3 start-3 rounded-full bg-slate-950/75 px-3 py-1 text-[11px] font-bold text-white">
            {t("phys.outOfStock")}
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col gap-1.5 p-3">
        <p className="line-clamp-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
          {storeName || t("card.unknownStore")}
        </p>
        <h3 className="line-clamp-2 min-h-10 text-[13px] font-bold leading-5 tracking-tight text-slate-900 dark:text-slate-100">
          <Link href={`/products/${product.slug}`} className="hover:text-emerald-700 dark:hover:text-emerald-400">
            {product.title}
          </Link>
        </h3>
        {/* Height is reserved even without reviews so the price sits at the
            same offset on every card in a row. */}
        <div className="min-h-4">
          {rating && rating.count > 0 && (
            <p className="flex items-center gap-1 text-[11px] font-bold text-slate-600 dark:text-slate-400" aria-label={`${rating.avg}/5 (${rating.count})`}>
              <span aria-hidden="true" className="text-xs leading-none text-amber-500">★</span>
              {rating.avg}
              <span className="font-medium text-slate-400 dark:text-slate-500">({rating.count} {t("rev.count")})</span>
            </p>
          )}
        </div>
        <p className="text-sm font-extrabold text-emerald-700 dark:text-emerald-400">
          {physical && product.discount_price != null ? (
            <>
              {formatPrice(product.discount_price, product.currency)}
              <s className="text-[11px] font-medium text-slate-400 dark:text-slate-500">{formatPrice(product.price, product.currency)}</s>
            </>
          ) : (
            formatPrice(product.price, product.currency)
          )}
        </p>
        {physical && qty > 0 && qty <= 5 ? (
          <p className="text-[10px] font-bold text-amber-600">{t("phys.lowStock")} · {qty}</p>
        ) : null}

        <div className="mt-auto flex gap-1.5 pt-1.5">
          {physical ? (
            <button
              type="button"
              onClick={contact}
              disabled={contactBusy}
              className="pressable flex h-9 flex-1 items-center justify-center whitespace-nowrap rounded-lg bg-emerald-600 px-2 text-xs font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
            >
              {t("phys.contactSeller")}
            </button>
          ) : checkoutUrl ? (
            <a
              href={checkoutUrl}
              target="_blank"
              rel="noopener noreferrer sponsored"
              className="pressable flex h-9 flex-1 items-center justify-center whitespace-nowrap rounded-lg bg-emerald-600 px-2 text-xs font-bold text-white transition-colors hover:bg-emerald-700"
            >
              {t("card.buyNow")}
            </a>
          ) : (
            <span
              aria-disabled="true"
              className="flex h-9 flex-1 cursor-not-allowed items-center justify-center whitespace-nowrap rounded-lg bg-slate-100 px-1.5 text-[10px] font-bold text-slate-400 dark:bg-slate-800 dark:text-slate-500"
            >
              {t("card.noExternal")}
            </span>
          )}
          <Link
            href={`/products/${product.slug}`}
            className="pressable flex h-9 items-center justify-center whitespace-nowrap rounded-lg border border-slate-200 px-2 text-xs font-semibold text-slate-700 transition-colors hover:border-emerald-500 hover:text-emerald-700 dark:border-slate-700 dark:text-slate-300 dark:hover:text-emerald-400"
          >
            {t("card.view")}
          </Link>
        </div>
      </div>
    </article>
  );
}
