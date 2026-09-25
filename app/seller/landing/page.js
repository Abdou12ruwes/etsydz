"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";

function normalizeSlug(value) {
  return (value || "")
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function LandingList() {
  const { t } = useLanguage();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [phase, setPhase] = useState("loading");
  const [sellerId, setSellerId] = useState(null);
  const [products, setProducts] = useState([]);
  const [pages, setPages] = useState([]);
  const [form, setForm] = useState({ product_id: "", slug: "", title: "" });
  const [error, setError] = useState("");

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push("/login");
      return;
    }
    let cancelled = false;
    (async () => {
      const supabase = getSupabaseClient();
      const { data: seller } = await supabase.from("sellers").select("id").eq("user_id", user.id).maybeSingle();
      if (cancelled) return;
      if (!seller) {
        setPhase("no-store");
        return;
      }
      setSellerId(seller.id);
      const [{ data: prods }, { data: lps }] = await Promise.all([
        supabase.from("products").select("id,title,slug").eq("seller_id", seller.id).is("deleted_at", null).eq("is_archived", false).order("created_at", { ascending: false }),
        supabase.from("landing_pages").select("id,slug,title,is_published,product_id,created_at").eq("seller_id", seller.id).order("created_at", { ascending: false }),
      ]);
      if (!cancelled) {
        setProducts(prods || []);
        setPages(lps || []);
        setPhase("ready");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user, router]);

  const create = async (e) => {
    e.preventDefault();
    setError("");
    const slug = normalizeSlug(form.slug || form.title);
    if (!form.product_id) return setError(t("land.selectProduct"));
    if (!slug || !/^[a-z0-9-]+$/.test(slug)) return setError(t("land.slugInvalid"));
    if (!form.title.trim()) return setError(t("prod.titleRequired"));
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from("landing_pages")
        .insert({
          seller_id: sellerId,
          product_id: form.product_id,
          slug,
          title: form.title.trim(),
          is_published: false,
        })
        .select("id")
        .single();
      if (error) {
        if (error.code === "23505") return setError(t("land.duplicate"));
        return setError(t("land.saveFailed"));
      }
      router.push(`/seller/landing/${data.id}`);
    } catch {
      setError(t("land.saveFailed"));
    }
  };

  if (phase === "loading") {
    return (
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-14 text-center sm:px-6">
        <p className="text-sm text-slate-500 dark:text-slate-400">{t("dash.loading")}</p>
      </main>
    );
  }

  if (phase === "no-store") {
    return (
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-14 text-center sm:px-6">
        <p className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 text-sm font-medium text-slate-700 dark:text-slate-300">
          {t("dash.noStore")}
        </p>
        <Link href="/sell" className="mt-5 inline-block rounded-full bg-emerald-600 px-7 py-3 text-sm font-bold text-white">
          {t("dash.createStore")}
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100">{t("land.title")}</h1>

      <form onSubmit={create} className="mt-6 flex flex-col gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-sm sm:flex-row sm:items-end" noValidate>
        <div className="min-w-0 flex-1">
          <label htmlFor="lp-product" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("land.product")}</label>
          <select id="lp-product" value={form.product_id} onChange={(e) => setForm((f) => ({ ...f, product_id: e.target.value }))} className="h-11 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-sm outline-none focus:border-emerald-500">
            <option value="">{t("land.selectProduct")}</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>{p.title}</option>
            ))}
          </select>
        </div>
        <div className="min-w-0 flex-1">
          <label htmlFor="lp-title" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("land.heroTitle")}</label>
          <input id="lp-title" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} maxLength={120} className="h-11 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-sm outline-none focus:border-emerald-500" />
        </div>
        <div className="min-w-0 flex-1">
          <label htmlFor="lp-slug" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("land.slug")}</label>
          <input id="lp-slug" value={form.slug} onChange={(e) => setForm((f) => ({ ...f, slug: normalizeSlug(e.target.value) }))} maxLength={120} dir="ltr" className="h-11 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-sm outline-none focus:border-emerald-500" />
        </div>
        <button type="submit" className="h-11 shrink-0 rounded-xl bg-emerald-600 px-6 text-sm font-bold text-white hover:bg-emerald-700">
          {t("land.new")}
        </button>
      </form>
      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-red-50 dark:bg-red-950 px-4 py-2.5 text-sm font-medium text-red-700 dark:text-red-400">{error}</p>
      )}

      {pages.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          {t("land.empty")}
        </p>
      ) : (
        <ul className="mt-6 space-y-3">
          {pages.map((p) => (
            <li key={p.id} className="flex items-center gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-extrabold text-slate-900 dark:text-slate-100">{p.title}</span>
                <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400" dir="ltr">/l/{p.slug}</span>
              </span>
              <span className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold ${p.is_published ? "bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400" : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"}`}>
                {p.is_published ? t("land.published") : t("land.draft")}
              </span>
              <Link href={`/seller/landing/${p.id}`} className="shrink-0 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-300 hover:border-emerald-500">
                {t("dash.edit")}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link href="/seller" className="mt-6 inline-block text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">
        ← {t("dash.title")}
      </Link>
    </main>
  );
}

export default function LandingListPage() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
          <Header />
          <LandingList />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
