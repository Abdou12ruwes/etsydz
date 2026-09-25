"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/components/LanguageProvider";

// Reusable two-stage danger confirmation modal. Stage 1: explicit confirm
// (+ optional reason). Stage 2 (when requireWord): type DELETE to arm the
// final button. No action runs without deliberate confirmation.
export default function ConfirmModal({
  title,
  lines,
  reasonLabel,
  onConfirm,
  onCancel,
  busy,
  requireWord,
}) {
  const { t } = useLanguage();
  const [reason, setReason] = useState("");
  const [stage, setStage] = useState(1);
  const [word, setWord] = useState("");

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  const armed = !requireWord || word.trim().toUpperCase() === "DELETE";

  return (
    <div
      className="anim-fade-in fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onCancel}
    >
      <div
        className="anim-pop-in w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-black text-slate-900 dark:text-slate-100">{title}</h2>
        <div className="mt-3 space-y-1.5">
          {(lines || []).map((line, i) => (
            <p key={i} className="text-sm leading-6 text-slate-600 dark:text-slate-400">
              {line}
            </p>
          ))}
        </div>
        {stage === 1 ? (
          <>
            {reasonLabel && (
              <div className="mt-4">
                <label htmlFor="del-reason" className="mb-1.5 block text-xs font-bold text-slate-500 dark:text-slate-400">
                  {reasonLabel}
                </label>
                <input
                  id="del-reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  maxLength={300}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            )}
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={onCancel}
                className="h-11 flex-1 rounded-xl border border-slate-200 text-sm font-bold text-slate-700 dark:border-slate-700 dark:text-slate-300"
              >
                {t("dash.cancel")}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => (requireWord ? setStage(2) : onConfirm(reason))}
                className="h-11 flex-1 rounded-xl bg-red-600 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {t("admDel.continue")}
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-bold text-red-700 dark:bg-red-950 dark:text-red-300">
              {t("admDel.permanent")}
            </p>
            <label htmlFor="del-word" className="mb-1.5 mt-3 block text-xs font-bold text-slate-500 dark:text-slate-400">
              {t("admDel.typeDelete")}
            </label>
            <input
              id="del-word"
              value={word}
              onChange={(e) => setWord(e.target.value)}
              placeholder="DELETE"
              dir="ltr"
              autoComplete="off"
              className="h-11 w-full rounded-xl border border-red-300 bg-white px-3 text-sm font-bold tracking-widest outline-none focus:border-red-500 dark:border-red-800 dark:bg-slate-800 dark:text-slate-100"
            />
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={onCancel}
                className="h-11 flex-1 rounded-xl border border-slate-200 text-sm font-bold text-slate-700 dark:border-slate-700 dark:text-slate-300"
              >
                {t("dash.cancel")}
              </button>
              <button
                type="button"
                disabled={busy || !armed}
                onClick={() => onConfirm(reason)}
                className="h-11 flex-1 rounded-xl bg-red-600 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {t("admDel.deleteForever")}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
