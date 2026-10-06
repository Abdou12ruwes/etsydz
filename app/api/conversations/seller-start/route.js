import { NextResponse } from "next/server";
import { readJsonBody, isUuidLike } from "@/lib/requestGuard";
import { requireUser, requireSeller } from "@/lib/serverAuth";

// Seller contacts the buyer of one of their orders (COD follow-up).
// Only for registered buyers (order.buyer_id must exist); guests are
// reachable by the phone number shown on the order. Finds the open
// thread for (buyer, store, product) or creates it. Ownership is
// derived server-side; sellers can never open other stores' threads.
export async function POST(request) {
  const auth = await requireUser(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { user, admin } = auth;

  const parsedBody = await readJsonBody(request);
  if (parsedBody.status === "too-large") {
    return NextResponse.json({ error: "too-large" }, { status: 413 });
  }
  if (parsedBody.status !== "ok") {
    return NextResponse.json({ error: "bad-request" }, { status: 400 });
  }
  const { orderId } = parsedBody.value || {};
  if (!orderId || !isUuidLike(orderId)) return NextResponse.json({ error: "bad-request" }, { status: 400 });

  const seller = await requireSeller(admin, user.id);
  if (!seller) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const { data: order } = await admin
    .from("orders")
    .select("id,buyer_id,seller_id,product_id")
    .eq("id", orderId)
    .maybeSingle();
  if (!order || order.seller_id !== seller.id || !order.buyer_id) {
    return NextResponse.json({ error: "not-eligible" }, { status: 403 });
  }

  const { data: existing } = await admin
    .from("conversations")
    .select("id")
    .eq("buyer_id", order.buyer_id)
    .eq("seller_id", seller.id)
    .eq("product_id", order.product_id)
    .eq("status", "open")
    .maybeSingle();
  if (existing) return NextResponse.json({ id: existing.id });

  const { data: created, error } = await admin
    .from("conversations")
    .insert({ buyer_id: order.buyer_id, seller_id: seller.id, product_id: order.product_id, status: "open" })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") {
      const { data: raced } = await admin
        .from("conversations")
        .select("id")
        .eq("buyer_id", order.buyer_id)
        .eq("seller_id", seller.id)
        .eq("product_id", order.product_id)
        .eq("status", "open")
        .maybeSingle();
      if (raced) return NextResponse.json({ id: raced.id });
    }
    return NextResponse.json({ error: "create-failed" }, { status: 500 });
  }
  return NextResponse.json({ id: created.id });
}
