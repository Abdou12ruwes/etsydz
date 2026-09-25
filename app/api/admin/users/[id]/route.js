import { NextResponse } from "next/server";
import { readJsonBody } from "@/lib/requestGuard";
import { requireUser } from "@/lib/serverAuth";
import {
  requireAdminUser,
  audit,
  wipeSellerStorage,
  deleteProductEverywhere,
  ordersForUser,
  isUuid,
} from "@/lib/adminDelete";

// DELETE /api/admin/users/[id] — permanent account removal (admin only).
// Body: { reason? }. Blocks self-deletion and last-admin deletion.
// Seller stores are cleaned first (same guards as store deletion), then
// auth.admin.deleteUser cascades the profile. Audited.
export async function DELETE(request, { params }) {
  const auth = await requireUser(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { user, admin } = auth;
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "bad-request" }, { status: 400 });
  if (id === user.id) return NextResponse.json({ error: "self-delete" }, { status: 403 });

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
    const { data: target } = await admin.from("profiles").select("id,full_name,role").eq("id", id).maybeSingle();
    if (!target) return NextResponse.json({ error: "not-found" }, { status: 404 });
    if (target.role === "admin") {
      const { count } = await admin.from("profiles").select("id", { count: "exact", head: true }).eq("role", "admin");
      if ((count || 0) <= 1) return NextResponse.json({ error: "last-admin" }, { status: 403 });
    }

    const { data: sellers } = await admin.from("sellers").select("id,store_name,slug,status").eq("user_id", id);
    const sellerIds = (sellers || []).map((s) => s.id);
    const orderCount = await ordersForUser(admin, id, sellerIds);
    if (orderCount > 0) {
      return NextResponse.json({ error: "has-orders", orders: orderCount }, { status: 409 });
    }

    let removedProducts = 0;
    let removedFiles = 0;
    for (const s of sellers || []) {
      const { data: prods } = await admin.from("products").select("*").eq("seller_id", s.id);
      for (const p of prods || []) {
        await deleteProductEverywhere(admin, p);
        removedProducts += 1;
      }
      removedFiles += await wipeSellerStorage(admin, s.id);
      const { error: storeErr } = await admin.from("sellers").delete().eq("id", s.id);
      if (storeErr) return NextResponse.json({ error: "delete-failed" }, { status: 500 });
    }

    const { error: authErr } = await admin.auth.admin.deleteUser(id);
    if (authErr) return NextResponse.json({ error: "delete-failed" }, { status: 500 });

    await audit(admin, {
      adminId: user.id,
      entity_type: "account",
      entity_id: id,
      entity_name: `${target.full_name || "?"} [${target.role}] — ${sellerIds.length} stores, ${removedProducts} products, ${removedFiles} files`,
      reason: body?.reason,
    });
    return NextResponse.json({ ok: true, stores: sellerIds.length, products: removedProducts, files: removedFiles });
  } catch (e) {
    return NextResponse.json({ error: e.code || "failed" }, { status: e.status || 500 });
  }
}
