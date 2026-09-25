import { NextResponse } from "next/server";
import { readJsonBody, isUuidLike } from "@/lib/requestGuard";
import { requireUser, requireSeller } from "@/lib/serverAuth";

// Reset a product's download allowance (e.g. after its file was deleted and
// replaced). Seller ownership is derived server-side from the session; a
// seller can never reset another seller's product. No schema changes.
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
  const { productId } = body || {};
  if (!productId || !isUuidLike(productId)) return NextResponse.json({ error: "bad-request" }, { status: 400 });

  const seller = await requireSeller(admin, user.id);
  if (!seller) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const { data: product } = await admin
    .from("products")
    .select("id,seller_id")
    .eq("id", productId)
    .maybeSingle();
  if (!product || product.seller_id !== seller.id) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const { error } = await admin
    .from("product_downloads")
    .delete()
    .eq("product_id", productId);
  if (error) return NextResponse.json({ error: "reset-failed" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
