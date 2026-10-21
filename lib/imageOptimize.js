"use client";

// Client-side image optimization before upload. Converts JPEG/PNG/WebP to
// WebP via the Canvas API, downsizes oversized images and preserves
// transparency. Runs entirely in the browser — no server-side processing.
//
// Never trusts file extensions: the reported MIME type is checked first,
// then the browser must actually decode the bytes before any conversion.

export const MAX_INPUT_BYTES = 5 * 1024 * 1024; // reject originals above 5 MB
export const MAX_DIMENSION = 1600; // resize beyond this, keep aspect ratio
export const WEBP_QUALITY = 0.82;
export const JPEG_FALLBACK_QUALITY = 0.85;

const SUPPORTED_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const EXT_BY_MIME = {
  "image/webp": "webp",
  "image/png": "png",
  "image/jpeg": "jpg",
};

function decodeImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("decode-failed"));
    };
    img.src = url;
  });
}

function encode(canvas, mime, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("encode-failed"))),
      mime,
      quality
    );
  });
}

// Returns { file, skipped, originalSize, optimizedSize, width, height, format }.
// Throws { reason: "type" | "size" | "empty" | "unsupported" }.
export async function optimizeImage(file, options = {}) {
  const maxBytes = options.maxBytes ?? MAX_INPUT_BYTES;
  const maxDimension = options.maxDimension ?? MAX_DIMENSION;
  const quality = options.quality ?? WEBP_QUALITY;

  if (typeof window === "undefined" || typeof document === "undefined") {
    throw { reason: "unsupported" };
  }
  const mime = String(file.type || "").toLowerCase();
  // Reject GIF/SVG/unknown types up front — GIF would lose its animation and
  // SVG is vector data the canvas pipeline must not silently rasterize.
  if (mime && !SUPPORTED_MIMES.has(mime)) throw { reason: "type" };
  if (!file.size || file.size <= 0) throw { reason: "empty" };
  if (file.size > maxBytes) throw { reason: "size" };

  // Decode check: a renamed .txt or a corrupt file fails here regardless of
  // its extension.
  let img;
  try {
    img = await decodeImage(file);
  } catch {
    throw { reason: "type" };
  }
  const width = img.naturalWidth;
  const height = img.naturalHeight;
  if (!width || !height) throw { reason: "type" };

  // Downscale only; never enlarge.
  const scale = Math.min(1, maxDimension / Math.max(width, height));
  const targetW = Math.max(1, Math.round(width * scale));
  const targetH = Math.max(1, Math.round(height * scale));
  const resized = scale < 1;

  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw { reason: "unsupported" };
  ctx.drawImage(img, 0, 0, targetW, targetH);
  img.src = ""; // release the decoded bitmap early

  // Preferred output: WebP. Browsers that cannot encode WebP silently return
  // another type (or null) — fall back to PNG for sources that may carry
  // transparency, JPEG otherwise.
  const mayHaveAlpha = mime !== "image/jpeg";
  let outMime = "image/webp";
  let blob = await encode(canvas, outMime, quality).catch(() => null);
  if (!blob || String(blob.type).toLowerCase() !== outMime) {
    outMime = mayHaveAlpha ? "image/png" : "image/jpeg";
    blob = await encode(canvas, outMime, outMime === "image/jpeg" ? JPEG_FALLBACK_QUALITY : undefined);
  }
  canvas.width = 0; // free the backing buffer
  if (!blob) throw { reason: "unsupported" };

  // Keep the original when it is already the smaller suitable file (within
  // dimension limits and a known type so the stored extension stays honest).
  if (!resized && mime && blob.size >= file.size) {
    return {
      file,
      skipped: true,
      originalSize: file.size,
      optimizedSize: file.size,
      width,
      height,
      format: mime,
    };
  }

  const base = (file.name || "image").replace(/\.[^.]+$/, "") || "image";
  const outFile = new File([blob], `${base}.${EXT_BY_MIME[outMime]}`, {
    type: outMime,
    lastModified: Date.now(),
  });
  return {
    file: outFile,
    skipped: false,
    originalSize: file.size,
    optimizedSize: blob.size,
    width: targetW,
    height: targetH,
    format: outMime,
  };
}
