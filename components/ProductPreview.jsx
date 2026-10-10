"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { categoryName } from "@/components/CategoriesSection";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { safeImageUrl } from "@/lib/safeUrl";
import { tagLabel } from "@/lib/productTags";

// Owner-gated draft preview. Loads the product by ID and requires it to
// belong to the authenticated user's own seller record (RLS owner SELECT
// enforces this too). No view tracking, no engagement, noindex via metadata.
// Draft/pending/published all previewable by their owner only.
function PreviewContent({ productId }) {
  const { lang, t } = useLanguage();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [state, setState] = useState({ status: "loading", product: null, seller: null, category: null });

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push("/login");
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const supabase = getSupabaseClient();
        if (!supabase) throw new Error("config");
        const { data: seller } = await supabase
          .from("sellers")
          .select("id,store_name,slug")
          .eq("user_id", user.id)
          .maybeSingle();
        if (cancelled) return;
        if (!seller) {
          await Promise.resolve();
          if (!cancelled) setState({ status: "denied", product: null, seller: null, category: null });
          return;
        }
        const { data: product } = await supabase
          .from("products")
          .select(
            "id,title,slug,description,price,currency,image_url,external_checkout_url,product_format,file_size,tags,category_id,seller_id,status,file_name,product_type,discount_price,stock_quantity,weight,images,shipping_available,shipping_fee,delivery_regions,estimated_delivery_days,pickup_available"
          )
          .eq("id", productId)
          .eq("seller_id", seller.id)
          .maybeSingle();
        if (cancelled) return;
        if (!product) {
          setState({ status: "denied", product: null, seller: null, category: null });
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
        if (!cancelled) setState({ status: "ready", product, seller, category });
      } catch {
        if (!cancelled) setState({ status: "denied", product: null, seller: null, category: null });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user, router, productId]);

  if (state.status === "loading") {
    return (
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-14 sm:px-6">
        <p className="text-sm text-slate-500 dark:text-slate-400">{t("dash.loading")}</p>
      </main>
    );
  }

  if (state.status === "denied" || !state.product) {
    return (
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-20 text-center sm:px-6">
        <p className="text-sm font-medium text-slate-600 dark:text-slate-400">{t("prev.notFound")}</p>
        <Link
          href="/seller"
          className="mt-6 inline-block rounded-full bg-emerald-600 px-7 py-3 text-sm font-bold text-white hover:bg-emerald-700"
        >
          {t("prev.back")}
        </Link>
      </main>
    );
  }

  const { product, seller, category } = state;
  const hasCheckout = Boolean(product.external_checkout_url);
  const isPhysical = product.product_type === "physical";
  const qty = product.stock_quantity ?? 0;
  const pct =
    isPhysical && product.discount_price != null && Number(product.price) > 0
      ? Math.round((1 - Number(product.discount_price) / Number(product.price)) * 100)
      : 0;

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
      <p role="note" className="mb-6 rounded-xl bg-amber-50 dark:bg-amber-950 px-4 py-3 text-center text-sm font-bold text-amber-800 dark:text-amber-300">
        {t("prev.banner")}
      </p>
      <div className="grid gap-8 md:grid-cols-2">
        <div className="overflow-hidden rounded-3xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={safeImageUrl(product.image_url) || "/window.svg"}
            alt={product.title}
            className="aspect-square w-full object-cover"
          />
        </div>
        <div className="flex flex-col">
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
            {t("store.soldBy")} <span className="font-bold text-emerald-700 dark:text-emerald-400">{seller.store_name}</span>
          </p>
          <h1 className="mt-2 text-xl font-black leading-snug text-slate-900 dark:text-slate-100 sm:text-2xl">
            {product.title}
          </h1>
          <p className="mt-3 text-2xl font-black text-emerald-700 dark:text-emerald-400">
            {isPhysical && product.discount_price != null ? (
              <>
                {Number(product.discount_price).toLocaleString()} {product.currency}{" "}
                <s className="text-base font-medium text-slate-400 dark:text-slate-500">{Number(product.price).toLocaleString()}</s>{" "}
                <span className="text-sm font-bold text-red-600 dark:text-red-400">-{pct}%</span>
              </>
            ) : (
              <>{Number(product.price).toLocaleString()} {product.currency}</>
            )}
          </p>
          {isPhysical && (
            <p className="mt-2 text-sm font-bold text-slate-600 dark:text-slate-400">
              {t(`phys.${qty <= 0 ? "outOfStock" : qty <= 5 ? "lowStock" : "inStock"}`)} · {t("phys.stock")}: {qty}
            </p>
          )}
          <dl className="mt-5 flex flex-wrap gap-2 text-xs">
            <span className="rounded-full bg-slate-800 px-3 py-1.5 font-semibold text-white">
              {t(`prod.status.${product.status}`)}
            </span>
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
              <span className="rounded-full bg-emerald-50 dark:bg-emerald-950 px-3 py-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                {t("pd.category")}: {categoryName(category, lang)}
              </span>
            )}
            {product.file_name && (
              <span className="rounded-full bg-sky-50 dark:bg-sky-950 px-3 py-1.5 font-semibold text-sky-700 dark:text-sky-400">
                {product.file_name}
              </span>
            )}
          </dl>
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
            {hasCheckout ? (
              <span
                aria-disabled="true"
                className="flex cursor-default items-center justify-center rounded-2xl bg-emerald-600 px-8 py-4 text-base font-black text-white opacity-90"
              >
                {t("card.buyNow")}
              </span>
            ) : (
              <span
                aria-disabled="true"
                className="flex cursor-default items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-800 px-8 py-4 text-base font-black text-slate-400 dark:text-slate-500"
              >
                {t("card.buyNow")}
              </span>
            )}
            <p className="mt-3 text-xs leading-5 text-slate-400 dark:text-slate-500">{t("pd.externalNote")}</p>
          </div>
          <Link
            href="/seller"
            className="mt-6 self-start rounded-full border border-slate-200 dark:border-slate-700 px-6 py-2.5 text-sm font-bold text-slate-700 dark:text-slate-300 hover:border-emerald-500"
          >
            {t("prev.back")}
          </Link>
        </div>
      </div>
    </main>
  );
}

export default function PreviewPage({ productId }) {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
          <Header />
          <PreviewContent productId={productId} />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
