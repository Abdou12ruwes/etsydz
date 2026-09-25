import { NextResponse } from "next/server";
import { requireUser } from "@/lib/serverAuth";
import { requireAdminUser, isUuid } from "@/lib/adminDelete";

// GET /api/admin/stores/[id]/impact — deletion impact preview (admin only).
// Counts everything the delete would touch. No modifications.
export async function GET(request, { params }) {
  const auth = await requireUser(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { user, admin } = auth;
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "bad-request" }, { status: 400 });

  try {
    await requireAdminUser(admin, user.id);
    const { data: seller } = await admin
      .from("sellers")
      .select("id,store_name,slug,status")
      .eq("id", id)
      .maybeSingle();
    if (!seller) return NextResponse.json({ error: "not-found" }, { status: 404 });

    const { data: prods } = await admin.from("products").select("id,status").eq("seller_id", id);
    const productIds = (prods || []).map((p) => p.id);
    const published = (prods || []).filter((p) => p.status === "published").length;

    const counts = { products: productIds.length, published };
    const tables = [
      ["variants", "product_variants", "product_id", productIds],
      ["reviews", "reviews", "product_id", productIds],
      ["favorites", "favorites", "product_id", productIds],
      ["views", "product_views", "product_id", productIds],
      ["buy_clicks", "buy_clicks", "product_id", productIds],
      ["downloads", "product_downloads", "product_id", productIds],
    ];
    for (const [key, table, col, ids] of tables) {
      if (ids.length === 0) {
        counts[key] = 0;
        continue;
      }
      const { count } = await admin.from(table).select("id", { count: "exact", head: true }).in(col, ids);
      counts[key] = count || 0;
    }
    const singles = [
      ["follows", "follows", "seller_id"],
      ["conversations", "conversations", "seller_id"],
      ["landing_pages", "landing_pages", "seller_id"],
      ["notifications", "notifications", "seller_id"],
      ["orders", "orders", "seller_id"],
    ];
    for (const [key, table, col] of singles) {
      const { count } = await admin.from(table).select("id", { count: "exact", head: true }).eq(col, id);
      counts[key] = count || 0;
    }
    {
      const convIds = await admin.from("conversations").select("id").eq("seller_id", id);
      const ids = (convIds.data || []).map((c) => c.id);
      if (ids.length > 0) {
        const { count } = await admin.from("messages").select("id", { count: "exact", head: true }).in("conversation_id", ids);
        counts.messages = count || 0;
      } else {
        counts.messages = 0;
      }
    }
    // Storage files under the seller prefix in both buckets.
    let files = 0;
    for (const bucket of ["product-images", "product-files"]) {
      try {
        const { data } = await admin.storage.from(bucket).list(`sellers/${id}`, { limit: 1000 });
        files += (data || []).filter((e) => e.id !== null || e.metadata).length;
      } catch {
        // Best-effort count only.
      }
    }
    counts.files = files;
    return NextResponse.json({ ok: true, seller, counts, blocked: counts.orders > 0 });
  } catch (e) {
    return NextResponse.json({ error: e.code || "failed" }, { status: e.status || 500 });
  }
}
