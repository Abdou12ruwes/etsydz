"use client";

import { useRef, useState } from "react";
import { useLanguage } from "@/components/LanguageProvider";
import { signedUpload, removeObject } from "@/lib/signedUpload";
import { validateImageFile, formatBytes } from "@/lib/fileValidation";
import { optimizeImage } from "@/lib/imageOptimize";
import { safeImageUrl } from "@/lib/safeUrl";

// Image upload (public bucket) with automatic client-side optimization
// (WebP conversion + resize before anything is uploaded), progress, cancel,
// retry, preview, replace and remove. Calls onChange(url) with the public URL.
// basePath picks the storage folder: sellers/{sellerId} by default, or
// creators/{userId} for creator profiles.
export default function ImageUploader({ sellerId, basePath, value, onChange }) {
  const { t } = useLanguage();
  const folder = basePath || `sellers/${sellerId}`;
  const [progress, setProgress] = useState(null);
  const [optimizing, setOptimizing] = useState(false);
  const [error, setError] = useState("");
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [saved, setSaved] = useState(null); // { from, to } optimized sizes
  const abortRef = useRef(null);
  const inputRef = useRef(null);

  const startUpload = async (f) => {
    setError("");
    setSaved(null);
    const check = validateImageFile(f.name, f.size, f.type);
    if (!check.ok) {
      setError(t(check.reason === "size" ? "up.tooLarge" : "up.badType"));
      return;
    }
    // Optimize in the browser first — the original never reaches storage
    // when a smaller suitable version can be produced.
    const preview = URL.createObjectURL(f);
    setPreviewUrl(preview);
    setFile(f);
    setOptimizing(true);
    let optimized;
    try {
      optimized = await optimizeImage(f);
    } catch (e) {
      setOptimizing(false);
      URL.revokeObjectURL(preview);
      setPreviewUrl("");
      setFile(null);
      setError(
        t(e?.reason === "size" ? "up.tooLarge" : e?.reason === "type" ? "up.badType" : "up.failed")
      );
      return;
    }
    setOptimizing(false);
    if (!optimized.skipped) {
      setSaved({ from: optimized.originalSize, to: optimized.optimizedSize });
    }
    const optimizedFile = optimized.file;
    const ext = optimizedFile.name.toLowerCase().split(".").pop();
    const path = `${folder}/images/${crypto.randomUUID()}.${ext}`;
    const controller = new AbortController();
    abortRef.current = controller;
    setFile(optimizedFile);
    setProgress(0);
    try {
      await signedUpload({
        bucket: "product-images",
        path,
        file: optimizedFile,
        signal: controller.signal,
        onProgress: setProgress,
      });
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL.replace(/\/$/, "");
      onChange(`${supabaseUrl}/storage/v1/object/public/product-images/${path}`);
      setFile(null);
      setProgress(null);
    } catch (e) {
      if (e?.reason === "cancelled") {
        setError("");
      } else {
        setError(t("up.failed"));
      }
      setProgress(null);
    } finally {
      URL.revokeObjectURL(preview);
      setPreviewUrl("");
    }
  };

  const pick = (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (f) startUpload(f);
  };

  const remove = async () => {
    setError("");
    setSaved(null);
    try {
      if (value && value.includes("/product-images/")) {
        const path = value.split("/product-images/")[1];
        if (path?.startsWith(`${folder}/`)) {
          await removeObject({ bucket: "product-images", path });
        }
      }
    } catch {
      // URL is cleared regardless; orphan cleanup is best-effort.
    }
    onChange("");
  };

  const busy = optimizing || progress !== null;

  return (
    <div className="flex flex-col gap-2">
      {value ? (
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={safeImageUrl(value) || "/window.svg"} alt="" className="h-16 w-16 rounded-xl border border-slate-200 dark:border-slate-700 object-cover" />
          <button type="button" onClick={remove} className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-bold text-red-600 dark:text-red-400 hover:border-red-300">
            {t("up.remove")}
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {previewUrl && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={previewUrl} alt="" className="h-16 w-16 rounded-xl border border-slate-200 dark:border-slate-700 object-cover" />
              {optimizing && (
                <span className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-400" aria-live="polite">
                  <span aria-hidden="true" className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
                  {t("up.processing")}
                </span>
              )}
            </>
          )}
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 px-4 text-xs font-bold text-slate-700 dark:text-slate-300 hover:border-emerald-500 disabled:opacity-60"
          >
            {t("up.uploadImage")}
          </button>
          <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} className="hidden" aria-label={t("up.uploadImage")} />
          {progress !== null && (
            <>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-400" aria-live="polite">{progress}%</span>
              <button type="button" onClick={() => abortRef.current?.abort()} className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold text-slate-600 dark:text-slate-400">
                {t("up.cancel")}
              </button>
            </>
          )}
        </div>
      )}
      {progress !== null && (
        <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="progressbar" aria-valuenow={progress} aria-valuemin="0" aria-valuemax="100">
          <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${progress}%` }} />
        </div>
      )}
      {file && progress === null && !optimizing && !error && (
        <p className="text-xs text-slate-500 dark:text-slate-400">{file.name} · {formatBytes(file.size)}</p>
      )}
      {saved && !error && (
        <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
          {t("up.optimized")}{" "}
          <span dir="ltr" className="font-mono">{formatBytes(saved.from)} → {formatBytes(saved.to)}</span>
        </p>
      )}
      {error && (
        <div className="flex items-center gap-2">
          <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">{error}</p>
          {file && (
            <button type="button" onClick={() => startUpload(file)} className="h-7 rounded-lg border border-slate-200 dark:border-slate-700 px-2 text-xs font-bold text-slate-600 dark:text-slate-400">
              {t("up.retry")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
