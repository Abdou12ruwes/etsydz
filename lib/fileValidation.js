// Shared file validation (imported by client uploaders AND server routes).
// Server always re-validates; client checks are UX-only.
export const MAX_PRODUCT_FILE_BYTES = 500 * 1024 * 1024; // 500 MB
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

// extension -> accepted mime prefixes ("*" = accept declared mime as-is)
const PRODUCT_FILE_TYPES = {
  pdf: ["application/pdf"],
  zip: ["application/zip", "application/x-zip-compressed", "application/octet-stream"],
  rar: ["application/vnd.rar", "application/x-rar-compressed", "application/octet-stream"],
  "7z": ["application/x-7z-compressed", "application/octet-stream"],
  doc: ["application/msword", "application/octet-stream"],
  docx: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/octet-stream"],
  xls: ["application/vnd.ms-excel", "application/octet-stream"],
  xlsx: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/octet-stream"],
  ppt: ["application/vnd.ms-powerpoint", "application/octet-stream"],
  pptx: ["application/vnd.openxmlformats-officedocument.presentationml.presentation", "application/octet-stream"],
  txt: ["text/plain"],
  csv: ["text/csv", "application/vnd.ms-excel"],
  epub: ["application/epub+zip", "application/octet-stream"],
  json: ["application/json"],
  md: ["text/markdown", "text/plain"],
  png: ["image/png"],
  jpg: ["image/jpeg"],
  jpeg: ["image/jpeg"],
  gif: ["image/gif"],
  webp: ["image/webp"],
  svg: ["image/svg+xml"],
  mp3: ["audio/mpeg"],
  wav: ["audio/wav", "audio/x-wav"],
  ogg: ["audio/ogg", "video/ogg"],
  m4a: ["audio/mp4", "audio/x-m4a"],
  flac: ["audio/flac"],
  mp4: ["video/mp4"],
  webm: ["video/webm"],
  mov: ["video/quicktime"],
};

export const IMAGE_EXTS = ["png", "jpg", "jpeg", "gif", "webp", "svg"];

export function extOf(name) {
  const parts = (name || "").toLowerCase().split(".");
  return parts.length > 1 ? parts.pop() : "";
}

export function validateProductFile(name, size, mime) {
  const ext = extOf(name);
  const allowed = PRODUCT_FILE_TYPES[ext];
  if (!allowed) return { ok: false, reason: "type" };
  if (size > MAX_PRODUCT_FILE_BYTES) return { ok: false, reason: "size" };
  if (size <= 0) return { ok: false, reason: "empty" };
  if (mime && !allowed.includes(mime) && !allowed.includes("application/octet-stream")) {
    // Strict for text/images/audio/video, lenient for archives (often octet-stream).
    return { ok: false, reason: "type" };
  }
  return { ok: true, ext };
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
