"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/components/LanguageProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import ProductCard from "@/components/ProductCard";

// Homepage material-products rail: latest published material products from
// eligible stores. Hides entirely when empty (no fake content ever).
export default function PhysicalProducts() {
  const { t } = useLanguage();
  const [state, setState] = useState({ status: "loading", items: [], stores: {} });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setState({ status: "loading", items: [], stores: {} });
      try {
        const supabase = getSupabaseClient();
        if (!supabase) throw new Error("Supabase not configured");
        const { data: products, error } = await supabase
          .from("products")
          .select(
            "id,title,slug,price,currency,image_url,product_format,seller_id,external_checkout_url,created_at,product_type,discount_price,stock_quantity"
          )
          .eq("status", "published")
          .eq("product_type", "physical")
          .is("deleted_at", null)
          .eq("is_archived", false)
          .order("created_at", { ascending: false })
          .limit(8);
        if (error) throw error;

        const sellerIds = [...new Set((products || []).map((p) => p.seller_id).filter(Boolean))];
        const stores = {};
        if (sellerIds.length > 0) {
          const { data: sellers } = await supabase
            .from("public_sellers")
            .select("id,store_name,status,closed_at")
            .in("id", sellerIds);
          for (const s of sellers || []) {
            if (s.status === "approved" && !s.closed_at) stores[s.id] = s.store_name;
          }
        }
        const visible = (products || []).filter((p) => stores[p.seller_id]);
        if (!cancelled) setState({ status: "ready", items: visible, stores });
      } catch {
        if (!cancelled) setState({ status: "error", items: [], stores: {} });
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  if (state.status === "ready" && state.items.length === 0) return null;
  if (state.status === "error") return null;

  return (
    <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6" aria-labelledby="physical-heading">
      <div className="mb-8 text-center">
        <h2 id="physical-heading" className="text-2xl font-black tracking-tight text-slate-900 dark:text-slate-100 sm:text-3xl">
          {t("sec.physicalTitle")}
        </h2>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 sm:text-base">{t("sec.physicalSubtitle")}</p>
      </div>

      {state.status === "loading" && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4" aria-busy="true">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-72 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />
          ))}
        </div>
      )}

      {state.status === "ready" && state.items.length > 0 && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {state.items.map((p) => (
            <ProductCard key={p.id} product={p} storeName={state.stores[p.seller_id]} />
          ))}
        </div>
      )}
    </section>
  );
}
