import { NextResponse } from "next/server";
import { readJsonBody, isUuidLike } from "@/lib/requestGuard";
import { requireUser } from "@/lib/serverAuth";
import { createNotification } from "@/lib/notifyServer";

// Anti-abuse: a single follow/review/buy_click must not be replayed into
// unlimited notification rows + emails (email bombing the seller, burning
// the Resend quota). Two layers, both server-side:
//   1. Per-caller attempt cap (in-memory, per instance).
//   2. Dedupe: at most one notification per recipient+type+target per day.
const DEDUPE_WINDOW_MS = 24 * 60 * 60 * 1000;
const CALLER_WINDOW_MS = 10 * 60 * 1000;
const CALLER_MAX = 30;
const callerHits = new Map(); // userId -> array of epoch ms

function callerAllowed(userId) {
  const now = Date.now();
  const arr = (callerHits.get(userId) || []).filter((t) => now - t < CALLER_WINDOW_MS);
  if (arr.length >= CALLER_MAX) return false;
  arr.push(now);
  if (callerHits.size > 5000) {
    const oldest = [...callerHits.entries()].sort((a, b) => a[1][0] - b[1][0])[0];
    callerHits.delete(oldest[0]);
  }
  callerHits.set(userId, arr);
  return true;
}

// True when the same recipient already got this notification type for the
// same target within the window (the triggering event itself was already
// validated by the caller's branch above).
async function recentlyNotified(admin, { recipientId, type, productId, sellerId }) {
  const cutoff = new Date(Date.now() - DEDUPE_WINDOW_MS).toISOString();
  let q = admin
    .from("notifications")
    .select("id")
    .eq("recipient_user_id", recipientId)
    .eq("type", type)
    .gte("created_at", cutoff)
    .limit(1);
  q = productId ? q.eq("product_id", productId) : q.is("product_id", null);
  q = sellerId ? q.eq("seller_id", sellerId) : q.is("seller_id", null);
  const { data } = await q.maybeSingle();
  return Boolean(data);
}

