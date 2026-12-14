"use client";

import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/components/LanguageProvider";

// Share the current product: the native share sheet where the browser has
// one (mostly mobile), otherwise a copy-to-clipboard with a short "copied"
// confirmation. Never throws: sharing is best-effort.
export default function ShareButton({ title, text }) {
  const { t } = useLanguage();
  const [copied, setCopied] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const flash = () => {
    setCopied(true);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopied(false), 2000);
  };

  const copyFallback = (url) => {
    try {
      const ta = document.createElement("textarea");
      ta.value = url;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      flash();
    } catch {
      // Clipboard blocked: stay silent rather than show a broken state.
    }
  };

  const share = async () => {
    const url = window.location.href;
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title, text, url });
        return;
      } catch (err) {
        // The user closing the sheet is not an error; otherwise fall back.
        if (err && err.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      flash();
    } catch {
      copyFallback(url);
    }
  };

  return (
    <button
      type="button"
      onClick={share}
      aria-label={copied ? t("share.copied") : t("share.label")}
      title={t("share.label")}
      className={`pressable flex h-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-sm font-bold transition-colors ${
        copied
          ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-400"
          : "border-slate-200 text-slate-500 hover:border-emerald-300 hover:text-emerald-600 dark:border-slate-700 dark:text-slate-400 dark:hover:text-emerald-400"
      }`}
    >
      {copied ? (
        <span aria-hidden="true" className="text-base leading-none">✓</span>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
          <circle cx="18" cy="5" r="3" />
          <circle cx="6" cy="12" r="3" />
          <circle cx="18" cy="19" r="3" />
          <path d="m8.59 13.51 6.83 3.98M15.41 6.51l-6.82 3.98" />
        </svg>
      )}
      <span>{copied ? t("share.copied") : t("share.label")}</span>
    </button>
  );
}
