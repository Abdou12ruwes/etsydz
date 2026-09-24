import { NextResponse } from "next/server";
import { requireUser, requireSeller } from "@/lib/serverAuth";

const BUCKETS = ["product-images", "product-files"];

export async function POST(request) {
  const auth = await requireUser(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { user, admin } = auth;

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "bad-request" }, { status: 400 });
  }
  const { bucket, path } = body || {};
  if (!BUCKETS.includes(bucket) || typeof path !== "string") {
    return NextResponse.json({ error: "bad-request" }, { status: 400 });
  }
  if (path.includes("..") || !path.startsWith("sellers/")) {
    return NextResponse.json({ error: "bad-path" }, { status: 403 });
  }
  const sellerId = path.split("/")[1];
  const seller = await requireSeller(admin, user.id);
  if (!seller || seller.id !== sellerId) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const { error } = await admin.storage.from(bucket).remove([path]);
  if (error) return NextResponse.json({ error: "remove-failed" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
