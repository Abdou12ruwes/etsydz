"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ProductCard from "@/components/ProductCard";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { isDealLive } from "@/lib/flashDeals";

function DealsContent() {
  const { t } = useLanguage();
  const [state, setState] = useState({ status: "loading", rows: [], stores: {} });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const supabase = getSupabaseClient();
        if (!supabase) throw new Error("config");
        // Public RLS exposes live deals only; isDealLive double-checks.
        const { data: deals, error } = await supabase
          .from("flash_deals")
          .select("*")
          .eq("status", "active")
          .order("ends_at", { ascending: true })
          .limit(48);
        if (error) throw error;
        const live = (deals || []).filter((d) => isDealLive(d));
        if (live.length === 0) {
          await Promise.resolve();
          if (!cancelled) setState({ status: "ready", rows: [], stores: {} });
          return;
        }
        const ids = live.map((d) => d.product_id);
        const { data: products } = await supabase
          .from("products")
          .select("id,title,slug,price,currency,image_url,product_format,seller_id,external_checkout_url,created_at,product_type,discount_price,stock_quantity")
          .in("id", ids)
          .eq("status", "published")
          .is("deleted_at", null)
          .eq("is_archived", false);
        const prodMap = {};
        for (const p of products || []) prodMap[p.id] = p;
        const sellerIds = [...new Set((products || []).map((p) => p.seller_id).filter(Boolean))];
        const storeMap = {};
        if (sellerIds.length > 0) {
          const { data: sellers } = await supabase
            .from("public_sellers")
            .select("id,store_name,status,closed_at")
            .in("id", sellerIds);
          for (const s of sellers || []) {
            if (s.status === "approved" && !s.closed_at) storeMap[s.id] = s.store_name;
          }
        }
        const rows = live
          .filter((d) => prodMap[d.product_id] && storeMap[prodMap[d.product_id].seller_id])
          .map((d) => ({ deal: d, product: prodMap[d.product_id] }));
        if (!cancelled) setState({ status: "ready", rows, stores: storeMap });
      } catch {
        if (!cancelled) setState({ status: "error", rows: [], stores: {} });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-6">
      <h1 className="text-center text-2xl font-black text-slate-900 dark:text-slate-100 sm:text-3xl">
        {t("deal.title")}
      </h1>
      <p className="mt-2 text-center text-sm text-slate-500 dark:text-slate-400 sm:text-base">
        {t("deal.subtitle")}
      </p>

      {state.status === "loading" && (
        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4" aria-busy="true">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-72 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />
          ))}
        </div>
      )}

      {state.status === "error" && (
        <div className="mx-auto mt-8 max-w-md rounded-2xl border border-red-200 bg-red-50 dark:bg-red-950 p-6 text-center">
          <p className="text-sm font-medium text-red-700 dark:text-red-400">{t("products.error")}</p>
          <button type="button" onClick={() => window.location.reload()} className="mt-3 rounded-full bg-red-600 px-5 py-2 text-sm font-bold text-white">
            {t("common.retry")}
          </button>
        </div>
      )}

      {state.status === "ready" && state.rows.length === 0 && (
        <p className="mx-auto mt-8 max-w-md rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          {t("deal.empty")}
        </p>
      )}

      {state.status === "ready" && state.rows.length > 0 && (
        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {state.rows.map(({ deal, product }) => (
            <ProductCard
              key={deal.id}
              product={product}
              storeName={state.stores[product.seller_id]}
              deal={deal}
            />
          ))}
        </div>
      )}
    </main>
  );
}

export default function DealsPage() {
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
