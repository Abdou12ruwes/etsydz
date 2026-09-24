"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { Breadcrumbs } from "@/components/StoreDetail";
import { categoryName } from "@/components/CategoriesSection";
import FavoriteButton from "@/components/FavoriteButton";
import ReviewSection from "@/components/ReviewSection";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { notifyEvent } from "@/lib/notifyClient";
function ContactSeller({ productSlug, sellerId }) {
  const { t } = useLanguage();
  const { user, loading } = useAuth();
  const router = useRouter();
  const [own, setOwn] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (loading || !user) return;
    let cancelled = false;
    (async () => {
      try {
        const supabase = getSupabaseClient();
        const { data } = await supabase.from("sellers").select("id").eq("user_id", user.id);
        if (!cancelled) setOwn((data || []).some((s) => s.id === sellerId));
      } catch {
        if (!cancelled) setOwn(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loading, user, sellerId]);

  const start = async () => {
    if (!user) {
      router.push("/login");
      return;
    }
    setBusy(true);
    try {
      const supabase = getSupabaseClient();
      const { data } = await supabase.auth.getSession();
      const token = data?.session?.access_token;
      if (!token) {
        router.push("/login");
        return;
      }
      const res = await fetch("/api/conversations/start", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ productSlug }),
      });
      const out = await res.json().catch(() => ({}));
      if (out?.id) router.push(`/messages/${out.id}`);
    } finally {
      setBusy(false);
    }
  };

  if (own === true) return null;
  if (own === null && user) return null;
  return (
    <button
      type="button"
      onClick={start}
      disabled={busy}
      className="h-11 rounded-xl border border-slate-200 px-4 text-sm font-bold text-slate-700 hover:border-emerald-500 hover:text-emerald-700 disabled:opacity-60"
    >
      {t("msg.contactSeller")}
    </button>
  );
}

