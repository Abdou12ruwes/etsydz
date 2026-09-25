"use client";

import { useRef, useState } from "react";
import { useLanguage } from "@/components/LanguageProvider";
import { signedUpload, removeObject } from "@/lib/signedUpload";
import { validateProductFile, formatBytes } from "@/lib/fileValidation";

function safeName(name) {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "file";
}

// Private product-file upload (500 MB max, allowlisted types) with progress,
// cancel, retry. Delete-first is enforced: while `existing` is set, no new
// upload is possible. onChange(meta|null, {persisted}) reports state.
export default function FileUploader({ sellerId, productId, existing, persisted, onChange }) {
  const { t } = useLanguage();
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState("");
  const [file, setFile] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const abortRef = useRef(null);
  const inputRef = useRef(null);

  const startUpload = async (f) => {
    setError("");
    const check = validateProductFile(f.name, f.size, f.type);
    if (!check.ok) {
      setError(t(check.reason === "size" ? "up.tooLarge" : "up.badType"));
      return;
    }
    const path = `sellers/${sellerId}/products/${productId}/${crypto.randomUUID()}-${safeName(f.name)}`;
    const controller = new AbortController();
    abortRef.current = controller;
    setFile(f);
    setProgress(0);
    try {
      await signedUpload({
        bucket: "product-files",
        path,
        file: f,
        signal: controller.signal,
        onProgress: setProgress,
      });
      onChange({ path, name: f.name, size: f.size }, { persisted: false });
      setFile(null);
      setProgress(null);
    } catch (e) {
      if (e?.reason !== "cancelled") setError(t("up.failed"));
      setProgress(null);
    }
  };

  const pick = (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (f) startUpload(f);
  };

  const doDelete = async () => {
    setError("");
    try {
      if (existing?.path) {
        await removeObject({ bucket: "product-files", path: existing.path });
      }
    } catch {
      // Local state clears regardless; orphan cleanup is best-effort.
    }
    setConfirmDelete(false);
    onChange(null, { persisted: Boolean(persisted) });
  };

  if (existing) {
    return (
      <div className="flex flex-col gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3">
        <p className="truncate text-xs font-bold text-slate-700 dark:text-slate-300">
          {existing.name || existing.path?.split("/").pop()}
          {existing.size ? ` · ${formatBytes(existing.size)}` : ""}
        </p>
        {confirmDelete ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-red-700 dark:text-red-400">{t("up.confirmDeleteFile")}</span>
            <button type="button" onClick={doDelete} className="h-8 rounded-lg bg-red-600 px-3 text-xs font-bold text-white hover:bg-red-700">
              {t("dash.confirmYes")}
            </button>
            <button type="button" onClick={() => setConfirmDelete(false)} className="h-8 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-slate-600 dark:text-slate-400">
              {t("dash.confirmNo")}
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setConfirmDelete(true)} className="h-8 rounded-lg border border-red-300 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950">
              {t("up.deleteFile")}
            </button>
            <span className="text-[11px] text-slate-400 dark:text-slate-500">{t("up.mustDeleteFirst")}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={progress !== null}
          className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 px-4 text-xs font-bold text-slate-700 dark:text-slate-300 hover:border-emerald-500 disabled:opacity-60"
        >
          {t("up.uploadFile")}
        </button>
        <input ref={inputRef} type="file" onChange={pick} className="hidden" aria-label={t("up.uploadFile")} />
        {progress !== null ? (
          <>
            <span className="text-xs font-bold text-slate-600 dark:text-slate-400" aria-live="polite">{progress}%</span>
            <button type="button" onClick={() => abortRef.current?.abort()} className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold text-slate-600 dark:text-slate-400">
              {t("up.cancel")}
            </button>
          </>
        ) : (
          file && <span className="text-xs text-slate-500 dark:text-slate-400">{file.name} · {formatBytes(file.size)}</span>
        )}
      </div>
      {progress !== null && (
        <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="progressbar" aria-valuenow={progress} aria-valuemin="0" aria-valuemax="100">
          <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${progress}%` }} />
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2">
          <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">{error}</p>
          {file && progress === null && (
            <button type="button" onClick={() => startUpload(file)} className="h-7 rounded-lg border border-slate-200 dark:border-slate-700 px-2 text-xs font-bold text-slate-600 dark:text-slate-400">
              {t("up.retry")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
