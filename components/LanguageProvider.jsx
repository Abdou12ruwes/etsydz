"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { DEFAULT_LOCALE, STRINGS, getDirection } from "@/lib/i18n";

const LanguageContext = createContext({
  lang: DEFAULT_LOCALE,
  setLang: () => {},
  t: (key) => key,
  dir: "rtl",
});

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    try {
      if (typeof window !== "undefined") {
        const saved = window.localStorage.getItem("etsydz-lang");
        if (saved && STRINGS[saved]) return saved;
      }
    } catch {
      // storage unavailable: keep default
    }
    return DEFAULT_LOCALE;
  });

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = getDirection(lang);
    try {
      window.localStorage.setItem("etsydz-lang", lang);
    } catch {
      // storage unavailable: ignore
    }
  }, [lang]);

  const setLang = (code) => {
    if (STRINGS[code]) setLangState(code);
  };

  const t = (key) => STRINGS[lang][key] ?? STRINGS[DEFAULT_LOCALE][key] ?? key;

  return (
    <LanguageContext.Provider
      value={{ lang, setLang, t, dir: getDirection(lang) }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
