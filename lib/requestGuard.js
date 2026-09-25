// L-11 request hardening: bounded JSON-body reader + shared UUID check.
//
// Why not request.text()/request.json(): those buffer the ENTIRE body
// before any size check runs. This reader enforces the byte cap
// INCREMENTALLY from request.body.getReader(), cancelling the stream the
// moment the running total exceeds the limit, so an arbitrarily large
// body can never be fully buffered. Raw Uint8Array.byteLength counts
// exact on-the-wire UTF-8 bytes; decoding + JSON.parse happen only after
// the size gate passes. Content-Length is an early-reject optimization
// only (absent/lying on chunked requests) — the stream loop is the real
// boundary. No dependency; Web Streams + TextDecoder work in both Next.js
// Node and Edge runtimes.
export const MAX_JSON_BYTES = 64 * 1024;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuidLike(v) {
  return typeof v === "string" && UUID_RE.test(v);
}

// Returns { status: "ok", value } | { status: "invalid" } |
// { status: "too-large" }. Callers preserve their own contracts:
// standard routes map invalid -> 400 and too-large -> 413, while
// routes with intentional tolerance (e.g. /api/track -> {}) keep it.
export async function readJsonBody(request, { maxBytes = MAX_JSON_BYTES } = {}) {
  try {
    // Fast path only: skip reading when a declared length already
    // exceeds the cap. Never trusted alone (chunked requests omit it).
    const cl = request.headers.get("content-length");
    if (cl !== null) {
      const n = Number(cl);
      if (Number.isFinite(n) && n > maxBytes) return { status: "too-large" };
    }
    const stream = request.body;
    if (!stream) return { status: "invalid" };
    const reader = stream.getReader();
    const chunks = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          // Connection teardown is best-effort.
        }
        return { status: "too-large" };
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(total);
    let off = 0;
    for (const c of chunks) {
      bytes.set(c, off);
      off += c.length;
    }
    const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    try {
      return { status: "ok", value: JSON.parse(text) };
    } catch {
      return { status: "invalid" };
    }
  } catch {
    return { status: "invalid" };
  }
}
