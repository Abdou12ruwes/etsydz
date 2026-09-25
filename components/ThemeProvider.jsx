"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";

const STORAGE_KEY = "etsydz-theme";

const ThemeContext = createContext({
  theme: "light",
  mode: "system",
  setMode: () => {},
  toggle: () => {},
});

function resolveEffective(mode, systemDark) {
  if (mode === "light") return "light";
  if (mode === "dark") return "dark";
  return systemDark ? "dark" : "light";
}

function readStored() {
  try {
    if (typeof window === "undefined") return "system";
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // Storage unavailable: fall back to system.
  }
  return "system";
}

export function ThemeProvider({ children }) {
  // mode: explicit "light"/"dark" choice, or "system" when never chosen.
  // Initialized lazily (SSR-safe) so the first client render already matches
  // what the no-flash inline script applied before paint.
  const [mode, setModeState] = useState(readStored);
  const [systemDark, setSystemDark] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
      : false
  );

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (e) => setSystemDark(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const theme = resolveEffective(mode, systemDark);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    try {
      document.documentElement.style.colorScheme = theme;
    } catch {
      // Non-critical.
    }
  }, [theme]);

  const setMode = useCallback((next) => {
    if (next !== "light" && next !== "dark") return;
    setModeState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Persistence is best-effort.
    }
  }, []);

  const toggle = useCallback(() => {
    const next = resolveEffective(mode, systemDark) === "dark" ? "light" : "dark";
    setMode(next);
  }, [mode, systemDark, setMode]);

  return (
    <ThemeContext.Provider value={{ theme, mode, setMode, toggle }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
