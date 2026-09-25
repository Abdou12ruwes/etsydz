import { NextResponse } from "next/server";
import { readJsonBody } from "@/lib/requestGuard";
import { requireUser } from "@/lib/serverAuth";
import {
  requireAdminUser,
  audit,
  wipeSellerStorage,
  deleteProductEverywhere,
  ordersForSeller,
  isUuid,
} from "@/lib/adminDelete";

// DELETE /api/admin/stores/[id] — permanent store removal (admin only).
// Body: { reason? }. Refuses when order history exists (manual review).
// Files (scoped prefix only) first, then products, then the store row
// (remaining dependents cascade). Audited with a summary.
export async function DELETE(request, { params }) {
  const auth = await requireUser(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { user, admin } = auth;
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "bad-request" }, { status: 400 });

  // L-11: bounded body reader; reason stays optional, oversized rejected.
  let body = {};
  const parsedBody = await readJsonBody(request);
  if (parsedBody.status === "too-large") {
    return NextResponse.json({ error: "too-large" }, { status: 413 });
  }
  if (parsedBody.status === "ok") {
    body = parsedBody.value;
  }

  try {
    await requireAdminUser(admin, user.id);
    const { data: seller } = await admin.from("sellers").select("*").eq("id", id).maybeSingle();
    if (!seller) return NextResponse.json({ error: "not-found" }, { status: 404 });

    const { data: prods } = await admin.from("products").select("*").eq("seller_id", id);
    const products = prods || [];
    const orderCount = await ordersForSeller(admin, id, products.map((p) => p.id));
    if (orderCount > 0) {
      return NextResponse.json({ error: "has-orders", orders: orderCount }, { status: 409 });
    }

    const removedFiles = await wipeSellerStorage(admin, id);
    let removedProducts = 0;
    for (const p of products) {
      await deleteProductEverywhere(admin, p);
      removedProducts += 1;
    }
    const { error: delErr } = await admin.from("sellers").delete().eq("id", id);
    if (delErr) return NextResponse.json({ error: "delete-failed" }, { status: 500 });

    await audit(admin, {
      adminId: user.id,
      entity_type: "store",
      entity_id: id,
      entity_name: `${seller.store_name} (/${seller.slug}) [${seller.status}] — ${removedProducts} products, ${removedFiles} files`,
      reason: body?.reason,
    });
    return NextResponse.json({ ok: true, products: removedProducts, files: removedFiles });
  } catch (e) {
    return NextResponse.json({ error: e.code || "failed" }, { status: e.status || 500 });
  }
}
