import { NextResponse } from "next/server";
import { requireUser, requireSeller } from "@/lib/serverAuth";
import { COMPLAINT_PUBLIC_COLS } from "@/lib/complaintValidation";

// Seller: only complaints referencing their store/products/orders.
// General platform complaints are admin-only unless they reference the seller.
export async function GET(request) {
  const auth = await requireUser(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { user, admin } = auth;
  const seller = await requireSeller(admin, user.id);
  if (!seller) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const { data: myProducts } = await admin.from("products").select("id").eq("seller_id", seller.id);
  const productIds = (myProducts || []).map((p) => p.id);
  const { data: myOrders } = await admin.from("orders").select("id").eq("seller_id", seller.id);
  const orderIds = (myOrders || []).map((o) => o.id);

  const ors = [`seller_id.eq.${seller.id}`];
  if (productIds.length > 0) ors.push(`product_id.in.(${productIds.join(",")})`);
  if (orderIds.length > 0) ors.push(`order_id.in.(${orderIds.join(",")})`);

  const { data, error } = await admin
    .from("complaints")
    .select(COMPLAINT_PUBLIC_COLS)
    .or(ors.join(","))
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) return NextResponse.json({ error: "query-failed" }, { status: 500 });
  return NextResponse.json({ items: data || [] });
}
