"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import CollaborationCard from "@/components/CollaborationCard";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { COLLAB_TYPES } from "@/lib/collabValidation";
import { categoryName } from "@/components/CategoriesSection";

const PAGE_SIZE = 24;

function Board() {
  const { lang, t } = useLanguage();
  const router = useRouter();
  const params = useSearchParams();

  const search = (params.get("search") || "").trim();
  const type = COLLAB_TYPES.includes(params.get("type")) ? params.get("type") : "";
  const ptype = params.get("productType") === "digital" || params.get("productType") === "physical" ? params.get("productType") : "";
  const category = (params.get("category") || "").trim();
  const remote = params.get("remote") === "true";
  const sort = params.get("sort") === "expiring" ? "expiring" : "newest";
  const pageNum = Math.max(1, parseInt(params.get("page") || "1", 10) || 1);

  const [box, setBox] = useState(search);
  const [cats, setCats] = useState([]);
  const [drawer, setDrawer] = useState(false);
  const [state, setState] = useState({ status: "loading", items: [], total: 0, catMap: {} });

  const go = (changes, resetPage = true) => {
    const qs = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v === null || v === undefined || v === "") qs.delete(k);
      else qs.set(k, v);
    }
    if (resetPage) qs.delete("page");
    const s = qs.toString();
    router.push(s ? `/collaborations?${s}` : "/collaborations");
    setDrawer(false);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const supabase = getSupabaseClient();
        if (!supabase) return;
        const { data } = await supabase.from("categories").select("id,name_ar,name_fr,name_en,slug").order("created_at");
        if (!cancelled) setCats(data || []);
      } catch {
        // Categories are optional for filtering.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setState({ status: "loading", items: [], total: 0, catMap: {} });
      try {
        const supabase = getSupabaseClient();
        if (!supabase) throw new Error("config");
        // Public discovery: open, unexpired posts only (RLS enforces too).
        let q = supabase
          .from("collaboration_posts")
          .select("id,title,description,collaboration_type,product_type,category_id,budget_min,budget_max,currency,location,remote_allowed,expires_at,created_at", { count: "exact" })
          .eq("status", "open")
          .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`);
        const term = search.replace(/[,()":%]/g, "").trim().slice(0, 80);
        if (term) q = q.or(`title.ilike.%${term}%,description.ilike.%${term}%`);
        if (type) q = q.eq("collaboration_type", type);
        if (ptype) q = q.eq("product_type", ptype);
        if (category) {
          const { data: cat } = await supabase.from("categories").select("id").eq("slug", category).maybeSingle();
          if (!cat) {
            await Promise.resolve();
            if (!cancelled) setState({ status: "ready", items: [], total: 0, catMap: {} });
            return;
          }
          q = q.eq("category_id", cat.id);
        }
        if (remote) q = q.eq("remote_allowed", true);
        if (sort === "expiring") q = q.order("expires_at", { ascending: true, nullsFirst: false });
        else q = q.order("created_at", { ascending: false });
        q = q.range((pageNum - 1) * PAGE_SIZE, pageNum * PAGE_SIZE - 1);
        const { data: items, error, count } = await q;
        if (error) throw error;
        const catIds = [...new Set((items || []).map((p) => p.category_id).filter(Boolean))];
        let catMap = {};
        if (catIds.length > 0) {
          const { data: c } = await supabase.from("categories").select("id,name_ar,name_fr,name_en,slug").in("id", catIds);
          for (const x of c || []) catMap[x.id] = x;
        }
        if (!cancelled) setState({ status: "ready", items: items || [], total: count || 0, catMap });
      } catch {
        if (!cancelled) setState({ status: "error", items: [], total: 0, catMap: {} });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [search, type, ptype, category, remote, sort, pageNum]);

  const totalPages = Math.max(1, Math.ceil(state.total / PAGE_SIZE));
  const pageNumbers = (() => {
    const pages = new Set([1, totalPages, pageNum - 1, pageNum, pageNum + 1]);
    return [...pages].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);
  })();
  const submitSearch = (e) => {
    e.preventDefault();
    go({ search: box.trim() || null });
  };

  const filters = (
    <div className="flex flex-col gap-5">
      <div>
        <h3 className="mb-2 text-sm font-extrabold text-slate-900 dark:text-slate-100">{t("collab.formType")}</h3>
        <ul className="space-y-1">
          <li>
            <button type="button" onClick={() => go({ type: null })} className={`w-full rounded-lg px-3 py-2 text-start text-sm ${!type ? "bg-emerald-50 dark:bg-emerald-950 font-bold text-emerald-800 dark:text-emerald-300" : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"}`}>
              {t("disc.allCategories")}
            </button>
          </li>
          {COLLAB_TYPES.map((ct) => (
            <li key={ct}>
              <button type="button" onClick={() => go({ type: ct })} className={`w-full rounded-lg px-3 py-2 text-start text-sm ${type === ct ? "bg-emerald-50 dark:bg-emerald-950 font-bold text-emerald-800 dark:text-emerald-300" : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"}`}>
                {t(`collab.type.${ct}`)}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h3 className="mb-2 text-sm font-extrabold text-slate-900 dark:text-slate-100">{t("phys.filterType")}</h3>
        <ul className="space-y-1">
          {[
            ["", t("phys.allTypes")],
            ["digital", t("phys.digital")],
            ["physical", t("phys.physical")],
          ].map(([v, label]) => (
            <li key={v || "all"}>
              <button type="button" onClick={() => go({ productType: v || null })} className={`w-full rounded-lg px-3 py-2 text-start text-sm ${(ptype === v || (!ptype && !v)) ? "bg-emerald-50 dark:bg-emerald-950 font-bold text-emerald-800 dark:text-emerald-300" : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"}`}>
                {label}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h3 className="mb-2 text-sm font-extrabold text-slate-900 dark:text-slate-100">{t("disc.category")}</h3>
        <ul className="space-y-1">
          <li>
            <button type="button" onClick={() => go({ category: null })} className={`w-full rounded-lg px-3 py-2 text-start text-sm ${!category ? "bg-emerald-50 dark:bg-emerald-950 font-bold text-emerald-800 dark:text-emerald-300" : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"}`}>
              {t("disc.allCategories")}
            </button>
          </li>
          {cats.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => go({ category: c.slug })} className={`w-full rounded-lg px-3 py-2 text-start text-sm ${category === c.slug ? "bg-emerald-50 dark:bg-emerald-950 font-bold text-emerald-800 dark:text-emerald-300" : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"}`}>
                {categoryName(c, lang)}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
        <input
          type="checkbox"
          checked={remote}
          onChange={(e) => go({ remote: e.target.checked ? "true" : null })}
          className="h-4 w-4 accent-emerald-600"
        />
        {t("collab.remoteOnly")}
      </label>
    </div>
  );

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
      <h1 className="text-center text-2xl font-black tracking-tight text-slate-900 dark:text-slate-100 sm:text-3xl">
        {t("collab.hero")}
      </h1>
      <p className="mx-auto mt-2 max-w-2xl text-center text-sm leading-7 text-slate-500 dark:text-slate-400">
        {t("collab.subtitle")}
      </p>
      <div className="mt-4 text-center">
        <Link href="/collaborations/new" className="inline-block rounded-full bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-emerald-700">
          {t("collab.new")}
        </Link>
      </div>

      <form onSubmit={submitSearch} role="search" className="mx-auto mt-6 flex max-w-2xl items-center gap-2">
        <label htmlFor="collab-search" className="sr-only">{t("collab.searchPh")}</label>
        <div className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 shadow-sm">
          <span aria-hidden="true" className="text-slate-400">⌕</span>
          <input
            id="collab-search"
            key={`s:${search}`}
            value={box}
            onChange={(e) => setBox(e.target.value)}
            placeholder={t("collab.searchPh")}
            className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500"
          />
          {box && (
            <button type="button" onClick={() => { setBox(""); go({ search: null }); }} aria-label={t("disc.clear")} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-sm text-slate-500">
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
        <p className="me-auto text-sm text-slate-500 dark:text-slate-400" aria-live="polite">
          <strong className="text-slate-800 dark:text-slate-200">{state.total}</strong>
        </p>
        <label htmlFor="collab-sort" className="sr-only">{t("disc.sort")}</label>
        <select
          id="collab-sort"
          value={sort}
          onChange={(e) => go({ sort: e.target.value === "expiring" ? "expiring" : null })}
          className="h-10 cursor-pointer rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-medium text-slate-700 dark:text-slate-300 outline-none focus:border-emerald-500"
        >
          <option value="newest">{t("collab.sortNewest")}</option>
          <option value="expiring">{t("collab.sortExpiring")}</option>
        </select>
      </div>

      <div className="mt-6 flex gap-8">
        <aside className="hidden w-60 shrink-0 lg:block" aria-label={t("disc.filters")}>
          {filters}
        </aside>
        <div className="min-w-0 flex-1">
          {state.status === "loading" && (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2" aria-busy="true">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-48 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />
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
              <p className="text-sm font-medium text-slate-600 dark:text-slate-400">{t("collab.noPosts")}</p>
              <Link href="/collaborations/new" className="mt-4 inline-block rounded-full bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-emerald-700">
                {t("collab.new")}
              </Link>
            </div>
          )}
          {state.status === "ready" && state.items.length > 0 && (
            <>
              <div key={`${search}|${type}|${ptype}|${category}|${remote}|${sort}|${pageNum}`} className="anim-fade-in grid grid-cols-1 gap-5 sm:grid-cols-2">
                {state.items.map((p) => (
                  <CollaborationCard key={p.id} post={p} category={state.catMap[p.category_id]} />
                ))}
              </div>
              {totalPages > 1 && (
                <nav aria-label="Pagination" className="mt-8 flex flex-wrap items-center justify-center gap-1.5">
                  <PageBtn disabled={pageNum <= 1} onClick={() => go({ page: pageNum - 1 }, false)} label="‹" />
                  {pageNumbers.map((p) => (
                    <PageBtn key={p} active={p === pageNum} onClick={() => go({ page: p }, false)} label={String(p)} />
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

export default function CollaborationsPage() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
          <Header />
          <Suspense>
            <Board />
          </Suspense>
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
