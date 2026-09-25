import { NextResponse } from "next/server";
import { readJsonBody } from "@/lib/requestGuard";
import { requireUser } from "@/lib/serverAuth";
import { requireAdminUser, audit, deleteProductEverywhere, isUuid } from "@/lib/adminDelete";

// DELETE /api/admin/products/[id] — permanent product removal (admin only).
// Body: { reason? }. Guards: valid id, exists, no orders. Cleans its own
// storage files, then the row (dependents cascade). Audited.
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
    const { data: product } = await admin.from("products").select("*").eq("id", id).maybeSingle();
    if (!product) return NextResponse.json({ error: "not-found" }, { status: 404 });
    const { data: seller } = await admin.from("sellers").select("store_name").eq("id", product.seller_id).maybeSingle();
    const summary = await deleteProductEverywhere(admin, product);
    await audit(admin, {
      adminId: user.id,
      entity_type: "product",
      entity_id: id,
      entity_name: `${product.title} (${seller?.store_name || "?"}) [${product.status}]`,
      reason: body?.reason,
    });
    return NextResponse.json({ ok: true, ...summary });
  } catch (e) {
    return NextResponse.json({ error: e.code || "failed" }, { status: e.status || 500 });
  }
}
