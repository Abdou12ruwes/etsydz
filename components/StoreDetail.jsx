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

function Breadcrumbs({ trail }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-6 text-xs text-slate-500 sm:text-sm">
      <ol className="flex flex-wrap items-center gap-1.5">
        {trail.map((item, i) => (
          <li key={i} className="flex items-center gap-1.5">
            {i > 0 && <span aria-hidden="true">→</span>}
            {item.href ? (
              <Link href={item.href} className="hover:text-emerald-700">
                {item.label}
              </Link>
            ) : (
              <span aria-current="page" className="font-semibold text-slate-800">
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
  const { t } = useLanguage();
  const [state, setState] = useState({ status: "loading", store: null, products: [] });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const supabase = getSupabaseClient();
        if (!supabase) throw new Error("Supabase not configured");
        const { data: store } = await supabase
          .from("sellers")
          .select("id,store_name,slug,description,website_url,logo_url,banner_url,status,closed_at")
          .eq("slug", slug)
          .maybeSingle();
        // Only approved open stores are publicly exposed. RLS is respected;
        // anything else is treated exactly like "not found".
        if (!store || store.status !== "approved" || store.closed_at) {
          await Promise.resolve();
          if (!cancelled) setState({ status: "not-found", store: null, products: [] });
          return;
        }
        const { data: products } = await supabase
          .from("products")
          .select(
            "id,title,slug,price,currency,image_url,product_format,seller_id,external_checkout_url,created_at"
          )
          .eq("seller_id", store.id)
          .eq("status", "published")
          .is("deleted_at", null)
          .eq("is_archived", false)
          .order("created_at", { ascending: false });
        if (!cancelled)
          setState({ status: "ready", store, products: products || [] });
      } catch {
        if (!cancelled) setState({ status: "not-found", store: null, products: [] });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (state.status === "loading") {
    return (
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-14 sm:px-6">
        <div className="h-48 animate-pulse rounded-3xl bg-slate-100" />
        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-72 animate-pulse rounded-2xl bg-slate-100" />
          ))}
        </div>
      </main>
    );
  }

  if (state.status === "not-found" || !state.store) {
    return (
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-20 text-center sm:px-6">
        <p className="text-sm font-medium text-slate-600">{t("store.notFound")}</p>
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

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
      <Breadcrumbs
        trail={[
          { label: t("crumb.home"), href: "/" },
          { label: t("crumb.stores"), href: "/stores" },
          { label: store.store_name },
        ]}
      />

      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        {store.banner_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={store.banner_url} alt="" aria-hidden="true" className="h-40 w-full object-cover sm:h-56" />
        ) : (
          <div aria-hidden="true" className="h-40 bg-gradient-to-r from-emerald-700 via-emerald-600 to-teal-600 sm:h-56" />
        )}
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
          {store.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={store.logo_url}
              alt={store.store_name}
              className="-mt-14 h-20 w-20 shrink-0 rounded-2xl border-4 border-white bg-white object-cover shadow sm:-mt-16 sm:h-24 sm:w-24"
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
            <h1 className="text-xl font-black text-slate-900 sm:text-2xl">{store.store_name}</h1>
            <p className="mt-0.5 text-sm text-slate-500">
              /{store.slug} · {products.length} {t("stores.products")}
            </p>
            {store.description && (
              <p className="mt-2 text-sm leading-6 text-slate-600">{store.description}</p>
            )}
          </div>
          <div className="flex shrink-0 flex-col gap-2 sm:items-end">
            <FollowButton sellerId={store.id} />
            {store.website_url && (
              <a
                href={store.website_url}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full border border-slate-200 px-5 py-2.5 text-center text-sm font-semibold text-slate-700 hover:border-emerald-500 hover:text-emerald-700"
              >
                {t("store.visitWebsite")}
              </a>
            )}
          </div>
        </div>
      </section>

      <section className="mt-10" aria-labelledby="store-products">
        <h2 id="store-products" className="mb-5 text-lg font-extrabold text-slate-900">
          {t("store.productsTitle")}
        </h2>
        {products.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-500">
            {t("store.empty")}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {products.map((p) => (
              <ProductCard key={p.id} product={p} storeName={store.store_name} />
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
        <div className="flex min-h-screen flex-col bg-white">
          <Header />
          <StoreDetail slug={slug} />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
