"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/LanguageProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import ProductCard from "@/components/ProductCard";
import { isDealLive } from "@/lib/flashDeals";

// Homepage flash-deals rail: currently-live deals only. Renders nothing
// when empty (never a fake section).
export default function FlashDeals() {
  const { t } = useLanguage();
  const [state, setState] = useState({ status: "loading", rows: [], stores: {} });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setState({ status: "loading", rows: [], stores: {} });
      try {
        const supabase = getSupabaseClient();
        if (!supabase) throw new Error("Supabase not configured");
        const { data: deals, error } = await supabase
          .from("flash_deals")
          .select("*")
          .eq("status", "active")
          .order("ends_at", { ascending: true })
          .limit(8);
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
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  if (state.status === "ready" && state.rows.length === 0) return null;
  if (state.status === "error") return null;

  return (
    <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6" aria-labelledby="flash-heading">
      <div className="mb-8 text-center">
        <h2 id="flash-heading" className="text-2xl font-black tracking-tight text-slate-900 dark:text-slate-100 sm:text-3xl">
          {t("deal.title")}
        </h2>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 sm:text-base">{t("deal.subtitle")}</p>
        <Link href="/deals" className="mt-3 inline-block text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">
          {t("deal.title")} →
        </Link>
      </div>

      {state.status === "loading" && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4" aria-busy="true">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-72 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />
          ))}
        </div>
      )}

      {state.status === "ready" && state.rows.length > 0 && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {state.rows.map(({ deal, product }) => (
            <ProductCard key={deal.id} product={product} storeName={state.stores[product.seller_id]} deal={deal} />
          ))}
        </div>
      )}
    </section>
  );
}
