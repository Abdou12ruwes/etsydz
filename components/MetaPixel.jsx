"use client";

import Script from "next/script";

// Meta Pixel loader. The ONLY seller-controlled input is the numeric Pixel
// ID (validated here AND by a database CHECK). No arbitrary JavaScript,
// HTML, or event code from sellers is ever executed. Only this seller's
// pixel loads, only on their own landing page.
export function isValidPixelId(id) {
  return typeof id === "string" && /^[0-9]{8,20}$/.test(id);
}

export function trackPixelEvent(name, params) {
  try {
    if (typeof window !== "undefined" && typeof window.fbq === "function") {
      window.fbq("track", name, params || {});
    }
  } catch {
    // Tracking is best-effort.
  }
}

export default function MetaPixel({ pixelId, contentName, value, currency }) {
  if (!isValidPixelId(pixelId)) return null;
  const init = () => {
    try {
      if (typeof window.fbq !== "function") return;
      window.fbq("init", pixelId);
      window.fbq("track", "PageView");
      if (contentName) {
        window.fbq("track", "ViewContent", {
          content_name: String(contentName).slice(0, 200),
          ...(value !== undefined ? { value: Number(value) || 0, currency: currency || "DZD" } : {}),
        });
      }
    } catch {
      // Tracking is best-effort.
    }
  };
  return (
    <Script
      src="https://connect.facebook.net/en_US/fbevents.js"
      strategy="afterInteractive"
      onLoad={init}
    />
  );
}
