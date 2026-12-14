"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/components/LanguageProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { loadRatings } from "@/lib/ratings";
import ProductCard from "@/components/ProductCard";

export default function ProductsSection() {
  const { t } = useLanguage();
  const [state, setState] = useState({ status: "loading", items: [], stores: {}, ratings: {} });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setState({ status: "loading", items: [], stores: {}, ratings: {} });
      try {
        const supabase = getSupabaseClient();
        if (!supabase) throw new Error("Supabase not configured");
        const { data: products, error } = await supabase
          .from("products")
          .select(
            "id,title,slug,price,currency,image_url,product_format,seller_id,external_checkout_url,created_at,product_type,discount_price,stock_quantity"
          )
          .eq("status", "published")
          .is("deleted_at", null)
          .eq("is_archived", false)
          .order("created_at", { ascending: false })
          .limit(40);
        if (error) throw error;

        const sellerIds = [...new Set((products || []).map((p) => p.seller_id).filter(Boolean))];
        let stores = {};
        if (sellerIds.length > 0) {
          const { data: sellers } = await supabase
            .from("public_sellers")
            .select("id,store_name,status,closed_at")
            .in("id", sellerIds);
          for (const s of sellers || []) {
            if (s.status === "approved" && !s.closed_at) stores[s.id] = s.store_name;
          }
        }
        // Public marketplace shows only eligible stores; the rest stay hidden.
        // Shuffle the pool so every visit mixes new and old products
        // instead of always showing the 8 newest.
        const visible = (products || []).filter((p) => stores[p.seller_id]);
        for (let i = visible.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [visible[i], visible[j]] = [visible[j], visible[i]];
        }
        const ratings = await loadRatings(supabase, visible.map((p) => p.id));
        if (!cancelled) setState({ status: "ready", items: visible.slice(0, 8), stores, ratings });
      } catch {
        if (!cancelled) setState({ status: "error", items: [], stores: {}, ratings: {} });
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section className="border-y border-slate-200 dark:border-slate-700 bg-[#f5f0e6] dark:bg-slate-800" aria-labelledby="products-heading">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="mb-8 text-center">
          <h2 id="products-heading" className="text-2xl font-black text-slate-900 dark:text-slate-100 sm:text-3xl">
            {t("products.title")}
          </h2>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 sm:text-base">{t("products.subtitle")}</p>
        </div>

        {state.status === "loading" && (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-72 animate-pulse rounded-2xl bg-white dark:bg-slate-900" />
            ))}
          </div>
        )}

        {state.status === "error" && (
          <div className="mx-auto max-w-md rounded-2xl border border-red-200 bg-red-50 dark:bg-red-950 p-6 text-center">
            <p className="text-sm font-medium text-red-700 dark:text-red-400">{t("products.error")}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-3 rounded-full bg-red-600 px-5 py-2 text-sm font-bold text-white hover:bg-red-700"
            >
              {t("common.retry")}
            </button>
          </div>
        )}

        {state.status === "ready" && state.items.length === 0 && (
          <p className="text-center text-sm text-slate-500 dark:text-slate-400">{t("products.empty")}</p>
        )}

        {state.status === "ready" && state.items.length > 0 && (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {state.items.map((p) => (
              <ProductCard key={p.id} product={p} storeName={state.stores[p.seller_id]} rating={state.ratings[p.id]} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
