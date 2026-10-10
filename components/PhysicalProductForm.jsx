"use client";

import { useState } from "react";
import { useLanguage } from "@/components/LanguageProvider";
import { categoryName } from "@/components/CategoriesSection";
import ImageUploader from "@/components/ImageUploader";
import { safeImageUrl } from "@/lib/safeUrl";

// Physical (material) product add/edit form. product_type is always "physical" here
// (set by the dashboard, never by form input). Images use the public
// seller-scoped bucket. Variants were removed: the form always saves an
// empty variant list (the dashboard clears any legacy variants on save).
export function stockStatusOf(qty) {
  if (qty <= 0) return "outOfStock";
  if (qty <= 5) return "lowStock";
  return "inStock";
}

export const LOW_STOCK_AT = 5;

export default function PhysicalProductForm({
  initial,
  categories,
  forceDraft,
  allowPublish,
  saving,
  serverError,
  onSave,
  onCancel,
  sellerId,
  productId,
}) {
  const { lang, t } = useLanguage();
  const [form, setForm] = useState({
    title: initial?.title || "",
    slug: initial?.slug || "",
    description: initial?.description || "",
    price: initial?.price ?? "",
    discount: initial?.discount_price ?? "",
    stock: initial?.stock_quantity ?? "",
    currency: initial?.currency || "DZD",
    weight: initial?.weight || "",
    images: initial?.images || (initial?.image_url ? [initial.image_url] : []),
    category_id: initial?.category_id || "",
    shipping_available: initial?.shipping_available || false,
    shipping_fee: initial?.shipping_fee ?? "",
    delivery_regions: (initial?.delivery_regions || []).join(", "),
    delivery_days: initial?.estimated_delivery_days || "",
    pickup: initial?.pickup_available || false,
    status:
      initial?.status === "pending"
        ? "pending"
        : initial?.status === "published" && allowPublish
          ? "published"
          : "draft",
  });
  const [imgUrl, setImgUrl] = useState("");
  const [error, setError] = useState("");

  const set = (key) => (e) => {
    const value = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm((f) => ({
      ...f,
      [key]: key === "slug" ? value.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "") : value,
    }));
  };

  const moveImg = (i, dir) => {
    setForm((f) => {
      const arr = [...f.images];
      const j = i + dir;
      if (j < 0 || j >= arr.length) return f;
      [arr[i], arr[j]] = [arr[j], arr[i]];
      return { ...f, images: arr };
    });
  };

  const submit = (e) => {
    e.preventDefault();
    setError("");
    const title = form.title.trim();
    const slug = form.slug.trim();
    const price = Number(form.price);
    const stock = Number(form.stock);
    if (!title) return setError(t("prod.titleRequired"));
    if (!slug || !/^[a-z0-9-]+$/.test(slug)) return setError(t("prod.slugInvalid"));
    if (form.price === "" || Number.isNaN(price) || price <= 0) return setError(t("phys.priceInvalid"));
    let discount = null;
    if (form.discount !== "") {
      discount = Number(form.discount);
      if (Number.isNaN(discount) || discount < 0 || discount >= price) return setError(t("phys.discountInvalid"));
    }
    if (form.stock === "" || !Number.isInteger(stock) || stock < 0) return setError(t("phys.stockInvalid"));
    if (form.images.length === 0) return setError(t("phys.imageRequired"));
    if (form.category_id && !categories.some((c) => c.id === form.category_id)) return setError(t("prod.categoryInvalid"));
    let shipFee = null;
    if (form.shipping_available && form.shipping_fee !== "") {
      shipFee = Number(form.shipping_fee);
      if (Number.isNaN(shipFee) || shipFee < 0) return setError(t("phys.priceInvalid"));
    }

    let status = "draft";
    if (!forceDraft && (form.status === "pending" || (form.status === "published" && allowPublish))) {
      status = form.status;
    }

    onSave({
      title,
      slug,
      description: form.description.trim() || null,
      price,
      currency: form.currency,
      image_url: form.images[0],
      images: form.images,
      discount_price: discount,
      stock_quantity: stock,
      weight: form.weight.trim() || null,
      category_id: form.category_id || null,
      shipping_available: form.shipping_available,
      shipping_fee: shipFee,
      delivery_regions: form.delivery_regions.split(",").map((s) => s.trim()).filter(Boolean),
      estimated_delivery_days: form.delivery_days.trim() || null,
      pickup_available: form.pickup,
      status,
      variants: [],
    });
  };

  const inputCls = "h-11 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-sm text-slate-900 dark:text-slate-100 outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-500 focus:bg-white";

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-sm sm:p-6" noValidate>
      <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
        {initial ? t("phys.editPhysical") : t("phys.newPhysical")}
      </h3>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="pp-title" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("prod.title")}</label>
          <input id="pp-title" value={form.title} onChange={set("title")} maxLength={160} className={inputCls} />
        </div>
        <div>
          <label htmlFor="pp-slug" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("prod.slug")}</label>
          <input id="pp-slug" value={form.slug} onChange={set("slug")} maxLength={160} className={inputCls} dir="ltr" />
        </div>
      </div>

      <div>
        <label htmlFor="pp-desc" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("prod.description")}</label>
        <textarea id="pp-desc" value={form.description} onChange={set("description")} rows={3} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-sm outline-none focus:border-emerald-500" />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="pp-price" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("phys.price")} (DZD)</label>
          <input id="pp-price" type="number" min="1" step="0.01" value={form.price} onChange={set("price")} className={inputCls} dir="ltr" />
        </div>
        <div>
          <label htmlFor="pp-discount" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("phys.discount")}</label>
          <input id="pp-discount" type="number" min="0" step="0.01" value={form.discount} onChange={set("discount")} className={inputCls} dir="ltr" />
        </div>
        <div>
          <label htmlFor="pp-stock" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("phys.stock")}</label>
          <input id="pp-stock" type="number" min="0" step="1" value={form.stock} onChange={set("stock")} className={inputCls} dir="ltr" />
        </div>
      </div>

      <div>
        <span className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("phys.images")} ({form.images.length}/3)</span>
        <div className="flex flex-wrap gap-2">
          {form.images.map((url, i) => (
            <span key={`${i}-${url}`} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={safeImageUrl(url) || "/window.svg"} alt="" className="h-20 w-20 rounded-xl border border-slate-200 dark:border-slate-700 object-cover" />
              <span className="absolute bottom-1 start-1 flex gap-1">
                <button type="button" onClick={() => moveImg(i, -1)} aria-label="←" className="flex h-6 w-6 items-center justify-center rounded-md bg-white/90 text-xs shadow">‹</button>
                <button type="button" onClick={() => moveImg(i, 1)} aria-label="→" className="flex h-6 w-6 items-center justify-center rounded-md bg-white/90 text-xs shadow">›</button>
                <button type="button" onClick={() => setForm((f) => ({ ...f, images: f.images.filter((_, j) => j !== i) }))} aria-label={t("up.remove")} className="flex h-6 w-6 items-center justify-center rounded-md bg-white/90 text-xs shadow">✕</button>
              </span>
            </span>
          ))}
        </div>
        <div className="mt-2">
          <ImageUploader sellerId={sellerId} value="" onChange={(url) => { if (url) setForm((f) => (f.images.length >= 3 ? f : { ...f, images: [...f.images, url] })); }} />
        </div>
        <div className="mt-2 flex gap-2">
          <input value={imgUrl} onChange={(e) => setImgUrl(e.target.value)} placeholder="https://" dir="ltr" aria-label={t("phys.images")} className={`${inputCls} min-w-0 flex-1`} />
          <button type="button" onClick={() => { if (imgUrl.trim()) { setForm((f) => (f.images.length >= 3 ? f : { ...f, images: [...f.images, imgUrl.trim()] })); setImgUrl(""); } }} className="h-11 shrink-0 rounded-xl border border-slate-200 dark:border-slate-700 px-4 text-sm font-bold">+</button>
        </div>
        <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">{form.images.length}/3 · {t("phys.maxImages")}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="pp-weight" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("phys.weight")}</label>
          <input id="pp-weight" value={form.weight} onChange={set("weight")} maxLength={40} className={inputCls} />
        </div>
        <div>
          <label htmlFor="pp-category" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("prod.category")}</label>
          <select id="pp-category" value={form.category_id} onChange={set("category_id")} className={inputCls}>
            <option value="">{t("prod.noCategory")}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{categoryName(c, lang)}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="pp-status" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">{t("prod.status")}</label>
          <select id="pp-status" value={forceDraft ? "draft" : form.status} onChange={set("status")} disabled={forceDraft} className={`${inputCls} disabled:opacity-60`}>
            <option value="draft">{t("prod.status.draft")}</option>
            <option value="pending">{t("prod.status.pending")}</option>
            {allowPublish && !forceDraft && <option value="published">{t("prod.status.published")}</option>}
          </select>
        </div>
      </div>

      <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-3">
        <p className="mb-2 text-sm font-extrabold text-slate-800 dark:text-slate-200">{t("phys.shipping")}</p>
        <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
          <input type="checkbox" checked={form.shipping_available} onChange={set("shipping_available")} className="h-4 w-4 accent-emerald-600" />
          {t("phys.shippingAvailable")}
        </label>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          <input value={form.shipping_fee} onChange={(e) => setForm((f) => ({ ...f, shipping_fee: e.target.value.replace(/[^0-9.]/g, "") }))} placeholder={t("phys.shippingFee")} aria-label={t("phys.shippingFee")} inputMode="decimal" dir="ltr" className="h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs outline-none focus:border-emerald-500" />
          <input value={form.delivery_regions} onChange={set("delivery_regions")} placeholder={t("phys.deliveryRegions")} aria-label={t("phys.deliveryRegions")} className="h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs outline-none focus:border-emerald-500" />
          <input value={form.delivery_days} onChange={set("delivery_days")} placeholder={t("phys.deliveryDays")} aria-label={t("phys.deliveryDays")} maxLength={60} className="h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs outline-none focus:border-emerald-500" />
        </div>
        <label className="mt-2 flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
          <input type="checkbox" checked={form.pickup} onChange={set("pickup")} className="h-4 w-4 accent-emerald-600" />
          {t("phys.pickup")}
        </label>
      </div>

      {(error || serverError) && (
        <p role="alert" className="rounded-xl bg-red-50 dark:bg-red-950 px-4 py-3 text-sm font-medium text-red-700 dark:text-red-400">
          {error || serverError}
        </p>
      )}
      <div className="flex gap-3">
        <button type="submit" disabled={saving} className="h-11 flex-1 rounded-xl bg-emerald-600 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60">
          {saving ? "..." : t("dash.save")}
        </button>
        <button type="button" onClick={onCancel} className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 px-6 text-sm font-semibold text-slate-700 dark:text-slate-300">
          {t("dash.cancel")}
        </button>
      </div>
    </form>
  );
}
