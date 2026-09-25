"use client";

import { useSyncExternalStore } from "react";
import { useLanguage } from "@/components/LanguageProvider";
import { useTheme } from "@/components/ThemeProvider";

// Compact icon-only theme toggle (sun/moon SVG, no emoji dependency).
// Works everywhere the Header renders, desktop and mobile menu.
//
// Hydration-safe: server and initial client render both see mounted=false
// (getServerSnapshot), so markup is identical. After hydration React flips
// to mounted=true and the toggle reflects the real theme. Button keeps
// stable dimensions throughout — no layout shift. The pre-paint inline
// script in layout.js still owns first-paint theming; this only gates the
// interactive icon/labels.
function useMounted() {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
}

export default function ThemeToggle() {
  const { t } = useLanguage();
  const { theme, toggle } = useTheme();
  const mounted = useMounted();
  const dark = mounted && theme === "dark";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? t("theme.light") : t("theme.dark")}
      title={dark ? t("theme.light") : t("theme.dark")}
      aria-pressed={dark}
      className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 text-slate-700 transition-colors hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-400 dark:border-slate-700 dark:text-slate-300 dark:hover:border-emerald-500 dark:hover:text-emerald-400"
    >
      <span aria-hidden="true" className="block h-5 w-5 transition-transform duration-300">
        {dark ? (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
            <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
          </svg>
        )}
      </span>
    </button>
  );
}
