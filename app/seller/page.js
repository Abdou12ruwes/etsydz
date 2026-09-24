"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ProductForm from "@/components/ProductForm";
import ImageUploader from "@/components/ImageUploader";
import { categoryName } from "@/components/CategoriesSection";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";

function Stat({ label, value }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-sm">
      <p className="text-2xl font-black text-slate-900">{value}</p>
      <p className="mt-1 text-xs font-medium text-slate-500">{label}</p>
    </div>
  );
}


// Completeness required before a product may go public. The external
// checkout URL is always optional (seller may add it later); when present
// it must be https (enforced in the form).
function publishBlocker(p) {
  if (!p.title?.trim()) return "title";
  if (!p.description?.trim()) return "description";
  if (!(Number(p.price) >= 0)) return "price";
  if (!p.currency?.trim()) return "currency";
  if (!p.product_format?.trim()) return "format";
  if (!/^[a-z0-9-]+$/.test(p.slug || "")) return "slug";
  return null;
}

function SellerContent() {
  const { lang, t } = useLanguage();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [phase, setPhase] = useState("loading"); // loading | no-store | ready | error
  const [seller, setSeller] = useState(null);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [analytics, setAnalytics] = useState({});
  const [reviewStats, setReviewStats] = useState({});
  const [engagement, setEngagement] = useState({ reviews: 0, rating: null, downloads: 0 });
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [pendingId, setPendingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState("");
  const [notice, setNotice] = useState("");
  const [pendingTrash, setPendingTrash] = useState(null);
  const [settings, setSettings] = useState({ description: "", website_url: "", logo_url: "", banner_url: "" });
  const [settingsMsg, setSettingsMsg] = useState("");
  const [closeReason, setCloseReason] = useState("");
  const [reopenReason, setReopenReason] = useState("");
  const [confirmClose, setConfirmClose] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push("/login");
      return;
    }
    let cancelled = false;
    (async () => {
      const supabase = getSupabaseClient();
      if (!supabase) {
        await Promise.resolve();
        if (!cancelled) setPhase("error");
        return;
      }
      const { data: sellerRow } = await supabase
        .from("sellers")
        .select("id,store_name,slug,description,website_url,logo_url,banner_url,status,created_at,closed_at,close_reason,reopen_requested")
        .eq("user_id", user.id)
        .maybeSingle();
      if (cancelled) return;
      if (!sellerRow) {
        setSeller(null);
        setPhase("no-store");
        return;
      }
      setSeller(sellerRow);
      setSettings({
        description: sellerRow.description || "",
        website_url: sellerRow.website_url || "",
        logo_url: sellerRow.logo_url || "",
        banner_url: sellerRow.banner_url || "",
      });
      // Active products only: trash/archived live in /seller/trash.
      const [{ data: prods }, { data: cats }] = await Promise.all([
        supabase
          .from("products")
          .select(
            "id,title,slug,description,price,currency,image_url,external_checkout_url,product_format,file_size,tags,category_id,status,created_at,file_path,file_name,file_size_bytes"
          )
          .eq("seller_id", sellerRow.id)
          .is("deleted_at", null)
          .eq("is_archived", false)
          .order("created_at", { ascending: false }),
        supabase.from("categories").select("id,name_ar,name_fr,name_en,slug"),
      ]);
      if (cancelled) return;
      const list = prods || [];
      setProducts(list);
      setCategories(cats || []);
      const ids = list.map((p) => p.id);
      const stats = {};
      await Promise.all(
        list.map(async (p) => {
          const [{ count: v }, { count: c }] = await Promise.all([
            supabase.from("product_views").select("id", { count: "exact", head: true }).eq("product_id", p.id),
            supabase.from("buy_clicks").select("id", { count: "exact", head: true }).eq("product_id", p.id),
          ]);
          stats[p.id] = { views: v || 0, clicks: c || 0 };
        })
      );
      let rmap = {};
      let dTotal = 0;
      if (ids.length > 0) {
        const [{ data: revs }, { data: dls }] = await Promise.all([
          supabase.from("reviews").select("product_id,rating").in("product_id", ids).eq("status", "approved"),
          supabase.from("product_downloads").select("product_id").in("product_id", ids),
        ]);
        for (const r of revs || []) {
          if (!rmap[r.product_id]) rmap[r.product_id] = { n: 0, sum: 0 };
          rmap[r.product_id].n += 1;
          rmap[r.product_id].sum += r.rating;
        }
        dTotal = (dls || []).length;
      }
      if (cancelled) return;
      setAnalytics(stats);
      setReviewStats(rmap);
      const allRatings = Object.values(rmap);
      const rn = allRatings.reduce((s, r) => s + r.n, 0);
      const rs = allRatings.reduce((s, r) => s + r.sum, 0);
      setEngagement({ reviews: rn, rating: rn ? (rs / rn).toFixed(1) : null, downloads: dTotal });
      setPhase("ready");
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user, router]);

  const reloadProducts = async () => {
    const supabase = getSupabaseClient();
    const { data } = await supabase
      .from("products")
      .select(
        "id,title,slug,description,price,currency,image_url,external_checkout_url,product_format,file_size,tags,category_id,status,created_at,file_path,file_name,file_size_bytes"
      )
      .eq("seller_id", seller.id)
      .is("deleted_at", null)
      .eq("is_archived", false)
      .order("created_at", { ascending: false });
    setProducts(data || []);
  };

  const catName = (id) => {
    const c = categories.find((x) => x.id === id);
    return c ? categoryName(c, lang) : "";
  };

  const openAdd = () => {
    setEditing(null);
    setPendingId(crypto.randomUUID());
    setServerError("");
    setNotice("");
    setShowForm(true);
  };

  const openDuplicate = (p) => {
    // Prefill only editable content as a new draft. Never copy id,
    // analytics, reviews, favorites, clicks, downloads or the file.
    const { id, created_at, file_path, file_name, file_size_bytes, ...rest } = p;
    void id;
    void created_at;
    void file_path;
    void file_name;
    void file_size_bytes;
    setEditing({ ...rest, status: "draft" });
    setPendingId(crypto.randomUUID());
    setServerError("");
    setNotice("");
    setShowForm(true);
  };

  const handleSave = async (payload) => {
    setServerError("");
    if (payload.status === "published") {
      const blocked = publishBlocker(payload);
      if (blocked) return setServerError(`${t("dash.publishNeeds")} (${blocked})`);
    }
    setSaving(true);
    try {
      const supabase = getSupabaseClient();
      const row = {
        title: payload.title,
        slug: payload.slug,
        description: payload.description,
        price: payload.price,
        currency: payload.currency,
        image_url: payload.image_url,
        external_checkout_url: payload.external_checkout_url,
        product_format: payload.product_format,
        file_size: payload.file_size,
        tags: payload.tags,
        category_id: payload.category_id,
        status: payload.status,
        file_path: payload.file?.path || null,
        file_name: payload.file?.name || null,
        file_size_bytes: payload.file?.size ?? null,
      };
      if (editing && editing.id) {
        // seller_id pinned in WHERE: owners touch own rows only.
        const { error } = await supabase
          .from("products")
          .update(row)
          .eq("id", editing.id)
          .eq("seller_id", seller.id);
        if (error) {
          if (error.code === "23505") return setServerError(t("dash.duplicateSlug"));
          return setServerError(t("dash.saveFailed"));
        }
      } else {
        // seller_id from the verified record; explicit id for pre-uploaded files.
        const { error } = await supabase.from("products").insert({
          id: pendingId,
          ...row,
          seller_id: seller.id,
        });
        if (error) {
          if (error.code === "23505") return setServerError(t("dash.duplicateSlug"));
          return setServerError(t("dash.saveFailed"));
        }
      }
      await reloadProducts();
      setShowForm(false);
      setEditing(null);
      setPendingId(null);
      setNotice(payload.status === "published" ? t("dash.publishedOk") : t("dash.saved"));
    } catch {
      setServerError(t("dash.saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  const setStatus = async (p, to) => {
    setServerError("");
    if (to === "published") {
      const blocked = publishBlocker(p);
      if (blocked) return setServerError(`${t("dash.publishNeeds")} (${blocked})`);
    }
    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase
        .from("products")
        .update({ status: to })
        .eq("id", p.id)
        .eq("seller_id", seller.id);
      if (error) return setServerError(t("dash.saveFailed"));
      setNotice(to === "published" ? t("dash.publishedOk") : t("dash.unpublishedOk"));
      await reloadProducts();
    } catch {
      setServerError(t("dash.saveFailed"));
    }
  };

  const trashProduct = async (p) => {
    // Trash = timestamp + previous status. Row, file and analytics stay.
    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase
        .from("products")
        .update({ deleted_at: new Date().toISOString(), previous_status: p.status })
        .eq("id", p.id)
        .eq("seller_id", seller.id);
      if (error) return setServerError(t("dash.deleteFailed"));
      setPendingTrash(null);
      setNotice(t("dash.trashedOk"));
      await reloadProducts();
    } catch {
      setServerError(t("dash.deleteFailed"));
    }
  };

  // Best-effort reset of the download allowance for one owned product.
  // Called only when its stored file is deleted/replaced (never on edit).
  const resetDownloadAllowance = async (productId) => {
    try {
      const supabase = getSupabaseClient();
      const { data } = await supabase.auth.getSession();
      const token = data?.session?.access_token;
      if (!token) return;
      await fetch("/api/downloads/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ productId }),
      });
    } catch {
      // Allowance reset is best-effort; file deletion already succeeded.
    }
  };

  const clearPersistedFile = async () => {
    // File deleted from Storage while editing: clear columns immediately so
    // a cancelled form cannot leave a dangling reference. The old download
    // allowance is reset with it (server verifies ownership).
    if (!editing?.id) return;
    try {
      const supabase = getSupabaseClient();
      await supabase
        .from("products")
        .update({ file_path: null, file_name: null, file_size_bytes: null })
        .eq("id", editing.id)
        .eq("seller_id", seller.id);
      await resetDownloadAllowance(editing.id);
    } catch {
      // Non-blocking; save will reconcile.
    }
  };

  const saveSettings = async (e) => {
    e.preventDefault();
    setSettingsMsg("");
    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase
        .from("sellers")
        .update({
          description: settings.description.trim() || null,
          website_url: settings.website_url.trim() || null,
          logo_url: settings.logo_url.trim() || null,
          banner_url: settings.banner_url.trim() || null,
        })
        .eq("id", seller.id)
        .eq("user_id", user.id);
      if (error) return setSettingsMsg(t("dash.saveFailed"));
      setSettingsMsg(t("set.saved"));
      setSeller((s) => ({ ...s, ...settings }));
    } catch {
      setSettingsMsg(t("dash.saveFailed"));
    }
  };

  const closeStore = async () => {
    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase
        .from("sellers")
        .update({ closed_at: new Date().toISOString(), close_reason: closeReason.trim() || null })
        .eq("id", seller.id)
        .eq("user_id", user.id);
      if (error) return setSettingsMsg(t("dash.saveFailed"));
      setConfirmClose(false);
      setCloseReason("");
      setSeller((s) => ({ ...s, closed_at: new Date().toISOString() }));
      setSettingsMsg(t("set.saved"));
    } catch {
      setSettingsMsg(t("dash.saveFailed"));
    }
  };

  const requestReopen = async () => {
    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase
        .from("sellers")
        .update({ reopen_requested: true, reopen_reason: reopenReason.trim() || null })
        .eq("id", seller.id)
        .eq("user_id", user.id);
      if (error) return setSettingsMsg(t("dash.saveFailed"));
      setReopenReason("");
      setSeller((s) => ({ ...s, reopen_requested: true }));
      setSettingsMsg(t("set.reopenSent"));
    } catch {
      setSettingsMsg(t("dash.saveFailed"));
    }
  };

  if (phase === "loading") {
    return (
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-14 text-center sm:px-6">
        <p className="text-sm text-slate-500">{t("dash.loading")}</p>
      </main>
    );
  }

  if (phase === "no-store") {
    return (
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-14 text-center sm:px-6">
        <p className="rounded-2xl border border-slate-200 bg-white p-6 text-sm font-medium text-slate-700 shadow-sm">
          {t("dash.noStore")}
        </p>
        <Link
          href="/sell"
          className="mt-5 inline-block rounded-full bg-emerald-600 px-7 py-3 text-sm font-bold text-white hover:bg-emerald-700"
        >
          {t("dash.createStore")}
        </Link>
      </main>
    );
  }

  if (phase === "error" || !seller) {
    return (
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-14 text-center sm:px-6">
        <p className="text-sm text-slate-500">{t("dash.loading")}</p>
      </main>
    );
  }

  const approved = seller.status === "approved" && !seller.closed_at;
  const published = products.filter((p) => p.status === "published").length;
  const drafts = products.filter((p) => p.status === "draft").length;
  const totalViews = Object.values(analytics).reduce((s, a) => s + a.views, 0);
  const totalClicks = Object.values(analytics).reduce((s, a) => s + a.clicks, 0);

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-black text-slate-900 sm:text-3xl">{t("dash.title")}</h1>
        <span className="ms-auto flex gap-2">
          <Link href="/seller/analytics" className="rounded-full border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:border-emerald-500">
            {t("dash.analytics")}
          </Link>
          <Link href="/seller/trash" className="rounded-full border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:border-emerald-500">
            {t("dash.trash")}
          </Link>
          <Link href="/seller/notifications" className="rounded-full border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:border-emerald-500">
            {t("nt.title")}
          </Link>
          <Link href="/messages" className="rounded-full border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:border-emerald-500">
            {t("nav.messages")}
          </Link>
          <Link href="/seller/landing" className="rounded-full border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:border-emerald-500">
            {t("land.title")}
          </Link>
          <Link href="/seller/orders" className="rounded-full border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:border-emerald-500">
            {t("land.orders")}
          </Link>
          <Link href="/seller/complaints" className="rounded-full border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:border-emerald-500">
            {t("cmp.title")}
          </Link>
        </span>
      </div>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" aria-label={t("dash.storeInfo")}>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-extrabold text-slate-900">{seller.store_name}</h2>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">
            /{seller.slug} · {t(`sell.status.${seller.status}`)}
            {seller.closed_at && ` · ${t("set.closed")}`}
          </span>
        </div>
        {seller.description && (
          <p className="mt-2 text-sm leading-6 text-slate-500">{seller.description}</p>
        )}
        {!approved && (
          <p role="note" className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
            {seller.status === "pending" ? t("dash.pendingNotice") : t("dash.notApprovedNotice")}
          </p>
        )}
      </section>

      <section className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="stats">
        <Stat label={t("dash.statProducts")} value={products.length} />
        <Stat label={t("dash.statPublished")} value={published} />
        <Stat label={t("dash.statViews")} value={totalViews} />
        <Stat label={t("dash.statClicks")} value={totalClicks} />
        <Stat label={t("dash.statReviews")} value={engagement.reviews} />
        <Stat label={t("dash.statRating")} value={engagement.rating || "–"} />
        <Stat label={t("dash.statDownloads")} value={engagement.downloads} />
        <Stat label={t("dash.statDrafts")} value={drafts} />
      </section>

      {notice && (
        <p role="status" className="mt-6 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {notice}
        </p>
      )}
      {serverError && !showForm && (
        <p role="alert" className="mt-6 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {serverError}
        </p>
      )}

      <section className="mt-8" aria-labelledby="my-products">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="my-products" className="text-lg font-extrabold text-slate-900">
            {t("dash.myProducts")}
          </h2>
          {!showForm && (
            <button
              type="button"
              onClick={openAdd}
              className="h-10 rounded-full bg-emerald-600 px-5 text-sm font-bold text-white hover:bg-emerald-700"
            >
              {t("dash.addProduct")}
            </button>
          )}
        </div>

        {showForm && (
          <div className="mb-6">
            <ProductForm
              key={editing?.id || pendingId || "new"}
              initial={editing}
              categories={categories}
              forceDraft={!approved}
              allowPublish={approved}
              saving={saving}
              serverError={serverError}
              onSave={handleSave}
              onCancel={() => {
                setShowForm(false);
                setEditing(null);
                setPendingId(null);
                setServerError("");
              }}
              sellerId={seller.id}
              productId={editing?.id || pendingId}
              onPersistedFileRemoved={clearPersistedFile}
            />
          </div>
        )}

        {products.length === 0 && !showForm && (
          <p className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-500">
            {t("dash.noProducts")}
          </p>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          {products.map((p) => {
            const a = analytics[p.id] || { views: 0, clicks: 0 };
            const rs = reviewStats[p.id];
            return (
              <article key={p.id} className="flex gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={p.image_url || "/window.svg"}
                  alt={p.title}
                  loading="lazy"
                  className="h-20 w-20 shrink-0 rounded-xl bg-slate-100 object-cover"
                />
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-sm font-bold text-slate-900">{p.title}</h3>
                  <p className="mt-0.5 text-sm font-extrabold text-emerald-700">
                    {Number(p.price).toLocaleString()} {p.currency}
                    {p.product_format && (
                      <span className="ms-2 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500">
                        {p.product_format}
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {t(`prod.status.${p.status}`)}
                    {catName(p.category_id) && ` · ${catName(p.category_id)}`} ·{" "}
                    {new Date(p.created_at).toLocaleDateString()} · {a.views}{" "}
                    {t("dash.views")} · {a.clicks} {t("dash.clicks")}
                    {rs && ` · ★ ${(rs.sum / rs.n).toFixed(1)} (${rs.n} ${t("rev.count")})`}
                  </p>
                  {pendingTrash === p.id ? (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-red-700">
                        {t("dash.confirmDelete")}
                      </span>
                      <button
                        type="button"
                        onClick={() => trashProduct(p)}
                        className="h-8 rounded-lg bg-red-600 px-3 text-xs font-bold text-white hover:bg-red-700"
                      >
                        {t("dash.confirmYes")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingTrash(null)}
                        className="h-8 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600"
                      >
                        {t("dash.confirmNo")}
                      </button>
                    </div>
                  ) : (
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(p);
                          setPendingId(null);
                          setServerError("");
                          setNotice("");
                          setShowForm(true);
                        }}
                        className="h-8 rounded-lg border border-slate-200 px-3 text-xs font-bold text-slate-700 hover:border-emerald-500 hover:text-emerald-700"
                      >
                        {t("dash.edit")}
                      </button>
                      <a
                        href={`/seller/products/${p.id}/preview`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex h-8 items-center rounded-lg border border-slate-200 px-3 text-xs font-bold text-slate-700 hover:border-emerald-500 hover:text-emerald-700"
                      >
                        {t("dash.preview")}
                      </a>
                      <button
                        type="button"
                        onClick={() => openDuplicate(p)}
                        className="h-8 rounded-lg border border-slate-200 px-3 text-xs font-bold text-slate-700 hover:border-emerald-500 hover:text-emerald-700"
                      >
                        {t("dash.duplicate")}
                      </button>
                      {p.status === "published" ? (
                        <button
                          type="button"
                          onClick={() => setStatus(p, "draft")}
                          className="h-8 rounded-lg border border-amber-400 px-3 text-xs font-bold text-amber-700 hover:bg-amber-50"
                        >
                          {t("dash.unpublish")}
                        </button>
                      ) : (
                        approved && (
                          <button
                            type="button"
                            onClick={() => setStatus(p, "published")}
                            className="h-8 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700"
                          >
                            {t("dash.publish")}
                          </button>
                        )
                      )}
                      <button
                        type="button"
                        onClick={() => setPendingTrash(p.id)}
                        className="h-8 rounded-lg border border-slate-200 px-3 text-xs font-bold text-red-600 hover:border-red-400"
                      >
                        {t("dash.delete")}
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="mt-10 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" aria-labelledby="store-settings">
        <h2 id="store-settings" className="text-lg font-extrabold text-slate-900">
          {t("dash.settings")}
        </h2>
        <form onSubmit={saveSettings} className="mt-4 flex flex-col gap-4">
          <div>
            <label htmlFor="set-desc" className="mb-1.5 block text-sm font-semibold text-slate-700">
              {t("sell.description")}
            </label>
            <textarea
              id="set-desc"
              value={settings.description}
              onChange={(e) => setSettings((s) => ({ ...s, description: e.target.value }))}
              rows={3}
              maxLength={500}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-emerald-500 focus:bg-white"
            />
          </div>
          <div>
            <label htmlFor="set-website" className="mb-1.5 block text-sm font-semibold text-slate-700">
              {t("sell.website")}
            </label>
            <input
              id="set-website"
              type="url"
              value={settings.website_url}
              onChange={(e) => setSettings((s) => ({ ...s, website_url: e.target.value }))}
              placeholder="https://"
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm outline-none focus:border-emerald-500 focus:bg-white"
              dir="ltr"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <span className="mb-1.5 block text-sm font-semibold text-slate-700">{t("sell.logo")}</span>
              <ImageUploader
                sellerId={seller.id}
                value={settings.logo_url}
                onChange={(url) => setSettings((s) => ({ ...s, logo_url: url }))}
              />
              <input
                value={settings.logo_url}
                onChange={(e) => setSettings((s) => ({ ...s, logo_url: e.target.value }))}
                placeholder="https://"
                className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm outline-none focus:border-emerald-500 focus:bg-white"
                dir="ltr"
                aria-label={t("sell.logo")}
              />
            </div>
            <div>
              <span className="mb-1.5 block text-sm font-semibold text-slate-700">{t("sell.banner")}</span>
              <ImageUploader
                sellerId={seller.id}
                value={settings.banner_url}
                onChange={(url) => setSettings((s) => ({ ...s, banner_url: url }))}
              />
              <input
                value={settings.banner_url}
                onChange={(e) => setSettings((s) => ({ ...s, banner_url: e.target.value }))}
                placeholder="https://"
                className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm outline-none focus:border-emerald-500 focus:bg-white"
                dir="ltr"
                aria-label={t("sell.banner")}
              />
            </div>
          </div>
          {settingsMsg && (
            <p role="status" className="rounded-xl bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800">
              {settingsMsg}
            </p>
          )}
          <div>
            <button
              type="submit"
              className="h-11 rounded-xl bg-emerald-600 px-6 text-sm font-bold text-white hover:bg-emerald-700"
            >
              {t("set.save")}
            </button>
          </div>
        </form>

        <div className="mt-6 border-t border-slate-100 pt-6">
          {!seller.closed_at ? (
            confirmClose ? (
              <div className="flex flex-col gap-3">
                <p className="text-sm font-semibold text-red-700">{t("set.confirmClose")}</p>
                <input
                  value={closeReason}
                  onChange={(e) => setCloseReason(e.target.value)}
                  placeholder={t("set.closeReason")}
                  maxLength={300}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm outline-none focus:border-emerald-500 focus:bg-white"
                />
                <div className="flex gap-2">
                  <button type="button" onClick={closeStore} className="h-10 rounded-xl bg-red-600 px-5 text-sm font-bold text-white hover:bg-red-700">
                    {t("set.closeStore")}
                  </button>
                  <button type="button" onClick={() => setConfirmClose(false)} className="h-10 rounded-xl border border-slate-200 px-5 text-sm font-semibold text-slate-600">
                    {t("dash.cancel")}
                  </button>
                </div>
              </div>
            ) : (
              <button type="button" onClick={() => setConfirmClose(true)} className="h-10 rounded-xl border border-red-300 px-5 text-sm font-bold text-red-600 hover:bg-red-50">
                {t("set.closeStore")}
              </button>
            )
          ) : seller.reopen_requested ? (
            <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
              {t("set.reopenPending")}
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              <p className="rounded-xl bg-slate-100 px-4 py-3 text-sm font-medium text-slate-600">
                {t("set.closedNote")}
              </p>
              <input
                value={reopenReason}
                onChange={(e) => setReopenReason(e.target.value)}
                placeholder={t("set.reopenReason")}
                maxLength={300}
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm outline-none focus:border-emerald-500 focus:bg-white"
              />
              <div>
                <button type="button" onClick={requestReopen} className="h-10 rounded-xl bg-emerald-600 px-5 text-sm font-bold text-white hover:bg-emerald-700">
                  {t("set.reopen")}
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

export default function SellerPage() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-white">
          <Header />
          <SellerContent />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
