// Render-time URL safety (Security Fix H-1).
// Database CHECK constraints block NEW unsafe schemes, but rows written
// before the constraints existed (NOT VALID) or via privileged paths must
// still never execute as links. These helpers are the last line of defense
// at the React render boundary: they allow-list safe schemes, return null
// for anything else, and never throw on malformed user input.
//
// Scope: EXTERNAL / user-controlled URLs only. Internal app routes
// ("/products/...", "/stores/...", ...) must NOT go through these helpers.

// External navigation links (checkout / website / social): https only.
export function safeExternalUrl(value) {
  try {
    if (typeof value !== "string") return null;
    const v = value.trim();
    if (v.length <= 8) return null;
    // Browsers strip tab/LF/CR when parsing URLs ("java\tscript:" would
    // become "javascript:"), so reject them outright.
    if (/[\t\n\r]/.test(v)) return null;
    if (!/^https:\/\//i.test(v)) return null;
    return v;
  } catch {
    return null;
  }
}

// Form input → stored URL. Users often type links without a scheme
// ("facebook.com/…"), so any typed scheme is dropped and https:// is
// re-added — http:// and uppercase schemes are upgraded too, which keeps
// every DB CHECK (^https://) satisfied. Returns "" for empty input, a
// normalized https URL, or null when no safe URL can be built (the value
// is then shown as an error instead of being stored).
export function normalizeHttpsUrl(value) {
  try {
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    if (!trimmed) return "";
    // Strip "scheme://" (javascript:, data:, http:, …) and "//" so only
    // our own https:// survives; the URL parser then rejects leftovers
    // like "javascript:alert(1)" (invalid port) or hosts with spaces.
    const bare = trimmed
      .replace(/^[a-z][a-z0-9+.-]*:\/\//i, "")
      .replace(/^\/\//, "");
    // A field left as "https://" counts as empty, not as an error.
    if (!bare) return "";
    const url = new URL(`https://${bare}`);
    if (url.protocol !== "https:") return null;
    // Social/website links need a real domain, not a single label.
    if (!url.hostname.includes(".")) return null;
    // "user@host" would embed credentials in the stored link.
    if (url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

// Image sources: https URLs or schemeless relative paths stay valid
// (Supabase Storage public URLs, "/window.svg" fallback, storage paths).
// Any explicit non-https URI scheme (javascript:, data:, ...) is rejected.
// <img src="javascript:..."> does not execute in modern browsers, but there
// is no reason to ever render such a value.
export function safeImageUrl(value) {
  try {
    if (typeof value !== "string") return null;
    const v = value.trim();
    if (!v) return null;
    if (/[\t\n\r]/.test(v)) return null;
    if (/^https:\/\//i.test(v)) return v;
    if (/^[a-z][a-z0-9+.-]*:/i.test(v)) return null;
    return v;
  } catch {
    return null;
  }
}
