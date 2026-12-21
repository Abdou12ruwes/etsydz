"use client";

import { useEffect } from "react";

const themeInitScript = `
  (function() {
    try {
      var storedTheme = localStorage.getItem("etsydz-theme");
      if (storedTheme === "dark") {
        document.documentElement.classList.add("dark");
        document.documentElement.style.colorScheme = "dark";
      } else if (storedTheme !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches) {
        document.documentElement.classList.add("dark");
        document.documentElement.style.colorScheme = "dark";
      }
    } catch (e) {}
  })();
`;

export function ThemeScript() {
  useEffect(() => {
    const script = document.createElement("script");
    script.id = "etsydz-theme-init";
    script.textContent = themeInitScript;
    document.body.appendChild(script);
    return () => {
      document.body.removeChild(script);
    };
  }, []);

  return null;
}