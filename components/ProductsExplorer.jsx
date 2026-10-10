"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ProductCard from "@/components/ProductCard";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { categoryName } from "@/components/CategoriesSection";
import { categoriesFor } from "@/lib/categories";
import { loadRatings } from "@/lib/ratings";

const PAGE_SIZE = 24;
const SORTS = ["newest", "oldest", "price_asc", "price_desc"];

// Strip characters that would break PostgREST's or() syntax.
function sanitizeTerm(s) {
  return s.replace(/[,()":%]/g, "").trim().slice(0, 80);
}

function parsePrice(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

function Explorer() {
  const { lang, t } = useLanguage();
  const router = useRouter();
  const params = useSearchParams();

  const search = (params.get("search") || "").trim();
  const categorySlug = (params.get("category") || "").trim();
  const format = (params.get("format") || "").trim();
  const sort = SORTS.includes(params.get("sort")) ? params.get("sort") : "newest";
  const min = parsePrice(params.get("min"));
  const maxRaw = parsePrice(params.get("max"));
  const max = maxRaw !== null && min !== null && maxRaw < min ? null : maxRaw;
  const pageNum = Math.max(1, parseInt(params.get("page") || "1", 10) || 1);
  const typeParam = params.get("type");
  const prodType = typeParam === "digital" || typeParam === "physical" ? typeParam : "";

  // Input boxes are keyed by the URL value so external changes (chips,
  // clear-filters, back/forward) reset them without sync effects.
  const [box, setBox] = useState(search);
  const [minBox, setMinBox] = useState(params.get("min") || "");
  const [maxBox, setMaxBox] = useState(params.get("max") || "");
  const [drawer, setDrawer] = useState(false);
  const [cats, setCats] = useState([]);
  const [formats, setFormats] = useState([]);
  const [state, setState] = useState({ status: "loading", items: [], stores: {}, total: 0 });

  const go = (changes, resetPage = true) => {
    const qs = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v === null || v === undefined || v === "") qs.delete(k);
      else qs.set(k, v);
    }
    if (resetPage) qs.delete("page");
    const s = qs.toString();
    router.push(s ? `/products?${s}` : "/products");
    setDrawer(false);
  };

  // Filter metadata: categories + real format values from published products.
  // Narrow columns only, loaded once per mount (not per keystroke).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const supabase = getSupabaseClient();
        if (!supabase) return;
        const [{ data: c }, { data: f }] = await Promise.all([
          supabase.from("categories").select("id,name_ar,name_fr,name_en,slug").order("created_at"),
          supabase.from("products").select("product_format").eq("status", "published").is("deleted_at", null).eq("is_archived", false).limit(500),
        ]);
        if (cancelled) return;
        setCats(c || []);
        setFormats([...new Set((f || []).map((r) => r.product_format).filter(Boolean))].sort());
      } catch {
        // Filters degrade to search-only on error.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Main discovery query: everything happens in the database.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setState({ status: "loading", items: [], stores: {}, total: 0 });
      try {
        const supabase = getSupabaseClient();
        if (!supabase) throw new Error("Supabase not configured");

        let categoryId = null;
        if (categorySlug) {
          const { data: cat } = await supabase
            .from("categories")
            .select("id")
            .eq("slug", categorySlug)
            .maybeSingle();
          if (!cat) {
            await Promise.resolve();
            if (!cancelled) setState({ status: "ready", items: [], stores: {}, total: 0 });
            return;
          }
          categoryId = cat.id;
        }

        let sellerIds = [];
        const term = sanitizeTerm(search);
        if (term) {
          const { data: matched } = await supabase
            .from("public_sellers")
            .select("id")
            .ilike("store_name", `%${term}%`)
            .eq("status", "approved")
            .is("closed_at", null)
            .limit(20);
          sellerIds = (matched || []).map((s) => s.id);
        }

        // Public visibility is enforced in the database: published and active
        // products here; store eligibility (approved open stores) comes from
        // the public_sellers view below, since base-table seller rows are no
        // longer publicly readable (M-1: no seller->user linkage exposure).
        let q = supabase
          .from("products")
          .select(
            "id,title,slug,price,currency,image_url,product_format,seller_id,external_checkout_url,created_at,product_type,discount_price,stock_quantity",
            { count: "exact" }
          )
          .eq("status", "published")
          .is("deleted_at", null)
          .eq("is_archived", false);
        if (categoryId) q = q.eq("category_id", categoryId);
        if (prodType === "digital" || prodType === "physical") q = q.eq("product_type", prodType);
        if (min !== null) q = q.gte("price", min);
        if (max !== null) q = q.lte("price", max);
        if (format) q = q.eq("product_format", format);
        if (term) {
          const ors = [`title.ilike.%${term}%`, `description.ilike.%${term}%`];
          for (const id of sellerIds) ors.push(`seller_id.eq.${id}`);
          q = q.or(ors.join(","));
        }
        if (sort === "oldest") q = q.order("created_at", { ascending: true });
        else if (sort === "price_asc") q = q.order("price", { ascending: true });
        else if (sort === "price_desc") q = q.order("price", { ascending: false });
        else q = q.order("created_at", { ascending: false });
        q = q.range((pageNum - 1) * PAGE_SIZE, pageNum * PAGE_SIZE - 1);

        const { data: items, error, count } = await q;
        if (error) throw error;
        // Store names + eligibility via the public-safe view (approved open
        // stores only); products whose store is absent stay hidden.
        const pids = [...new Set((items || []).map((p) => p.seller_id).filter(Boolean))];
        const stores = {};
        if (pids.length > 0) {
          const { data: snames } = await supabase.from("public_sellers").select("id,store_name").in("id", pids);
          for (const s of snames || []) stores[s.id] = s.store_name;
        }
        const visible = (items || []).filter((p) => stores[p.seller_id]);
        const ratings = await loadRatings(supabase, visible.map((p) => p.id));
        if (!cancelled)
          setState({ status: "ready", items: visible, stores, ratings, total: count || 0 });
      } catch {
        if (!cancelled) setState({ status: "error", items: [], stores: {}, total: 0 });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [search, categorySlug, min, max, format, sort, pageNum, prodType]);

  const totalPages = Math.max(1, Math.ceil(state.total / PAGE_SIZE));  const catLabel = categorySlug
    ? (cats.find((c) => c.slug === categorySlug)?.[lang === "ar" ? "name_ar" : lang === "fr" ? "name_fr" : "name_en"] || categorySlug)
    : "";
  const hasFilters = Boolean(search || categorySlug || params.get("min") || params.get("max") || format || prodType);

  const submitSearch = (e) => {
    e.preventDefault();
    go({ search: box.trim() || null });
  };
  const submitPrice = (e) => {
    e.preventDefault();
    go({ min: minBox.trim() || null, max: maxBox.trim() || null });
  };

  const pageNumbers = (() => {
    const pages = new Set([1, totalPages, pageNum - 1, pageNum, pageNum + 1]);
    return [...pages].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);
  })();

  const filters = (
    <div className="flex flex-col gap-6">
      <div>
        <h3 className="mb-2 text-sm font-extrabold text-slate-900 dark:text-slate-100">{t("phys.filterType")}</h3>
        <ul className="space-y-1">
          {["", "digital", "physical"].map((tp) => (
            <li key={tp || "all"}>
              <button
                type="button"
                onClick={() => go({ type: tp || null })}
                className={`w-full rounded-lg px-3 py-2 text-start text-sm ${prodType === tp || (!prodType && !tp) ? "bg-emerald-50 dark:bg-emerald-950 font-bold text-emerald-800 dark:text-emerald-300" : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"}`}
              >
                {!tp ? t("phys.allTypes") : t(tp === "digital" ? "phys.digital" : "phys.physical")}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h3 className="mb-2 text-sm font-extrabold text-slate-900 dark:text-slate-100">{t("disc.category")}</h3>
        <ul className="space-y-1">
          <li>
            <button
              type="button"
              onClick={() => go({ category: null })}
              className={`w-full rounded-lg px-3 py-2 text-start text-sm ${!categorySlug ? "bg-emerald-50 dark:bg-emerald-950 font-bold text-emerald-800 dark:text-emerald-300" : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"}`}
            >
              {t("disc.allCategories")}
            </button>
          </li>
          {(prodType ? categoriesFor(cats, prodType) : cats).map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => go({ category: c.slug })}
                className={`w-full rounded-lg px-3 py-2 text-start text-sm ${categorySlug === c.slug ? "bg-emerald-50 dark:bg-emerald-950 font-bold text-emerald-800 dark:text-emerald-300" : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"}`}
              >
                {categoryName(c, lang)}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <form onSubmit={submitPrice}>
        <h3 className="mb-2 text-sm font-extrabold text-slate-900 dark:text-slate-100">{t("disc.price")}</h3>
        <div className="flex items-center gap-2">
          <label htmlFor="f-min" className="sr-only">{t("disc.minPrice")}</label>
          <input
            id="f-min"
            key={`min:${params.get("min") || ""}`}
            inputMode="decimal"
            value={minBox}
            onChange={(e) => setMinBox(e.target.value.replace(/[^0-9.]/g, ""))}
            placeholder={t("disc.minPrice")}
            className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-sm outline-none focus:border-emerald-500"
          />
          <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">–</span>
          <label htmlFor="f-max" className="sr-only">{t("disc.maxPrice")}</label>
          <input
            id="f-max"
            key={`max:${params.get("max") || ""}`}
            inputMode="decimal"
            value={maxBox}
            onChange={(e) => setMaxBox(e.target.value.replace(/[^0-9.]/g, ""))}
            placeholder={t("disc.maxPrice")}
            className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-sm outline-none focus:border-emerald-500"
          />
          <button type="submit" aria-label="OK" className="h-10 shrink-0 rounded-xl bg-slate-900 px-3 text-sm font-bold text-white dark:bg-slate-100 dark:text-slate-900">
            ✓
          </button>
        </div>
      </form>
      {formats.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-extrabold text-slate-900 dark:text-slate-100">{t("disc.format")}</h3>
          <ul className="space-y-1">
            <li>
              <button
                type="button"
                onClick={() => go({ format: null })}
                className={`w-full rounded-lg px-3 py-2 text-start text-sm ${!format ? "bg-emerald-50 dark:bg-emerald-950 font-bold text-emerald-800 dark:text-emerald-300" : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"}`}
              >
                {t("disc.allFormats")}
              </button>
            </li>
            {formats.map((f) => (
              <li key={f}>
                <button
                  type="button"
                  onClick={() => go({ format: f })}
                  className={`w-full rounded-lg px-3 py-2 text-start text-sm ${format === f ? "bg-emerald-50 dark:bg-emerald-950 font-bold text-emerald-800 dark:text-emerald-300" : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"}`}
                >
                  {f}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
      <form onSubmit={submitSearch} role="search" className="mx-auto flex max-w-2xl items-center gap-2">
        <label htmlFor="disc-search" className="sr-only">{t("disc.searchLabel")}</label>
        <div className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 shadow-sm focus-within:border-emerald-500">
          <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">⌕</span>
          <input
            id="disc-search"
            key={`s:${search}`}
            value={box}
            onChange={(e) => setBox(e.target.value)}
            placeholder={t("disc.searchPh")}
            className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500"
          />
          {box && (
            <button
              type="button"
              onClick={() => {
                setBox("");
                go({ search: null });
              }}
              aria-label={t("disc.clear")}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-sm text-slate-500 dark:text-slate-400 hover:bg-slate-200"
            >
              ✕
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => setDrawer(true)}
          className="h-12 shrink-0 rounded-full border border-slate-200 dark:border-slate-700 px-4 text-sm font-bold text-slate-700 dark:text-slate-300 lg:hidden"
        >
          {t("disc.filters")}
        </button>
      </form>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <div className="flex rounded-full border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900" role="group" aria-label={t("phys.filterType")}>
          {[
            { value: "", label: t("phys.allTypes") },
            { value: "digital", label: t("phys.digital") },
            { value: "physical", label: t("phys.physical") },
          ].map((opt) => {
            const active = prodType === opt.value || (!prodType && opt.value === "");
            return (
              <button
                key={opt.value || "all"}
                type="button"
                onClick={() => go({ type: opt.value || null })}
                aria-pressed={active}
                className={`h-9 rounded-full px-4 text-sm font-bold transition-colors sm:px-5 ${
                  active
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "text-slate-600 hover:text-emerald-700 dark:text-slate-400 dark:hover:text-emerald-400"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        <p className="ms-auto text-sm text-slate-500 dark:text-slate-400" aria-live="polite">
          {search ? (
            <>{t("disc.searchFor")} “{search}” · </>
          ) : null}
          <strong className="text-slate-800 dark:text-slate-200">{state.total}</strong> {t("disc.results")}
        </p>
        <label htmlFor="disc-sort" className="sr-only">{t("disc.sort")}</label>
        <select
          id="disc-sort"
          value={sort}
          onChange={(e) => go({ sort: e.target.value })}
          className="h-10 cursor-pointer rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-medium text-slate-700 dark:text-slate-300 outline-none focus:border-emerald-500"
        >
          {SORTS.map((s) => (
            <option key={s} value={s}>{t(`disc.sort.${s}`)}</option>
          ))}
        </select>
      </div>

      {(search || categorySlug || min !== null || max !== null || format || prodType) && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {search && (
            <Chip label={`“${search}”`} onRemove={() => { setBox(""); go({ search: null }); }} />
          )}
          {categorySlug && <Chip label={catLabel} onRemove={() => go({ category: null })} />}
          {(min !== null || max !== null) && (
            <Chip label={`${min ?? 0} – ${max ?? "∞"}`} onRemove={() => { setMinBox(""); setMaxBox(""); go({ min: null, max: null }); }} />
          )}
          {format && <Chip label={format} onRemove={() => go({ format: null })} />}
          {prodType && (
            <Chip
              label={t(prodType === "digital" ? "phys.digital" : "phys.physical")}
              onRemove={() => go({ type: null })}
            />
          )}
          {hasFilters && (
            <button type="button" onClick={() => { setBox(""); setMinBox(""); setMaxBox(""); router.push("/products"); }} className="h-8 rounded-full px-3 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950">
              {t("disc.clearFilters")}
            </button>
          )}
        </div>
      )}

      <div className="mt-6 flex gap-8">
        <aside className="hidden w-60 shrink-0 lg:block" aria-label={t("disc.filters")}>
          {filters}
        </aside>

        <div className="min-w-0 flex-1">
          {state.status === "loading" && (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3" aria-busy="true">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="h-72 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />
              ))}
            </div>
          )}
          {state.status === "error" && (
            <div className="mx-auto max-w-md rounded-2xl border border-red-200 bg-red-50 dark:bg-red-950 p-6 text-center">
              <p className="text-sm font-medium text-red-700 dark:text-red-400">{t("products.error")}</p>
              <button type="button" onClick={() => window.location.reload()} className="mt-3 rounded-full bg-red-600 px-5 py-2 text-sm font-bold text-white">
                {t("common.retry")}
              </button>
            </div>
          )}
          {state.status === "ready" && state.items.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 p-10 text-center">
              <p aria-hidden="true" className="text-3xl">{prodType === "physical" ? "▤" : prodType === "digital" ? "▣" : "◌"}</p>
              <p className="mt-3 text-sm font-medium text-slate-600 dark:text-slate-400">
                {prodType === "physical" ? t("disc.emptyPhysical") : prodType === "digital" ? t("disc.emptyDigital") : t("disc.empty")}
              </p>
              <div className="mt-4 flex justify-center gap-2">
                <button type="button" onClick={() => { setBox(""); setMinBox(""); setMaxBox(""); router.push("/products"); }} className="rounded-full bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700">
                  {t("disc.clearFilters")}
                </button>
                <button type="button" onClick={() => { setBox(""); setMinBox(""); setMaxBox(""); router.push("/products"); }} className="rounded-full border border-slate-300 dark:border-slate-600 px-5 py-2.5 text-sm font-bold text-slate-700 dark:text-slate-300">
                  {t("disc.viewAll")}
                </button>
              </div>
            </div>
          )}
          {state.status === "ready" && state.items.length > 0 && (
            <>
              <div
                key={`${search}|${categorySlug}|${min ?? ""}|${max ?? ""}|${format}|${sort}|${pageNum}`}
                className="anim-fade-in grid grid-cols-2 gap-4 sm:grid-cols-3"
              >
                {state.items.map((p) => (
                  <ProductCard key={p.id} product={p} storeName={state.stores[p.seller_id]} rating={state.ratings?.[p.id]} />
                ))}
              </div>
              {totalPages > 1 && (
                <nav aria-label="Pagination" className="mt-8 flex flex-wrap items-center justify-center gap-1.5">
                  <PageBtn disabled={pageNum <= 1} onClick={() => go({ page: pageNum - 1 }, false)} label="‹" />
                  {pageNumbers.map((p, i, arr) => (
                    <span key={p} className="flex items-center gap-1.5">
                      {i > 0 && p - arr[i - 1] > 1 && <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">…</span>}
                      <PageBtn active={p === pageNum} onClick={() => go({ page: p }, false)} label={String(p)} />
                    </span>
                  ))}
                  <PageBtn disabled={pageNum >= totalPages} onClick={() => go({ page: pageNum + 1 }, false)} label="›" />
                </nav>
              )}
            </>
          )}
        </div>
      </div>

      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label={t("disc.filters")}>
          <div className="anim-fade-in absolute inset-0 bg-slate-950/50" onClick={() => setDrawer(false)} aria-hidden="true" />
          <div className="anim-fade-up absolute bottom-0 start-0 end-0 max-h-[85vh] overflow-y-auto rounded-t-3xl bg-white dark:bg-slate-900 p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">{t("disc.filters")}</h2>
              <button type="button" onClick={() => setDrawer(false)} className="h-10 rounded-full bg-slate-900 px-5 text-sm font-bold text-white dark:bg-slate-100 dark:text-slate-900">
                {t("disc.close")}
              </button>
            </div>
            {filters}
          </div>
        </div>
      )}
    </main>
  );
}

function Chip({ label, onRemove }) {
  return (
    <span className="flex h-8 items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950 ps-3 pe-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300">
      {label}
      <button
        type="button"
        onClick={onRemove}
        aria-label="✕"
        className="flex h-5 w-5 items-center justify-center rounded-full text-xs hover:bg-emerald-100 dark:hover:bg-emerald-900"
      >
        ✕
      </button>
    </span>
  );
}

function PageBtn({ label, onClick, disabled, active }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-current={active ? "page" : undefined}
      className={`h-9 min-w-9 rounded-full px-2 text-sm font-bold transition-colors disabled:opacity-40 ${
        active ? "bg-emerald-600 text-white" : "border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-emerald-500"
      }`}
    >
      {label}
    </button>
  );
}

export default function ProductsPage() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
          <Header />
          <Suspense>
            <Explorer />
          </Suspense>
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
