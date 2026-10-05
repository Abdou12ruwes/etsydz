"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { safeImageUrl } from "@/lib/safeUrl";

function FavoritesContent() {
  const { t } = useLanguage();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState([]);
  const [stores, setStores] = useState({});
  const [loading, setLoading] = useState(true);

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
        const { data } = await supabase
          .from("favorites")
          .select("id,product_id,products(id,title,slug,price,currency,image_url,seller_id,status,deleted_at,is_archived,product_type,discount_price,stock_quantity)")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false });
        if (cancelled) return;
        // Favorites of trashed/unpublished products stay removable but hidden.
        const rows = (data || []).filter(
          (r) => r.products && r.products.status === "published" && !r.products.deleted_at && !r.products.is_archived
        );
        setItems(rows);
        const sellerIds = [...new Set(rows.map((r) => r.products.seller_id).filter(Boolean))];
        if (sellerIds.length > 0) {
          const { data: sellers } = await supabase
            .from("public_sellers")
            .select("id,store_name")
            .in("id", sellerIds);
          if (cancelled) return;
          const map = {};
          for (const s of sellers || []) map[s.id] = s.store_name;
          setStores(map);
        }
      } catch {
        // Empty state covers errors.
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user, router]);

  const remove = async (favId) => {
    try {
      const supabase = getSupabaseClient();
      await supabase.from("favorites").delete().eq("id", favId).eq("user_id", user.id);
      setItems((list) => list.filter((r) => r.id !== favId));
    } catch {
      // Keep the row on failure.
    }
  };

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100">{t("favPage.title")}</h1>
      {loading ? (
        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-64 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 p-8 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400">{t("favPage.empty")}</p>
          <Link
            href="/products"
            className="mt-4 inline-block rounded-full bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
          >
            {t("favPage.browse")}
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((r) => (
            <article key={r.id} className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm">
              <Link href={`/products/${r.products.slug}`} className="block aspect-[4/3] bg-slate-100 dark:bg-slate-800" aria-label={r.products.title}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={safeImageUrl(r.products.image_url) || "/window.svg"}
                  alt={r.products.title}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              </Link>
              <div className="flex flex-1 flex-col gap-1 p-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">{stores[r.products.seller_id] || ""}</p>
                <h2 className="line-clamp-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                  <Link href={`/products/${r.products.slug}`} className="hover:text-emerald-700 dark:hover:text-emerald-400">
                    {r.products.title}
                  </Link>
                </h2>
                <p className="text-base font-extrabold text-emerald-700 dark:text-emerald-400">
                  {Number(r.products.price).toLocaleString()} {r.products.currency}
                </p>
                <button
                  type="button"
                  onClick={() => remove(r.id)}
                  className="mt-2 h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-red-600 dark:text-red-400 hover:border-red-300 hover:bg-red-50 dark:hover:bg-red-950"
                >
                  {t("favPage.remove")}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}

export default function FavoritesPage() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
          <Header />
          <FavoritesContent />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
