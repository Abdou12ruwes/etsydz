// Shared file validation (imported by client uploaders AND server routes).
// Server always re-validates; client checks are UX-only.
// Product-file upload was removed: only image validation remains.
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

export const IMAGE_EXTS = ["png", "jpg", "jpeg", "gif", "webp", "svg"];

export function extOf(name) {
  const parts = (name || "").toLowerCase().split(".");
  return parts.length > 1 ? parts.pop() : "";
}

export function validateImageFile(name, size, mime) {
  const ext = extOf(name);
  if (!IMAGE_EXTS.includes(ext)) return { ok: false, reason: "type" };
  if (size > MAX_IMAGE_BYTES) return { ok: false, reason: "size" };
  if (size <= 0) return { ok: false, reason: "empty" };
  return { ok: true, ext };
}

export function formatBytes(n) {
  if (!n && n !== 0) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}
