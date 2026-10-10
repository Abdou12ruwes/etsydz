"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ProductCard from "@/components/ProductCard";
import FollowButton from "@/components/FollowButton";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { loadRatings } from "@/lib/ratings";
import { wilayaLabel } from "@/lib/wilayas";
import { safeExternalUrl, safeImageUrl } from "@/lib/safeUrl";

function Breadcrumbs({ trail }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-6 text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
      <ol className="flex flex-wrap items-center gap-1.5">
        {trail.map((item, i) => (
          <li key={i} className="flex items-center gap-1.5">
            {i > 0 && <span aria-hidden="true">→</span>}
            {item.href ? (
              <Link href={item.href} className="hover:text-emerald-700 dark:hover:text-emerald-400">
                {item.label}
              </Link>
            ) : (
              <span aria-current="page" className="font-semibold text-slate-800 dark:text-slate-200">
                {item.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

function StoreDetail({ slug }) {
  const { lang, t } = useLanguage();
  const [state, setState] = useState({ status: "loading", store: null, products: [], ratings: {} });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const supabase = getSupabaseClient();
        if (!supabase) throw new Error("Supabase not configured");
        // wilaya lives in the public view only after its migration; fall
        // back to the view without it so the page never breaks.
        const withWilaya = await supabase
          .from("public_sellers")
          .select("id,store_name,slug,description,website_url,logo_url,banner_url,status,closed_at,store_type,facebook_url,tiktok_url,wilaya")
          .eq("slug", slug)
          .maybeSingle();
        let store = withWilaya.data;
        if (withWilaya.error || !store) {
          const { data } = await supabase
            .from("public_sellers")
            .select("id,store_name,slug,description,website_url,logo_url,banner_url,status,closed_at,store_type,facebook_url,tiktok_url")
            .eq("slug", slug)
            .maybeSingle();
          store = data;
        }
        // Only approved open stores are publicly exposed. RLS is respected;
        // anything else is treated exactly like "not found".
        if (!store || store.status !== "approved" || store.closed_at) {
          await Promise.resolve();
          if (!cancelled) setState({ status: "not-found", store: null, products: [], ratings: {} });
          return;
        }
        const { data: products } = await supabase
          .from("products")
          .select(
            "id,title,slug,price,currency,image_url,product_format,seller_id,external_checkout_url,created_at,product_type,discount_price,stock_quantity"
          )
          .eq("seller_id", store.id)
          .eq("status", "published")
          .is("deleted_at", null)
          .eq("is_archived", false)
          .order("created_at", { ascending: false });
        if (!cancelled) {
          const ratings = await loadRatings(supabase, (products || []).map((p) => p.id));
          if (!cancelled) setState({ status: "ready", store, products: products || [], ratings });
        }
      } catch {
        if (!cancelled) setState({ status: "not-found", store: null, products: [], ratings: {} });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (state.status === "loading") {
    return (
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-14 sm:px-6">
        <div className="h-48 animate-pulse rounded-3xl bg-slate-100 dark:bg-slate-800" />
        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-72 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />
          ))}
        </div>
      </main>
    );
  }

  if (state.status === "not-found" || !state.store) {
    return (
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-20 text-center sm:px-6">
        <p className="text-sm font-medium text-slate-600 dark:text-slate-400">{t("store.notFound")}</p>
        <Link
          href="/stores"
          className="mt-6 inline-block rounded-full bg-emerald-600 px-7 py-3 text-sm font-bold text-white hover:bg-emerald-700"
        >
          {t("store.backToStores")}
        </Link>
      </main>
    );
  }

  const { store, products } = state;
  // Render-time URL safety (H-1): only https links become <a href>.
  const facebookUrl = safeExternalUrl(store.facebook_url);
  const tiktokUrl = safeExternalUrl(store.tiktok_url);
  const websiteUrl = safeExternalUrl(store.website_url);
  const bannerUrl = safeImageUrl(store.banner_url);
  const logoUrl = safeImageUrl(store.logo_url);

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
      <Breadcrumbs
        trail={[
          { label: t("crumb.home"), href: "/" },
          { label: t("crumb.stores"), href: "/stores" },
          { label: store.store_name },
        ]}
      />

      <section className="overflow-hidden rounded-3xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm">
        {bannerUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={bannerUrl} alt="" aria-hidden="true" className="h-40 w-full object-cover sm:h-56" />
        ) : (
          <div aria-hidden="true" className="h-40 bg-gradient-to-r from-emerald-700 via-emerald-600 to-teal-600 sm:h-56" />
        )}
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt={store.store_name}
              className="-mt-14 h-20 w-20 shrink-0 rounded-2xl border-4 border-white bg-white dark:bg-slate-900 object-cover shadow sm:-mt-16 sm:h-24 sm:w-24"
            />
          ) : (
            <span
              aria-hidden="true"
              className="-mt-14 flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border-4 border-white bg-emerald-600 text-3xl font-black text-white shadow sm:-mt-16 sm:h-24 sm:w-24"
            >
              {store.store_name.charAt(0)}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-black tracking-tight text-slate-900 dark:text-slate-100 sm:text-2xl">{store.store_name}</h1>
            <p className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
              <span dir="ltr">/{store.slug}</span>
              {store.wilaya && (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {wilayaLabel(store.wilaya, lang)}
                </span>
              )}
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {products.length} {t("stores.products")}
              </span>
            </p>
            {store.description && (
              <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">{store.description}</p>
            )}
          </div>
          <div className="flex shrink-0 flex-col gap-2 sm:items-end">
            <FollowButton sellerId={store.id} />
            <span className={`rounded-full px-3 py-1 text-[11px] font-black uppercase tracking-wide text-white ${store.store_type === "physical" ? "bg-emerald-600" : "bg-sky-600"}`}>
              {store.store_type === "physical" ? t("store.physical") : t("store.digital")}
            </span>
            <span className="flex flex-wrap gap-2">
              {facebookUrl && (
                <a
                  href={facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-full border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-400"
                >
                  {t("store.facebook")}
                </a>
              )}
              {tiktokUrl && (
                <a
                  href={tiktokUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-full border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-400"
                >
                  {t("store.tiktok")}
                </a>
              )}
            </span>
            {websiteUrl && (
              <a
                href={websiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full border border-slate-200 dark:border-slate-700 px-5 py-2.5 text-center text-sm font-semibold text-slate-700 dark:text-slate-300 hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-400"
              >
                {t("store.visitWebsite")}
              </a>
            )}
          </div>
        </div>
      </section>

      <section className="mt-10" aria-labelledby="store-products">
        <h2 id="store-products" className="mb-5 text-lg font-extrabold text-slate-900 dark:text-slate-100">
          {t("store.productsTitle")}
        </h2>
        {products.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            {t("store.empty")}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {products.map((p) => (
              <ProductCard key={p.id} product={p} storeName={store.store_name} rating={state.ratings[p.id]} />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

export { Breadcrumbs };
export default function StorePage({ slug }) {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
          <Header />
          <StoreDetail slug={slug} />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
