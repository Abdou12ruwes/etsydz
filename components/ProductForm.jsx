"use client";

import { useState } from "react";
import { useLanguage } from "@/components/LanguageProvider";
import { categoryName } from "@/components/CategoriesSection";
import ImageUploader from "@/components/ImageUploader";
import { PRESET_TAGS, isPresetTag, tagLabel } from "@/lib/productTags";

function normalizeSlug(value) {
  return value
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function isHttpsUrl(value) {
  if (!value) return true;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

const CURRENCIES = ["DZD", "USD", "EUR"];

// Common digital-product file formats offered as choices. Stored
// uppercase; "__other" reveals a free-text field for anything custom.
const FORMATS = [
  "PDF", "ZIP", "DOC", "DOCX", "XLS", "XLSX", "PPT", "PPTX",
  "TXT", "EPUB", "MP3", "MP4",
];

// Product add/edit form. Images are embedded via ImageUploader (public
// bucket or external URL). No digital file upload.
// sellerId comes from the dashboard (session-derived), never input.
// onSave receives the payload; file column persistence and
// publish-completeness validation happen in the dashboard save handler.
export default function ProductForm({
  initial,
  categories,
  forceDraft,
  allowPublish,
  saving,
  serverError,
  onSave,
  onCancel,
  sellerId,
}) {
  const { lang, t } = useLanguage();
  const [form, setForm] = useState({
    title: initial?.title || "",
    slug: initial?.slug || "",
    description: initial?.description || "",
    price: initial?.price ?? "",
    currency: initial?.currency || "DZD",
    image_url: initial?.image_url || "",
    external_checkout_url: initial?.external_checkout_url || "",
    product_format: initial?.product_format || "",
    file_size: initial?.file_size || "",
    category_id: initial?.category_id || "",
    status:
      initial?.status === "pending"
        ? "pending"
        : initial?.status === "published" && allowPublish
          ? "published"
          : "draft",
  });
  const [error, setError] = useState("");
  const [formatCustom, setFormatCustom] = useState(() => {
    const v = initial?.product_format || "";
    return Boolean(v && !FORMATS.includes(v.toUpperCase()));
  });
  const formatInList = FORMATS.includes((form.product_format || "").toUpperCase());
  const [tags, setTags] = useState(() =>
    Array.from(new Set((initial?.tags || []).map((s) => String(s).trim()).filter(Boolean))).slice(0, 20)
  );
  const toggleTag = (key) => {
    setTags((list) => (list.includes(key) ? list.filter((x) => x !== key) : [...list, key].slice(0, 20)));
  };

  const set = (key) => (e) => {
    const value = e.target.value;
    setForm((f) => ({
      ...f,
      [key]: key === "slug" ? normalizeSlug(value) : value,
    }));
  };

  const submit = (e) => {
    e.preventDefault();
    setError("");
    const title = form.title.trim();
    const slug = form.slug.trim();
    const price = Number(form.price);
    const checkout = form.external_checkout_url.trim();
    if (!title) return setError(t("prod.titleRequired"));
    if (!slug) return setError(t("prod.slugRequired"));
    if (!/^[a-z0-9-]+$/.test(slug)) return setError(t("prod.slugInvalid"));
    if (form.price === "" || Number.isNaN(price) || price < 0)
      return setError(t("prod.priceInvalid"));
    if (!isHttpsUrl(checkout)) return setError(t("prod.checkoutInvalid"));
    if (
      form.category_id &&
      !categories.some((c) => c.id === form.category_id)
    )
      return setError(t("prod.categoryInvalid"));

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
      image_url: form.image_url.trim() || null,
      external_checkout_url: checkout || null,
      product_format: form.product_format.trim() || null,
      file_size: form.file_size.trim() || null,
      tags,
      category_id: form.category_id || null,
      status,
      file: null,
    });
  };

  const inputCls =
    "h-11 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-sm text-slate-900 dark:text-slate-100 outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-500 focus:bg-white";

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-sm sm:p-6" noValidate>
      <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
        {initial ? t("dash.editProduct") : t("dash.newProduct")}
      </h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="pf-title" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
            {t("prod.title")}
          </label>
          <input id="pf-title" value={form.title} onChange={set("title")} maxLength={160} className={inputCls} />
        </div>
        <div>
          <label htmlFor="pf-slug" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
            {t("prod.slug")}
          </label>
          <input id="pf-slug" value={form.slug} onChange={set("slug")} maxLength={160} className={inputCls} dir="ltr" />
        </div>
      </div>
      <div>
        <label htmlFor="pf-desc" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
          {t("prod.description")}
        </label>
        <textarea id="pf-desc" value={form.description} onChange={set("description")} rows={4} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-sm outline-none focus:border-emerald-500 focus:bg-white" />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="pf-price" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
            {t("prod.price")}
          </label>
          <input id="pf-price" type="number" min="0" step="0.01" value={form.price} onChange={set("price")} className={inputCls} dir="ltr" />
        </div>
        <div>
          <label htmlFor="pf-currency" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
            {t("prod.currency")}
          </label>
          <select id="pf-currency" value={form.currency} onChange={set("currency")} className={inputCls}>
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="pf-status" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
            {t("prod.status")}
          </label>
          <select
            id="pf-status"
            value={forceDraft ? "draft" : form.status}
            onChange={set("status")}
            disabled={forceDraft}
            className={`${inputCls} disabled:opacity-60`}
          >
            <option value="draft">{t("prod.status.draft")}</option>
            <option value="pending">{t("prod.status.pending")}</option>
            {allowPublish && !forceDraft && (
              <option value="published">{t("prod.status.published")}</option>
            )}
          </select>
        </div>
      </div>
      <div>
        <span className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
          {t("prod.image")}
        </span>
        <ImageUploader
          sellerId={sellerId}
          value={form.image_url}
          onChange={(url) => setForm((f) => ({ ...f, image_url: url }))}
        />
        <input
          id="pf-image"
          type="url"
          value={form.image_url}
          onChange={set("image_url")}
          placeholder="https://"
          className={`${inputCls} mt-2`}
          dir="ltr"
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="pf-checkout" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
            {t("prod.checkout")}
          </label>
          <input id="pf-checkout" type="url" value={form.external_checkout_url} onChange={set("external_checkout_url")} placeholder="https://" className={inputCls} dir="ltr" />
        </div>
        <div className="max-w-[200px]">
          <label htmlFor="pf-format" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
            {t("prod.format")}
          </label>
          <select
            id="pf-format"
            value={formatInList ? form.product_format.toUpperCase() : formatCustom ? "__other" : ""}
            onChange={(e) => {
              const v = e.target.value;
              if (v === "__other") {
                setFormatCustom(true);
                setForm((f) => (FORMATS.includes((f.product_format || "").toUpperCase()) ? { ...f, product_format: "" } : f));
              } else {
                setFormatCustom(false);
                setForm((f) => ({ ...f, product_format: v }));
              }
            }}
            className="h-7 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-emerald-500 focus:bg-white"
            dir="ltr"
          >
            <option value="">—</option>
            {FORMATS.map((f) => (
              <option key={f} value={f}>{f}</option>
            ))}
            <option value="__other">{t("prod.formatOther")}</option>
          </select>
          {(formatCustom || (!formatInList && form.product_format)) && (
            <input
              value={formatInList ? "" : form.product_format}
              onChange={set("product_format")}
              maxLength={60}
              placeholder={t("prod.formatOther")}
              className="mt-2 h-7 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 text-xs outline-none focus:border-emerald-500 focus:bg-white"
              dir="ltr"
              aria-label={t("prod.formatOther")}
            />
          )}
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="pf-size" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
            {t("prod.fileSize")}
          </label>
          <input id="pf-size" value={form.file_size} onChange={set("file_size")} maxLength={40} className={inputCls} />
        </div>
        <div>
          <label htmlFor="pf-category" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
            {t("prod.category")}
          </label>
          <select id="pf-category" value={form.category_id} onChange={set("category_id")} className={inputCls}>
            <option value="">{t("prod.noCategory")}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{categoryName(c, lang)}</option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <span id="pf-tags" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
          {t("prod.tags")}
        </span>
        <div className="flex flex-wrap gap-2" role="group" aria-labelledby="pf-tags">
          {PRESET_TAGS.map((key) => {
            const on = tags.includes(key);
            return (
              <button
                key={key}
                type="button"
                onClick={() => toggleTag(key)}
                aria-pressed={on}
                className={`h-9 rounded-full border px-4 text-xs font-bold transition-colors ${on ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:border-emerald-500"}`}
              >
                {tagLabel(key, t)}
              </button>
            );
          })}
        </div>
        {tags.filter((x) => !isPresetTag(x)).length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {tags.filter((x) => !isPresetTag(x)).map((x) => (
              <span key={x} className="inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-slate-800 py-1 pe-1 ps-3 text-xs font-semibold text-slate-600 dark:text-slate-400">
                <span className="max-w-[140px] truncate" dir="auto">{x}</span>
                <button type="button" onClick={() => toggleTag(x)} aria-label={t("up.remove")} className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-slate-200 dark:hover:bg-slate-700">✕</button>
              </span>
            ))}
          </div>
        )}
      </div>
      {(error || serverError) && (
        <p role="alert" className="rounded-xl bg-red-50 dark:bg-red-950 px-4 py-3 text-sm font-medium text-red-700 dark:text-red-400">
          {error || serverError}
        </p>
      )}
      <div className="flex gap-3">
        <button
          type="submit"
          disabled={saving}
          className="h-11 flex-1 rounded-xl bg-emerald-600 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
        >
          {saving ? "..." : t("dash.save")}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 px-6 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:border-slate-300"
        >
          {t("dash.cancel")}
        </button>
      </div>
    </form>
  );
}
