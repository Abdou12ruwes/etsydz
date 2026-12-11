"use client";

import { createContext, useContext, useEffect, useSyncExternalStore } from "react";
import { DEFAULT_LOCALE, LOCALES, STRINGS, getDirection } from "@/lib/i18n";

const LanguageContext = createContext({
  lang: DEFAULT_LOCALE,
  setLang: () => {},
  t: (key) => key,
  dir: "rtl",
});

// Only real locale codes may reach state/lookups. Validating with
// STRINGS[code] walks the prototype chain: "__proto__", "constructor" and
// friends are truthy there and would be accepted, poisoning `lang` (and
// with it document.documentElement.lang/dir and every t() call).
const VALID_CODES = new Set(LOCALES.map((l) => l.code));
const isLocale = (code) => typeof code === "string" && VALID_CODES.has(code);

const STORAGE_KEY = "etsydz-lang";

// The language preference is an EXTERNAL store (localStorage) read via
// useSyncExternalStore:
//   - getServerSnapshot returns the default, so server HTML and the
//     initial hydration render always match. Reading localStorage during
//     render (previous approach) made the first client render differ from
//     the server markup for every fr/en visitor: hydration error + full
//     re-render + flash of Arabic.
//   - getSnapshot reads the stored value, so a provider that remounts on
//     every navigation starts on the right language with no flash.
//   - setLang persists and notifies subscribers (same-tab) ; the storage
//     event keeps other tabs in sync.
const listeners = new Set();

function readStored() {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return isLocale(saved) ? saved : DEFAULT_LOCALE;
  } catch {
    // storage unavailable: keep the default
    return DEFAULT_LOCALE;
  }
}

function subscribe(onStoreChange) {
  listeners.add(onStoreChange);
  const onStorage = (e) => {
    if (e.key === STORAGE_KEY || e.key === null) onStoreChange();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onStoreChange);
    window.removeEventListener("storage", onStorage);
  };
}

function getSnapshot() {
  return readStored();
}

function getServerSnapshot() {
  return DEFAULT_LOCALE;
}

function notify() {
  listeners.forEach((notifyOne) => notifyOne());
}

export function LanguageProvider({ children }) {
  const lang = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  // Document state is an external system → synced from an effect.
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = getDirection(lang);
  }, [lang]);

  const setLang = (code) => {
    if (!isLocale(code)) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, code);
    } catch {
      // Storage unavailable: the snapshot keeps the current value.
    }
    notify();
  };

  // String-only lookup with fallbacks: never returns a non-string (a
  // poisoned key could otherwise resolve to an Object.prototype member
  // such as "constructor" and crash React when it is rendered).
  const t = (key) => {
    const table = STRINGS[lang] || STRINGS[DEFAULT_LOCALE];
    const value = table[key];
    if (typeof value === "string") return value;
    const fallback = STRINGS[DEFAULT_LOCALE][key];
    return typeof fallback === "string" ? fallback : key;
  };

  return (
    <LanguageContext.Provider value={{ lang, setLang, t, dir: getDirection(lang) }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
