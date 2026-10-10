import { NextResponse } from "next/server";
import { readJsonBody, isUuidLike } from "@/lib/requestGuard";
import { requireUser } from "@/lib/serverAuth";
import { createNotification } from "@/lib/notifyServer";

// Instant-publish product reviews. New reviews are stored as `approved`
// right away (there is no moderation queue in the dashboard), one per
// (product, user). Authors can edit their own review; ownership and the
// target product are always re-derived server-side.
export async function POST(request) {
  const parsedBody = await readJsonBody(request);
  if (parsedBody.status === "too-large") {
    return NextResponse.json({ error: "too-large" }, { status: 413 });
  }
  if (parsedBody.status !== "ok") {
    return NextResponse.json({ error: "bad-request" }, { status: 400 });
  }
  const auth = await requireUser(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { user, admin } = auth;

  const { productId, rating, comment } = parsedBody.value || {};
  if (!isUuidLike(productId)) {
    return NextResponse.json({ error: "bad-request" }, { status: 400 });
  }
  const stars = Number(rating);
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) {
    return NextResponse.json({ error: "bad-rating" }, { status: 400 });
  }
  const text = typeof comment === "string" ? comment.trim().slice(0, 1000) : "";

  // Only live published products can be reviewed.
  const { data: product } = await admin
    .from("products")
    .select("id,seller_id,status,deleted_at,is_archived")
    .eq("id", productId)
    .maybeSingle();
  if (!product || product.status !== "published" || product.deleted_at || product.is_archived) {
    return NextResponse.json({ error: "not-eligible" }, { status: 403 });
  }

  const { data: existing } = await admin
    .from("reviews")
    .select("id")
    .eq("product_id", productId)
    .eq("user_id", user.id)
    .maybeSingle();

  let id;
  if (existing) {
    const { error } = await admin
      .from("reviews")
      .update({ rating: stars, comment: text || null, status: "approved" })
      .eq("id", existing.id)
      .eq("user_id", user.id);
    if (error) {
      console.error("[reviews/submit] update failed:", error.code || null, error.message || null);
      return NextResponse.json({ error: "save-failed" }, { status: 500 });
    }
    id = existing.id;
  } else {
    const { data: row, error } = await admin
      .from("reviews")
      .insert({
        product_id: productId,
        user_id: user.id,
        rating: stars,
        comment: text || null,
        status: "approved",
      })
      .select("id")
      .single();
    if (error || !row) {
      if (error?.code === "23505") return NextResponse.json({ error: "already-submitted" }, { status: 409 });
      console.error("[reviews/submit] insert failed:", error?.code || null, error?.message || null);
      return NextResponse.json({ error: "save-failed" }, { status: 500 });
    }
    id = row.id;
    // Notify the seller about the new visible review (best-effort).
    try {
      const { data: seller } = await admin
        .from("sellers")
        .select("user_id")
        .eq("id", product.seller_id)
        .maybeSingle();
      if (seller?.user_id) {
        await createNotification(admin, {
          recipientId: seller.user_id,
          type: "review",
          title: "تقييم جديد لمنتجك",
          message: `حصل منتجك على تقييم ${stars}/5 من أحد العملاء.`,
          productId,
          sellerId: product.seller_id,
        });
      }
    } catch {
      // Notification failure never fails the review.
    }
  }
  return NextResponse.json({ ok: true, id });
}
