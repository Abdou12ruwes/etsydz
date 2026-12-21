import { NextResponse } from "next/server";
import { readJsonBody } from "@/lib/requestGuard";
import { requireUser, requireSeller } from "@/lib/serverAuth";

const BUCKETS = ["product-images"];

export async function POST(request) {
  const auth = await requireUser(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { user, admin } = auth;

  // L-11: bounded body reader (64KB cap) — never buffers unbounded input.
  const parsedBody = await readJsonBody(request);
  if (parsedBody.status === "too-large") {
    return NextResponse.json({ error: "too-large" }, { status: 413 });
  }
  if (parsedBody.status !== "ok") {
    return NextResponse.json({ error: "bad-request" }, { status: 400 });
  }
  const body = parsedBody.value;
  const { bucket, path } = body || {};
  if (!BUCKETS.includes(bucket) || typeof path !== "string") {
    return NextResponse.json({ error: "bad-request" }, { status: 400 });
  }
  if (path.includes("..") || !(path.startsWith("sellers/") || path.startsWith("creators/"))) {
    return NextResponse.json({ error: "bad-path" }, { status: 403 });
  }
  if (path.startsWith("creators/")) {
    // Creator uploads: the folder must be the caller's own uid.
    if (path.split("/")[1] !== user.id) {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }
  } else {
    const sellerId = path.split("/")[1];
    const seller = await requireSeller(admin, user.id);
    if (!seller || seller.id !== sellerId) {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }
  }
  const { error } = await admin.storage.from(bucket).remove([path]);
  if (error) return NextResponse.json({ error: "remove-failed" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
