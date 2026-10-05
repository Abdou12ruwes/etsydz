"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { safeImageUrl } from "@/lib/safeUrl";

function StoresDirectory() {
  const { t } = useLanguage();
  const [state, setState] = useState({ status: "loading", stores: [] });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const supabase = getSupabaseClient();
        if (!supabase) throw new Error("Supabase not configured");
        // Only approved open stores are publicly listed. RLS is respected.
        // NOTE: public_sellers has no created_at column, so no server-side
        // ordering here. Falls back to the sellers table for databases
        // where the H-4 public views were not created yet.
        let stores = null;
        let error = null;
        const pub = await supabase
          .from("public_sellers")
          .select("id,store_name,slug,description,logo_url,store_type")
          .eq("status", "approved")
          .is("closed_at", null);
        if (pub.error) {
          const fb = await supabase
            .from("sellers")
            .select("id,store_name,slug,description,logo_url,store_type")
            .eq("status", "approved")
            .is("closed_at", null);
          stores = fb.data;
          error = fb.error;
        } else {
          stores = pub.data;
        }
        if (error) throw error;
        const counts = {};
        await Promise.all(
          (stores || []).map(async (s) => {
            const { count } = await supabase
              .from("products")
              .select("id", { count: "exact", head: true })
              .eq("seller_id", s.id)
              .eq("status", "published")
              .is("deleted_at", null)
              .eq("is_archived", false);
            counts[s.id] = count || 0;
          })
        );
        if (!cancelled) setState({ status: "ready", stores: (stores || []).map((s) => ({ ...s, productCount: counts[s.id] || 0 })) });
      } catch {
        if (!cancelled) setState({ status: "error", stores: [] });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100 sm:text-3xl">{t("stores.title")}</h1>
      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 sm:text-base">{t("stores.subtitle")}</p>

      {state.status === "loading" && (
        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-36 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />
          ))}
        </div>
      )}

      {state.status === "error" && (
        <div className="mx-auto mt-8 max-w-md rounded-2xl border border-red-200 bg-red-50 dark:bg-red-950 p-6 text-center">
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

      {state.status === "ready" && state.stores.length === 0 && (
        <p className="mt-8 rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          {t("stores.empty")}
        </p>
      )}

      {state.status === "ready" && state.stores.length > 0 && (
        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {state.stores.map((s) => (
            <Link
              key={s.id}
              href={`/stores/${s.slug}`}
              className="flex gap-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-emerald-500 hover:shadow-md"
            >
              {safeImageUrl(s.logo_url) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={safeImageUrl(s.logo_url)}
                  alt={s.store_name}
                  loading="lazy"
                  className="h-16 w-16 shrink-0 rounded-2xl bg-slate-100 dark:bg-slate-800 object-cover"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-2xl font-black text-white"
                >
                  {s.store_name.charAt(0)}
                </span>
              )}
              <span className="min-w-0">
                <span className="block truncate text-base font-extrabold text-slate-900 dark:text-slate-100">
                  {s.store_name}
                </span>
                {s.description && (
                  <span className="mt-1 line-clamp-2 block text-sm leading-6 text-slate-500 dark:text-slate-400">
                    {s.description}
                  </span>
                )}
                <span className="mt-1 block text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  {s.productCount} {t("stores.products")}
                </span>
                <span className={`mt-1.5 inline-flex w-fit items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wide text-white ${s.store_type === "physical" ? "bg-emerald-600" : "bg-sky-600"}`}>
                  {s.store_type === "physical" ? t("store.physical") : t("store.digital")}
                </span>
              </span>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}

export default function StoresPage() {
  return (
    <LanguageProvider>
      <AuthProvider>
      <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
        <Header />
        <StoresDirectory />
        <Footer />
      </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
