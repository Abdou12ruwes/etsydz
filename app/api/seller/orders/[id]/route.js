import { NextResponse } from "next/server";
import { isUuidLike } from "@/lib/requestGuard";
import { requireUser, requireSeller } from "@/lib/serverAuth";

// DELETE /api/seller/orders/[id] — seller deletes an order from their own
// store (e.g. spam/fake COD orders). Ownership is derived server-side from
// the session; a seller can never delete another seller's order. RLS has
// no seller DELETE policy, so this service_role route is the only path.
export async function DELETE(request, { params }) {
  const auth = await requireUser(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { user, admin } = auth;
  const { id } = await params;
  if (!isUuidLike(id)) return NextResponse.json({ error: "bad-request" }, { status: 400 });

  const seller = await requireSeller(admin, user.id);
  if (!seller) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const { data: order } = await admin
    .from("orders")
    .select("id,seller_id")
    .eq("id", id)
    .maybeSingle();
  if (!order || order.seller_id !== seller.id) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const { error } = await admin.from("orders").delete().eq("id", id);
  if (error) return NextResponse.json({ error: "delete-failed" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
