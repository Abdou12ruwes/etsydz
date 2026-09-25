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
