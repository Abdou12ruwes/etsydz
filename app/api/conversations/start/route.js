import { NextResponse } from "next/server";
import { readJsonBody } from "@/lib/requestGuard";
import { requireUser } from "@/lib/serverAuth";

// Start (or resume) a product conversation. Buyer comes from the session,
// seller/product from the database. Sellers cannot message their own store.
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
  const { productSlug } = body || {};
  if (!productSlug) return NextResponse.json({ error: "bad-request" }, { status: 400 });

  const { data: product } = await admin
    .from("products")
    .select("id,seller_id,status,deleted_at,is_archived")
    .eq("slug", productSlug)
    .maybeSingle();
  if (!product || product.status !== "published" || product.deleted_at || product.is_archived) {
    return NextResponse.json({ error: "not-eligible" }, { status: 403 });
  }
  const { data: seller } = await admin
    .from("sellers")
    .select("id,user_id,status,closed_at")
    .eq("id", product.seller_id)
    .maybeSingle();
  if (!seller || seller.status !== "approved" || seller.closed_at) {
    return NextResponse.json({ error: "not-eligible" }, { status: 403 });
  }
  if (seller.user_id === user.id) {
    return NextResponse.json({ error: "own-store" }, { status: 400 });
  }

  const { data: existing } = await admin
    .from("conversations")
    .select("id")
    .eq("buyer_id", user.id)
    .eq("seller_id", seller.id)
    .eq("product_id", product.id)
    .eq("status", "open")
    .maybeSingle();
  if (existing) return NextResponse.json({ id: existing.id });

  const { data: created, error } = await admin
    .from("conversations")
    .insert({ buyer_id: user.id, seller_id: seller.id, product_id: product.id, status: "open" })
    .select("id")
    .single();
  if (error) {
    // Partial unique index: a concurrent request opened it first.
    if (error.code === "23505") {
      const { data: raced } = await admin
        .from("conversations")
        .select("id")
        .eq("buyer_id", user.id)
        .eq("seller_id", seller.id)
        .eq("product_id", product.id)
        .eq("status", "open")
        .maybeSingle();
      if (raced) return NextResponse.json({ id: raced.id });
    }
    return NextResponse.json({ error: "create-failed" }, { status: 500 });
  }
  return NextResponse.json({ id: created.id });
}
