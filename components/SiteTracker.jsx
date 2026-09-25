"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

// First-party page-view tracking. Fires once per page (client-side guard
// per page+5min) — the server ALSO dedupes per visitor+page+60s, so
// refreshes never inflate unique counts. No personal data is collected.
export default function SiteTracker() {
  const pathname = usePathname();
  const lastSent = useRef({});

  useEffect(() => {
    const page = pathname || "/";
    const now = Date.now();
    if (lastSent.current[page] && now - lastSent.current[page] < 5 * 60 * 1000) return;
    lastSent.current[page] = now;
    fetch("/api/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event: "page_view", page }),
    }).catch(() => {});
  }, [pathname]);

  return null;
}
