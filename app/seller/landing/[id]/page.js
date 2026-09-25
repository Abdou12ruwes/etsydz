"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ImageUploader from "@/components/ImageUploader";
import { isValidPixelId } from "@/components/MetaPixel";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";

const ORDER_FIELD_KEYS = ["email", "address", "city", "note"];

function Editor({ landingId }) {
  const { t } = useLanguage();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [phase, setPhase] = useState("loading");
  const [sellerId, setSellerId] = useState(null);
  const [form, setForm] = useState(null);
  const [galleryUrl, setGalleryUrl] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [stats, setStats] = useState({ views: 0, clicks: 0 });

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
      const { data: lp } = await supabase.from("landing_pages").select("*").eq("id", landingId).eq("seller_id", seller.id).maybeSingle();
      if (cancelled) return;
      if (!lp) {
        setPhase("denied");
        return;
      }
      setForm({
        title: lp.title || "",
        slug: lp.slug || "",
        description: lp.description || "",
        hero_image: lp.hero_image || "",
        gallery: lp.gallery || [],
        cta_text: lp.cta_text || "",
        orderFields: { email: true, address: true, city: true, note: true, ...(lp.order_fields || {}) },
        pixel: lp.meta_pixel_id || "",
        is_published: lp.is_published,
      });
      const [{ count: v }, { count: o }] = await Promise.all([
        supabase.from("landing_page_events").select("id", { count: "exact", head: true }).eq("landing_page_id", landingId).eq("event", "view"),
        supabase.from("orders").select("id", { count: "exact", head: true }).eq("landing_page_id", landingId),
      ]);
      if (!cancelled) {
        setStats({ views: v || 0, clicks: o || 0 });
        setPhase("ready");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user, router, landingId]);

  const set = (key) => (e) => {
    const v = e.target.value;
    setForm((f) => ({ ...f, [key]: v }));
  };

  const save = async (publish) => {
    setError("");
    setNotice("");
    const slug = form.slug.trim().toLowerCase();
    if (!/^[a-z0-9-]+$/.test(slug)) return setError(t("land.slugInvalid"));
    if (!form.title.trim()) return setError(t("prod.titleRequired"));
    if (form.pixel.trim() && !isValidPixelId(form.pixel.trim())) return setError(t("land.pixelInvalid"));
    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase
        .from("landing_pages")
        .update({
          title: form.title.trim(),
          slug,
          description: form.description.trim() || null,
          hero_image: form.hero_image.trim() || null,
          gallery: form.gallery,
          cta_text: form.cta_text.trim() || null,
          order_fields: form.orderFields,
          meta_pixel_id: form.pixel.trim() || null,
          is_published: publish,
        })
        .eq("id", landingId)
        .eq("seller_id", sellerId);
      if (error) {
        if (error.code === "23505") return setError(t("land.duplicate"));
        return setError(t("land.saveFailed"));
      }
      setForm((f) => ({ ...f, slug, is_published: publish }));
      setNotice(t("land.saved"));
    } catch {
      setError(t("land.saveFailed"));
    }
  };

  const remove = async () => {
    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase.from("landing_pages").delete().eq("id", landingId).eq("seller_id", sellerId);
      if (error) return setError(t("land.saveFailed"));
      router.push("/seller/landing");
    } catch {
      setError(t("land.saveFailed"));
    }
  };

  if (phase === "loading") {
    return (
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-14 text-center sm:px-6">
        <p className="text-sm text-slate-500 dark:text-slate-400">{t("dash.loading")}</p>
      </main>
    );
  }
  if (phase === "no-store" || phase === "denied") {
    return (
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-14 text-center sm:px-6">
        <p className="text-sm text-slate-500 dark:text-slate-400">{t("pd.notFound")}</p>
        <Link href="/seller/landing" className="mt-5 inline-block rounded-full bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white">
          {t("land.title")}
        </Link>
      </main>
    );
  }

  const inputCls = "h-11 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-sm outline-none focus:border-emerald-500 focus:bg-white";

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-black text-slate-900 dark:text-slate-100">{t("land.edit")}</h1>
        <span className={`rounded-full px-3 py-1 text-[11px] font-bold ${form.is_published ? "bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400" : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"}`}>
          {form.is_published ? t("land.published") : t("land.draft")}
        </span>
        <span className="ms-auto text-xs text-slate-500 dark:text-slate-400">{t("land.views")}: {stats.views} · {t("land.orders")}: {stats.clicks}</span>
      </div>

      <div className="mt-6 flex flex-col gap-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-sm">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300" htmlFor="le-title">{t("land.heroTitle")}</label>
            <input id="le-title" value={form.title} onChange={set("title")} maxLength={120} className={inputCls} />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300" htmlFor="le-slug">{t("land.slug")}</label>
            <input id="le-slug" value={form.slug} onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "") }))} maxLength={120} dir="ltr" className={inputCls} />
          </div>
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300" htmlFor="le-desc">{t("land.heroDesc")}</label>
          <textarea id="le-desc" value={form.description} onChange={set("description")} rows={3} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-sm outline-none focus:border-emerald-500" />
        </div>
        <div>
          <span className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("land.heroImage")}</span>
          <ImageUploader sellerId={sellerId} value={form.hero_image} onChange={(url) => setForm((f) => ({ ...f, hero_image: url }))} />
          <input value={form.hero_image} onChange={set("hero_image")} placeholder="https://" dir="ltr" aria-label={t("land.heroImage")} className={`${inputCls} mt-2`} />
        </div>
        <div>
          <span className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("land.gallery")} ({form.gallery.length})</span>
          <div className="flex flex-wrap gap-2">
            {form.gallery.map((g, i) => (
              <span key={i} className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 py-1 pe-1 ps-3 text-xs">
                <span className="max-w-[140px] truncate" dir="ltr">{g.split("/").pop()}</span>
                <button type="button" onClick={() => setForm((f) => ({ ...f, gallery: f.gallery.filter((_, j) => j !== i) }))} aria-label={t("up.remove")} className="flex h-6 w-6 items-center justify-center rounded-md hover:bg-slate-200">✕</button>
              </span>
            ))}
          </div>
          <div className="mt-2 flex gap-2">
            <input value={galleryUrl} onChange={(e) => setGalleryUrl(e.target.value)} placeholder="https://" dir="ltr" aria-label={t("land.gallery")} className={`${inputCls} min-w-0 flex-1`} />
            <button type="button" onClick={() => { if (galleryUrl.trim()) { setForm((f) => ({ ...f, gallery: [...f.gallery, galleryUrl.trim()] })); setGalleryUrl(""); } }} className="h-11 shrink-0 rounded-xl border border-slate-200 dark:border-slate-700 px-4 text-sm font-bold">+</button>
          </div>
          <div className="mt-2">
            <ImageUploader sellerId={sellerId} value="" onChange={(url) => { if (url) setForm((f) => ({ ...f, gallery: [...f.gallery, url] })); }} />
          </div>
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300" htmlFor="le-cta">{t("land.ctaText")}</label>
          <input id="le-cta" value={form.cta_text} onChange={set("cta_text")} maxLength={60} className={inputCls} />
        </div>
        <div>
          <span className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("ord.formTitle")}</span>
          <div className="flex flex-wrap gap-2">
            {ORDER_FIELD_KEYS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setForm((f) => ({ ...f, orderFields: { ...f.orderFields, [k]: !f.orderFields[k] } }))}
                aria-pressed={Boolean(form.orderFields[k])}
                className={`h-9 rounded-full px-4 text-xs font-bold ${form.orderFields[k] ? "bg-emerald-600 text-white" : "border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400"}`}
              >
                {t(`ord.field.${k}`)}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300" htmlFor="le-pixel">{t("land.pixel")}</label>
          <input id="le-pixel" value={form.pixel} onChange={(e) => setForm((f) => ({ ...f, pixel: e.target.value.replace(/[^0-9]/g, "").slice(0, 20) }))} inputMode="numeric" dir="ltr" placeholder="123456789012345" className={inputCls} />
          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">{t("land.pixelHint")}</p>
        </div>
        {error && <p role="alert" className="rounded-xl bg-red-50 dark:bg-red-950 px-4 py-2.5 text-sm font-medium text-red-700 dark:text-red-400">{error}</p>}
        {notice && <p role="status" className="rounded-xl bg-emerald-50 dark:bg-emerald-950 px-4 py-2.5 text-sm font-medium text-emerald-800 dark:text-emerald-300">{notice}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => save(false)} className="h-11 rounded-xl bg-slate-900 px-6 text-sm font-bold text-white hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-300">
            {t("dash.save")}
          </button>
          {form.is_published ? (
            <button type="button" onClick={() => save(false)} className="h-11 rounded-xl border border-amber-400 px-6 text-sm font-bold text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950">
              {t("land.unpublish")}
            </button>
          ) : (
            <button type="button" onClick={() => save(true)} className="h-11 rounded-xl bg-emerald-600 px-6 text-sm font-bold text-white hover:bg-emerald-700">
              {t("land.publish")}
            </button>
          )}
          <button type="button" onClick={() => { try { navigator.clipboard.writeText(`${window.location.origin}/l/${form.slug}`); setNotice(t("land.copied")); } catch {} }} className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 px-6 text-sm font-bold text-slate-700 dark:text-slate-300">
            {t("land.copyUrl")}
          </button>
          {confirmDelete ? (
            <>
              <button type="button" onClick={remove} className="h-11 rounded-xl bg-red-600 px-6 text-sm font-bold text-white hover:bg-red-700">
                {t("dash.confirmYes")}
              </button>
              <button type="button" onClick={() => setConfirmDelete(false)} className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 px-6 text-sm font-semibold text-slate-600 dark:text-slate-400">
                {t("dash.confirmNo")}
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setConfirmDelete(true)} className="h-11 rounded-xl border border-red-300 px-6 text-sm font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950">
              {t("land.delete")}
            </button>
          )}
        </div>
      </div>
      <Link href="/seller/landing" className="mt-6 inline-block text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">
        ← {t("land.title")}
      </Link>
    </main>
  );
}

export default function LandingEditorPage({ params }) {
  const [id, setId] = useState(null);
  useEffect(() => {
    Promise.resolve(params).then((p) => setId(p.id));
  }, [params]);
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
          <Header />
          {id ? <Editor landingId={id} /> : (
            <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-14 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">…</p>
            </main>
          )}
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
