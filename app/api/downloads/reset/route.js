import { NextResponse } from "next/server";
import { requireUser, requireSeller } from "@/lib/serverAuth";

// Reset a product's download allowance (e.g. after its file was deleted and
// replaced). Seller ownership is derived server-side from the session; a
// seller can never reset another seller's product. No schema changes.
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
  const { productId } = body || {};
  if (!productId) return NextResponse.json({ error: "bad-request" }, { status: 400 });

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
