// Server-only admin deletion helpers (service_role). NEVER import from
// client components. Every operation targets ONE exact entity id, verifies
// admin server-side, guards order history, and writes an audit record.
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(v) {
  return typeof v === "string" && UUID_RE.test(v);
}

export async function requireAdminUser(admin, userId) {
  const { data: me } = await admin.from("profiles").select("id,role").eq("id", userId).maybeSingle();
  if (!me || me.role !== "admin") {
    const err = new Error("forbidden");
    err.code = "forbidden";
    throw err;
  }
  return me;
}

export async function audit(admin, { adminId, entity_type, entity_id, entity_name, reason }) {
  await admin.from("admin_audit_logs").insert({
    admin_id: adminId,
    entity_type,
    entity_id,
    entity_name: entity_name ? String(entity_name).slice(0, 200) : null,
    reason: reason ? String(reason).slice(0, 500) : null,
  });
}

function fail(code, status = 400) {
  const err = new Error(code);
  err.code = code;
  err.status = status;
  throw err;
}

// Scoped storage wipe: ONLY objects under sellers/{sellerId}/ in the two
// known buckets. Never a whole bucket.
export async function wipeSellerStorage(admin, sellerId) {
  let removed = 0;
  for (const bucket of ["product-images", "product-files"]) {
    let page = 0;
    for (;;) {
      const { data, error } = await admin.storage.from(bucket).list(`sellers/${sellerId}`, {
        limit: 100,
        offset: page * 100,
      });
      if (error || !data || data.length === 0) break;
      // list() returns names relative to the prefix; recurse into folders.
      const paths = [];
      for (const entry of data) {
        if (entry.id === null && !entry.metadata) {
          // Folder placeholder: list deeper.
          const sub = await admin.storage.from(bucket).list(`sellers/${sellerId}/${entry.name}`, { limit: 1000 });
          for (const f of sub.data || []) {
            if (f.id !== null || f.metadata) paths.push(`sellers/${sellerId}/${entry.name}/${f.name}`);
          }
        } else {
          paths.push(`sellers/${sellerId}/${entry.name}`);
        }
      }
      if (paths.length === 0) break;
      const { error: delErr } = await admin.storage.from(bucket).remove(paths);
      if (delErr) fail("storage-failed", 500);
      removed += paths.length;
      page += 1;
      if (page > 50) break;
    }
  }
  return removed;
}

function scopedPaths(sellerId, paths) {
  return (paths || []).filter(
    (p) => typeof p === "string" && p.startsWith(`sellers/${sellerId}/`) && !p.includes("..")
  );
}

export async function ordersForProduct(admin, productId) {
  const { count } = await admin.from("orders").select("id", { count: "exact", head: true }).eq("product_id", productId);
  return count || 0;
}

export async function ordersForSeller(admin, sellerId, productIds) {
  let total = 0;
  {
    const { count } = await admin.from("orders").select("id", { count: "exact", head: true }).eq("seller_id", sellerId);
    total += count || 0;
  }
  if (productIds.length > 0) {
    const { count } = await admin.from("orders").select("id", { count: "exact", head: true }).in("product_id", productIds);
    // Orders counted here also match seller_id in the normal model; use max to avoid double counting.
    total = Math.max(total, count || 0);
  }
  return total;
}

export async function ordersForUser(admin, userId, sellerIds) {
  const { count: bought } = await admin.from("orders").select("id", { count: "exact", head: true }).eq("buyer_id", userId);
  let sold = 0;
  if (sellerIds.length > 0) {
    const { count } = await admin.from("orders").select("id", { count: "exact", head: true }).in("seller_id", sellerIds);
    sold = count || 0;
  }
  return (bought || 0) + sold;
}

// Delete ONE product: guard orders, remove its own files, delete variants
// explicitly, then the row (remaining dependents cascade per schema).
export async function deleteProductEverywhere(admin, product) {
  const orderCount = await ordersForProduct(admin, product.id);
  if (orderCount > 0) fail("has-orders", 409);

  const sellerId = product.seller_id;
  const files = scopedPaths(sellerId, [
    product.file_path,
    ...(Array.isArray(product.images) ? product.images : []),
  ]);
  // Images are public-bucket URLs or paths: only delete bare storage paths.
  const imagePaths = files.filter((p) => !p.startsWith("http"));
  if (product.file_path) {
    if (!product.file_path.startsWith(`sellers/${sellerId}/`)) fail("bad-path", 500);
    const { error } = await admin.storage.from("product-files").remove([product.file_path]);
    if (error) fail("storage-failed", 500);
  }
  if (imagePaths.length > 0) {
    const { error } = await admin.storage.from("product-images").remove(imagePaths);
    if (error) fail("storage-failed", 500);
  }

  await admin.from("product_variants").delete().eq("product_id", product.id);
  const { error } = await admin.from("products").delete().eq("id", product.id);
  if (error) fail("delete-failed", 500);
  return { filesRemoved: (product.file_path ? 1 : 0) + imagePaths.length };
}