function ProductDetail({ slug }) {
  const { lang, t } = useLanguage();
  const { user } = useAuth();
  const router = useRouter();
  const [state, setState] = useState({ status: "loading", product: null, seller: null, category: null });
  const [dlBusy, setDlBusy] = useState(false);
  const [dlError, setDlError] = useState("");
  const viewRecorded = useRef(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const supabase = getSupabaseClient();
        if (!supabase) throw new Error("Supabase not configured");
        const { data: product } = await supabase
          .from("products")
          .select(
            "id,title,slug,description,price,currency,image_url,external_checkout_url,product_format,file_size,tags,category_id,seller_id,status,file_path"
          )
          .eq("slug", slug)
          .is("deleted_at", null)
          .eq("is_archived", false)
          .maybeSingle();
        // Only published active products of approved open sellers are public.
        if (!product || product.status !== "published") {
          await Promise.resolve();
          if (!cancelled) setState({ status: "not-found", product: null, seller: null, category: null });
          return;
        }
        const { data: seller } = await supabase
          .from("sellers")
          .select("id,store_name,slug,status,closed_at")
          .eq("id", product.seller_id)
          .maybeSingle();
        if (!seller || seller.status !== "approved" || seller.closed_at) {
          await Promise.resolve();
          if (!cancelled) setState({ status: "not-found", product: null, seller: null, category: null });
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
        if (!cancelled)
          setState({ status: "ready", product, seller, category });
      } catch {
        if (!cancelled) setState({ status: "not-found", product: null, seller: null, category: null });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  // Record one view per product per browser session. Never blocks rendering;
  // failures are swallowed so analytics can never break the page.
  useEffect(() => {
    if (state.status !== "ready" || !state.product || viewRecorded.current) return;
    viewRecorded.current = true;
    try {
      const key = `etsydz-viewed-${state.product.id}`;
      if (window.sessionStorage.getItem(key)) return;
      window.sessionStorage.setItem(key, "1");
    } catch {
      return;
    }
    (async () => {
      try {
        const supabase = getSupabaseClient();
        if (!supabase) return;
        await supabase.from("product_views").insert({
          product_id: state.product.id,
          user_id: user?.id || null,
        });
      } catch {
        // Analytics must never break the customer experience.
      }
    })();
  }, [state, user]);

  const recordBuyClick = () => {
    // Fire-and-forget: the checkout page must open even if this fails.
    (async () => {
      try {
        const supabase = getSupabaseClient();
        if (!supabase || !state.product) return;
        await supabase.from("buy_clicks").insert({
          product_id: state.product.id,
          seller_id: state.product.seller_id,
          user_id: user?.id || null,
        });
        if (user) notifyEvent({ type: "buy_click", productId: state.product.id });
      } catch {
        // Buyer still continues to checkout.
      }
    })();
  };

  // Secure free download: authenticated buyers get a 10-minute signed URL
  // from the server (max 3 per user). The private path is never exposed.
  const downloadFile = async () => {
    if (!user) {
      router.push("/login");
      return;
    }
    setDlBusy(true);
    setDlError("");
    try {
      const supabase = getSupabaseClient();
      const { data } = await supabase.auth.getSession();
      const token = data?.session?.access_token;
      if (!token) {
        router.push("/login");
        return;
      }
      const res = await fetch("/api/downloads/request", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ slug }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload.url) {
        setDlError(t(payload.error === "limit-reached" ? "dl.limitReached" : "dl.failed"));
        return;
      }
      window.open(payload.url, "_blank", "noopener,noreferrer");
    } catch {
      setDlError(t("dl.failed"));
    } finally {
      setDlBusy(false);
    }
  };

  if (state.status === "loading") {
    return (
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-14 sm:px-6">
        <div className="grid gap-8 md:grid-cols-2">
          <div className="aspect-square animate-pulse rounded-3xl bg-slate-100" />
          <div className="flex flex-col gap-3">
            <div className="h-8 w-3/4 animate-pulse rounded-lg bg-slate-100" />
            <div className="h-5 w-1/3 animate-pulse rounded-lg bg-slate-100" />
            <div className="h-24 animate-pulse rounded-xl bg-slate-100" />
          </div>
        </div>
      </main>
    );
  }

  if (state.status === "not-found" || !state.product || !state.seller) {
    return (
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-20 text-center sm:px-6">
        <p className="text-sm font-medium text-slate-600">{t("pd.notFound")}</p>
        <Link
          href="/"
          className="mt-6 inline-block rounded-full bg-emerald-600 px-7 py-3 text-sm font-bold text-white hover:bg-emerald-700"
        >
          {t("pd.backHome")}
        </Link>
      </main>
    );
  }

  const { product, seller, category } = state;
  const hasCheckout = Boolean(product.external_checkout_url);
  const isFree = Number(product.price) === 0;
  const canDownload = isFree && Boolean(product.file_path);

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
      <Breadcrumbs
        trail={[
          { label: t("crumb.home"), href: "/" },
          { label: t("crumb.stores"), href: "/stores" },
          { label: seller.store_name, href: `/stores/${seller.slug}` },
          { label: product.title },
        ]}
      />

      <div className="grid gap-8 md:grid-cols-2">
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-slate-100">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={product.image_url || "/window.svg"}
            alt={product.title}
            className="aspect-square w-full object-cover"
          />
        </div>

        <div className="flex flex-col">
          <p className="text-sm font-medium text-slate-500">
            {t("store.soldBy")}{" "}
            <Link href={`/stores/${seller.slug}`} className="font-bold text-emerald-700 hover:underline">
              {seller.store_name}
            </Link>
          </p>
          <h1 className="mt-2 text-2xl font-black leading-snug text-slate-900 sm:text-3xl">
            {product.title}
          </h1>
          <p className="mt-3 text-2xl font-black text-emerald-700">
            {Number(product.price).toLocaleString()} {product.currency}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <FavoriteButton productId={product.id} />
            <ContactSeller productSlug={product.slug} sellerId={product.seller_id} />
          </div>

          <dl className="mt-5 flex flex-wrap gap-2 text-xs">
            {product.product_format && (
              <span className="rounded-full bg-slate-100 px-3 py-1.5 font-semibold text-slate-600">
                {t("pd.format")}: {product.product_format}
              </span>
            )}
            {product.file_size && (
              <span className="rounded-full bg-slate-100 px-3 py-1.5 font-semibold text-slate-600">
                {t("pd.fileSize")}: {product.file_size}
              </span>
            )}
            {category && (
              <Link
                href={`/products?category=${encodeURIComponent(category.slug)}`}
                className="rounded-full bg-emerald-50 px-3 py-1.5 font-semibold text-emerald-700 hover:bg-emerald-100"
              >
                {t("pd.category")}: {categoryName(category, lang)}
              </Link>
            )}
          </dl>

          {product.description && (
            <p className="mt-5 text-sm leading-7 text-slate-600">{product.description}</p>
          )}

          {product.tags && product.tags.length > 0 && (
            <p className="mt-4 text-xs text-slate-500">
              <span className="font-bold">{t("pd.tags")}: </span>
              {product.tags.join("، ")}
            </p>
          )}

          <div className="mt-6">
            {canDownload ? (
              <div>
                <button
                  type="button"
                  onClick={downloadFile}
                  disabled={dlBusy}
                  className="flex w-full items-center justify-center rounded-2xl bg-sky-600 px-8 py-4 text-base font-black text-white transition-colors hover:bg-sky-700 disabled:opacity-60"
                >
                  {dlBusy ? "..." : t("dl.download")}
                </button>
                {!user && (
                  <p className="mt-2 text-sm font-medium text-slate-500">{t("dl.loginRequired")}</p>
                )}
                {dlError && (
                  <p role="alert" className="mt-2 text-sm font-medium text-red-600">{dlError}</p>
                )}
              </div>
            ) : hasCheckout ? (
              <a
                href={product.external_checkout_url}
                target="_blank"
                rel="noopener noreferrer sponsored"
                onClick={recordBuyClick}
                className="flex h-13 items-center justify-center rounded-2xl bg-emerald-600 px-8 py-4 text-base font-black text-white transition-colors hover:bg-emerald-700"
              >
                {t("card.buyNow")}
              </a>
            ) : (
              <div>
                <span
                  aria-disabled="true"
                  className="flex cursor-not-allowed items-center justify-center rounded-2xl bg-slate-100 px-8 py-4 text-base font-black text-slate-400"
                >
                  {t("card.buyNow")}
                </span>
                <p className="mt-2 text-sm font-medium text-amber-700">{t("pd.unavailable")}</p>
              </div>
            )}
            <p className="mt-3 text-xs leading-5 text-slate-400">{t("pd.externalNote")}</p>
          </div>
        </div>
      </div>

      <ReviewSection productId={product.id} />
    </main>
  );
}

export default function ProductPage({ slug }) {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-white">
          <Header />
          <ProductDetail slug={slug} />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