// Create a seller notification after validating the triggering event.
// Titles/messages are server-composed; client text is ignored to prevent
// spoofing. In-app notification always works; email is best-effort.
export async function POST(request) {
  const auth = await requireUser(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { user, admin } = auth;
  if (!callerAllowed(user.id)) {
    return NextResponse.json({ error: "rate-limited" }, { status: 429 });
  }

  // L-11: bounded body reader (64KB cap) — never buffers unbounded input.
  const parsedBody = await readJsonBody(request);
  if (parsedBody.status === "too-large") {
    return NextResponse.json({ error: "too-large" }, { status: 413 });
  }
  if (parsedBody.status !== "ok") {
    return NextResponse.json({ error: "bad-request" }, { status: 400 });
  }
  const body = parsedBody.value;
  const { type, productId, sellerId } = body || {};

  const sellerOf = async (product_id) => {
    const { data: p } = await admin.from("products").select("id,title,seller_id").eq("id", product_id).maybeSingle();
    if (!p) return null;
    const { data: s } = await admin.from("sellers").select("id,user_id,store_name").eq("id", p.seller_id).maybeSingle();
    return s ? { product: p, seller: s } : null;
  };

  try {
    if (type === "follow") {
      // L-11: UUID shape first.
      if (!sellerId || !isUuidLike(sellerId)) return NextResponse.json({ error: "bad-request" }, { status: 400 });
      const { data: f } = await admin.from("follows").select("id").eq("seller_id", sellerId).eq("user_id", user.id).maybeSingle();
      if (!f) return NextResponse.json({ error: "no-event" }, { status: 400 });
      const { data: s } = await admin.from("sellers").select("id,user_id,store_name").eq("id", sellerId).maybeSingle();
      if (!s || s.user_id === user.id) return NextResponse.json({ ok: true });
      if (await recentlyNotified(admin, { recipientId: s.user_id, type, productId: null, sellerId })) {
        return NextResponse.json({ ok: true });
      }
      await createNotification(admin, { recipientId: s.user_id, type, title: "New follower", message: `Your store ${s.store_name} has a new follower.`, sellerId });
      return NextResponse.json({ ok: true });
    }

    if (type === "review" || type === "buy_click") {
      // L-11: UUID shape first.
      if (!productId || !isUuidLike(productId)) return NextResponse.json({ error: "bad-request" }, { status: 400 });
      const table = type === "review" ? "reviews" : "buy_clicks";
      const { data: row } = await admin.from(table).select("id").eq("product_id", productId).eq("user_id", user.id).limit(1).maybeSingle();
      if (!row) return NextResponse.json({ error: "no-event" }, { status: 400 });
      const ctx = await sellerOf(productId);
      if (!ctx || ctx.seller.user_id === user.id) return NextResponse.json({ ok: true });
      if (await recentlyNotified(admin, { recipientId: ctx.seller.user_id, type, productId, sellerId: ctx.seller.id })) {
        return NextResponse.json({ ok: true });
      }
      const isReview = type === "review";
      await createNotification(admin, {
        recipientId: ctx.seller.user_id,
        type,
        title: isReview ? "New review" : "New Buy Now click",
        message: isReview
          ? `Your product ${ctx.product.title} received a new review.`
          : `Someone clicked Buy Now on ${ctx.product.title}.`,
        productId,
        sellerId: ctx.seller.id,
      });
      return NextResponse.json({ ok: true });
    }

    // Owner stock alerts: the caller must own the product AND the stock
    // condition must currently hold in the database (prevents forged alerts).
    // The notification goes to the owner themselves as a reminder record.
    if (type === "low_stock" || type === "out_of_stock") {
      // L-11: UUID shape first.
      if (!productId || !isUuidLike(productId)) return NextResponse.json({ error: "bad-request" }, { status: 400 });
      const ctx = await sellerOf(productId);
      if (!ctx || ctx.seller.user_id !== user.id) return NextResponse.json({ error: "forbidden" }, { status: 403 });
      const { data: cur } = await admin.from("products").select("stock_quantity").eq("id", productId).maybeSingle();
      const q = cur?.stock_quantity ?? 0;
      const holds = type === "low_stock" ? q > 0 && q <= 5 : q <= 0;
      if (!holds) return NextResponse.json({ ok: true });
      await createNotification(admin, {
        recipientId: ctx.seller.user_id,
        type,
        title: type === "low_stock" ? "Low stock" : "Out of stock",
        message: `${ctx.product.title}: ${type === "low_stock" ? `only ${q} left` : "out of stock"}.`,
        productId,
        sellerId: ctx.seller.id,
      });
      return NextResponse.json({ ok: true });
    }

    // Admin-originated events: caller must actually be admin (server-checked).
    const adminTypes = new Set([
      "product_published", "product_unpublished", "product_status",
      "store_approved", "store_rejected", "store_suspended", "store_reopened",
    ]);
    if (adminTypes.has(type)) {
      const { data: me } = await admin.from("profiles").select("role").eq("id", user.id).maybeSingle();
      if (!me || me.role !== "admin") return NextResponse.json({ error: "forbidden" }, { status: 403 });
      let recipientId = null;
      let title = type;
      let message = "";
      if (sellerId && !productId) {
        const { data: s } = await admin.from("sellers").select("id,user_id,store_name").eq("id", sellerId).maybeSingle();
        if (!s) return NextResponse.json({ error: "bad-request" }, { status: 400 });
        recipientId = s.user_id;
        const map = {
          store_approved: ["Store approved", `Your store ${s.store_name} is now approved.`],
          store_rejected: ["Store rejected", `Your store ${s.store_name} was not approved.`],
          store_suspended: ["Store suspended", `Your store ${s.store_name} is suspended.`],
          store_reopened: ["Store reopened", `Your store ${s.store_name} is open again.`],
        };
        [title, message] = map[type] || [type, ""];
      } else if (productId) {
        const ctx = await sellerOf(productId);
        if (!ctx) return NextResponse.json({ error: "bad-request" }, { status: 400 });
        recipientId = ctx.seller.user_id;
        const map = {
          product_published: ["Product published", `${ctx.product.title} is now public.`],
          product_unpublished: ["Product unpublished", `${ctx.product.title} was unpublished by moderation.`],
          product_status: ["Product status changed", `${ctx.product.title} status was updated.`],
        };
        [title, message] = map[type] || [type, ""];
      } else {
        return NextResponse.json({ error: "bad-request" }, { status: 400 });
      }
      await createNotification(admin, { recipientId, type, title, message, productId: productId || null, sellerId: sellerId || null });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "bad-type" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
