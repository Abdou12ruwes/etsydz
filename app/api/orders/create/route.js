import { NextResponse } from "next/server";
import { readJsonBody } from "@/lib/requestGuard";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { createNotification } from "@/lib/notifyServer";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Anti-fraud: one order per phone per product every 24 hours. A buyer who
// just ordered cannot reorder the same product until a day passes.
const DAY_WINDOW_MS = 24 * 60 * 60 * 1000;
const DAY_MAX = 1;
const SPAM_WINDOW_MS = 60 * 60 * 1000;

// M-3 guest-order spam mitigation (defense in depth, all server-side):
// phone rotation alone must not bypass throttling, so volume is ALSO
// capped per product and per request source. No CAPTCHA provider exists
// in this project (still recommended as further hardening); no IP is
// stored (in-memory attempt log only, never persisted or logged).
const PRODUCT_GUEST_MAX = 20; // guest (buyer_id null) orders per product/hour
const PRODUCT_USER_MAX = 100; // authenticated orders per product/hour
const IP_WINDOW_MS = 10 * 60 * 1000;
const IP_MAX = 20; // order attempts per source IP per 10 minutes
const ipHits = new Map(); // ip -> array of epoch ms (best-effort, per instance)

// Server-observed source identifier. Takes the RIGHTMOST X-Forwarded-For
// entry (the one appended by the closest edge proxy) and ignores everything
// to its left, so a client-supplied fake entry can never override the real
// one under a single-edge-proxy deployment (e.g. Render in front of Node).
// If no forwarding header exists (direct Node), no source throttle applies;
// the phone + per-product database caps below still hold. Returns "" when
// unknown rather than trusting an arbitrary client header.
function sourceIp(request) {
  try {
    const xff = request.headers.get("x-forwarded-for") || "";
    const parts = xff
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length > 0) {
      const ip = parts[parts.length - 1].slice(0, 64);
      if (/^[0-9a-fA-F.:]+$/.test(ip)) return ip;
      return "";
    }
    return "";
  } catch {
    return "";
  }
}

function ipAllowed(ip) {
  if (!ip) return true; // unknown source: other layers still apply
  const now = Date.now();
  const arr = (ipHits.get(ip) || []).filter((t) => now - t < IP_WINDOW_MS);
  if (arr.length >= IP_MAX) return false;
  arr.push(now);
  if (ipHits.size > 5000) {
    const oldest = [...ipHits.entries()].sort((a, b) => a[1][0] - b[1][0])[0];
    ipHits.delete(oldest[0]);
  }
  ipHits.set(ip, arr);
  return true;
}

