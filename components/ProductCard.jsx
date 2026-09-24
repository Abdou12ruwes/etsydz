"use client";

import Link from "next/link";
import { useLanguage } from "@/components/LanguageProvider";

function formatPrice(price, currency) {
  if (price === null || price === undefined) return "";
  const num = Number(price);
  if (Number.isNaN(num)) return String(price);
  return `${num.toLocaleString()} ${currency || ""}`.trim();
}

export default function ProductCard({ product, storeName }) {
  const { t } = useLanguage();
  const hasCheckout = Boolean(product.external_checkout_url);

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md">
      <Link
        href={`/products/${product.slug}`}
        className="relative block aspect-[4/3] bg-slate-100"
        aria-label={product.title}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={product.image_url || "/window.svg"}
          alt={product.title}
          loading="lazy"
          className="h-full w-full object-cover"
        />
        {product.product_format && (
          <span className="absolute start-3 top-3 rounded-full bg-slate-950/75 px-3 py-1 text-[11px] font-semibold text-white">
            {product.product_format}
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col gap-2 p-4">
        <p className="text-xs font-medium text-slate-500">
          {storeName || t("card.unknownStore")}
        </p>
        <h3 className="line-clamp-2 text-sm font-bold leading-6 text-slate-900">
          <Link href={`/products/${product.slug}`} className="hover:text-emerald-700">
            {product.title}
          </Link>
        </h3>
        <p className="text-base font-extrabold text-emerald-700">
          {formatPrice(product.price, product.currency)}
        </p>

        <div className="mt-auto flex gap-2 pt-2">
          {hasCheckout ? (
            <a
              href={product.external_checkout_url}
              target="_blank"
              rel="noopener noreferrer sponsored"
              className="flex h-10 flex-1 items-center justify-center rounded-xl bg-emerald-600 px-3 text-sm font-bold text-white transition-colors hover:bg-emerald-700"
            >
              {t("card.buyNow")}
            </a>
          ) : (
            <span
              aria-disabled="true"
              className="flex h-10 flex-1 cursor-not-allowed items-center justify-center rounded-xl bg-slate-100 px-3 text-sm font-bold text-slate-400"
            >
              {t("card.noExternal")}
            </span>
          )}
          <Link
            href={`/products/${product.slug}`}
            className="flex h-10 items-center justify-center rounded-xl border border-slate-200 px-3 text-sm font-semibold text-slate-700 transition-colors hover:border-emerald-500 hover:text-emerald-700"
          >
            {t("card.view")}
          </Link>
        </div>
      </div>
    </article>
  );
}