// Guest-capable order creation. Price, seller and landing ownership are
// ALWAYS re-derived server-side from the database; client price/seller
// values are ignored entirely. Authenticated buyers are linked when a
// valid Bearer token is provided, otherwise the order is a guest order.
export async function POST(request) {
  // L-11: bounded body reader (64KB cap) — never buffers unbounded input.
  const parsedBody = await readJsonBody(request);
  if (parsedBody.status === "too-large") {
    return NextResponse.json({ error: "too-large" }, { status: 413 });
  }
  if (parsedBody.status !== "ok") {
    return NextResponse.json({ error: "bad-request" }, { status: 400 });
  }
  const body = parsedBody.value;
  const {
    landingSlug,
    fullName,
    phone,
    email,
    address,
    city,
    quantity,
    delivery,
    note,
  } = body || {};

  const name = typeof fullName === "string" ? fullName.trim().slice(0, 120) : "";
  const phoneNum = typeof phone === "string" ? phone.trim().slice(0, 40) : "";
  if (!landingSlug || !name || !phoneNum) {
    return NextResponse.json({ error: "bad-request" }, { status: 400 });
  }
  const qty = Number(quantity);
  if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
    return NextResponse.json({ error: "bad-quantity" }, { status: 400 });
  }
  const emailVal = typeof email === "string" ? email.trim().slice(0, 160) : "";
  if (emailVal && !EMAIL_RE.test(emailVal)) {
    return NextResponse.json({ error: "bad-email" }, { status: 400 });
  }

  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: "misconfigured" }, { status: 500 });

  // Optional buyer link: validate token if provided, never trust client ids.
  let buyerId = null;
  const header = request.headers.get("authorization") || "";
  if (header.startsWith("Bearer ")) {
    try {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      const probe = createClient(url, anon, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { data } = await probe.auth.getUser(header.slice(7));
      if (data?.user) buyerId = data.user.id;
    } catch {
      // Guest order continues without a buyer link.
    }
  }

  // Resolve landing + product + seller chain entirely server-side.
  const { data: landing } = await admin
    .from("landing_pages")
    .select("id,seller_id,product_id,is_published,order_fields,sections")
    .eq("slug", landingSlug)
    .maybeSingle();
  if (!landing || !landing.is_published) {
    return NextResponse.json({ error: "not-eligible" }, { status: 403 });
  }
  const { data: product } = await admin
    .from("products")
    .select("id,seller_id,price,currency,status,deleted_at,is_archived")
    .eq("id", landing.product_id)
    .maybeSingle();
  if (
    !product ||
    product.status !== "published" ||
    product.deleted_at ||
    product.is_archived ||
    product.seller_id !== landing.seller_id
  ) {
    return NextResponse.json({ error: "not-eligible" }, { status: 403 });
  }
  const { data: seller } = await admin
    .from("sellers")
    .select("id,user_id,status,closed_at")
    .eq("id", product.seller_id)
    .maybeSingle();
  if (!seller || seller.status !== "approved" || seller.closed_at) {
    return NextResponse.json({ error: "not-eligible" }, { status: 403 });
  }

  // Honor seller-disabled optional fields by dropping them server-side.
  const fields = landing.order_fields || {};
  // Shipping is set by the seller per delivery method (sections JSON) and
  // re-derived here — the client total is never trusted.
  const sections = landing.sections && typeof landing.sections === "object" ? landing.sections : {};
  const shipHome = Math.max(0, Number(sections.shipping_home) || 0);
  const shipOffice = Math.max(0, Number(sections.shipping_office) || 0);
  const shipping = delivery === "office" ? shipOffice : shipHome;
  const unitPrice = Number(product.price);
  const total = Math.round((unitPrice * qty + shipping) * 100) / 100;

  // Anti-fraud: one order per phone+product every 24 hours. Layers below
  // (per-product volume caps, per-source throttle) still apply on top.
  const since = new Date(Date.now() - DAY_WINDOW_MS).toISOString();
  const { count: recent } = await admin
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("product_id", product.id)
    .eq("buyer_phone", phoneNum)
    .gte("created_at", since);
  if ((recent || 0) >= DAY_MAX) {
    return NextResponse.json({ error: "too-soon" }, { status: 429 });
  }

  // Per-product volume cap (unbypassable by rotating phones/emails: it
  // counts rows, not identifiers). Guests share a lower budget than
  // authenticated buyers, whose accounts are traceable.
  const hourSince = new Date(Date.now() - SPAM_WINDOW_MS).toISOString();
  const { count: productRecent } = await admin
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("product_id", product.id)
    .gte("created_at", hourSince);
  const productCap = buyerId ? PRODUCT_USER_MAX : PRODUCT_GUEST_MAX;
  if ((productRecent || 0) >= productCap) {
    return NextResponse.json({ error: "rate-limited" }, { status: 429 });
  }

  if (!ipAllowed(sourceIp(request))) {
    return NextResponse.json({ error: "rate-limited" }, { status: 429 });
  }

  const noteBase = String(note || "").trim().slice(0, 900);
  const noteWithShip = shipping > 0 ? `${noteBase} · شحن: ${shipping} ${product.currency}`.replace(/^ · /, "") : noteBase;
  const { data: order, error } = await admin
    .from("orders")
    .insert({
      landing_page_id: landing.id,
      buyer_id: buyerId,
      seller_id: seller.id,
      product_id: product.id,
      buyer_name: name,
      buyer_phone: phoneNum,
      buyer_email: fields.email === false ? null : emailVal || null,
      buyer_address: fields.address === false ? null : String(address || "").trim().slice(0, 300) || null,
      buyer_city: fields.city === false ? null : String(city || "").trim().slice(0, 120) || null,
      buyer_note: fields.note === false ? null : noteWithShip || null,
      quantity: qty,
      unit_price: unitPrice,
      total_amount: total,
      amount: total,
      currency: product.currency,
      status: "NEW",
    })
    .select("id")
    .single();
  if (error || !order) {
    console.error("[orders/create] insert failed:", error?.code || null, error?.message || null);
    return NextResponse.json({ error: "create-failed" }, { status: 500 });
  }
  // Atomic-with-order seller notification: only after a successful insert.
  // Recipient derived from the verified product owner. A notification
  // failure never fails the buyer's order.
  try {
    await createNotification(admin, {
      recipientId: seller.user_id,
      type: "order_update",
      title: "طلب جديد وصل لمنتجك",
      message: `لديك طلب جديد من أحد العملاء. رقم الطلب: ${order.id.slice(0, 8)} — ${name} — ${total} ${product.currency}`,
      productId: product.id,
      sellerId: seller.id,
    });
  } catch {
    console.error("[orders/create] notify failed for order", order.id);
  }
  return NextResponse.json({ ok: true, id: order.id, total_amount: total, currency: product.currency });
}
