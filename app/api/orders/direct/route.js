import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { readJsonBody } from "@/lib/requestGuard";
import { createNotification } from "@/lib/notifyServer";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Anti-fraud: one order per phone per product every 24 hours (same rule as
// landing orders).
const DAY_WINDOW_MS = 24 * 60 * 60 * 1000;
const DAY_MAX = 1;
const SPAM_WINDOW_MS = 60 * 60 * 1000;

// Layered spam mitigation (same caps as landing orders): volume is capped
// per product (rows, not identifiers — phone rotation cannot bypass it)
// and per source IP. No IP is persisted (in-memory log only).
const PRODUCT_GUEST_MAX = 20; // guest (buyer_id null) orders per product/hour
const PRODUCT_USER_MAX = 100; // authenticated orders per product/hour
const IP_WINDOW_MS = 10 * 60 * 1000;
const IP_MAX = 20; // order attempts per source IP per 10 minutes
const ipHits = new Map(); // ip -> array of epoch ms (best-effort, per instance)

// Server-observed source identifier: RIGHTMOST X-Forwarded-For entry (the
// one appended by the closest edge proxy), so a client-supplied fake entry
// can never override the real one. "" when unknown — other layers still
// apply in that case.
function sourceIp(request) {
  try {
    const xff = request.headers.get("x-forwarded-for") || "";
    const parts = xff.split(",").map((p) => p.trim()).filter(Boolean);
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

// Direct cash-on-delivery order from the product page (no landing page
// required). Price, seller and product are ALWAYS re-derived server-side;
// client price/seller values are ignored entirely. Authenticated buyers
// are linked when a valid Bearer token is provided, otherwise guest.
export async function POST(request) {
  const parsedBody = await readJsonBody(request);
  if (parsedBody.status === "too-large") {
    return NextResponse.json({ error: "too-large" }, { status: 413 });
  }
  if (parsedBody.status !== "ok") {
    return NextResponse.json({ error: "bad-request" }, { status: 400 });
  }
  const body = parsedBody.value;
  const {
    productSlug,
    fullName,
    phone,
    email,
    address,
    city,
    quantity,
    note,
  } = body || {};

  const name = typeof fullName === "string" ? fullName.trim().slice(0, 120) : "";
  const phoneNum = typeof phone === "string" ? phone.trim().slice(0, 40) : "";
  if (!productSlug || !name || !phoneNum) {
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

  // Resolve product + seller chain entirely server-side. Direct orders
  // cover physical (cash-on-delivery) and digital products.
  const { data: product } = await admin
    .from("products")
    .select("id,seller_id,price,currency,status,deleted_at,is_archived,product_type")
    .eq("slug", productSlug)
    .maybeSingle();
  if (
    !product ||
    product.status !== "published" ||
    product.deleted_at ||
    product.is_archived ||
    (product.product_type !== "physical" && product.product_type !== "digital")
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

  const unitPrice = Number(product.price);
  const total = Math.round(unitPrice * qty * 100) / 100;

  // Anti-fraud: one order per phone+product every 24 hours.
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
  // counts rows, not identifiers) + per-source IP throttle.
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

  const { data: order, error } = await admin
    .from("orders")
    .insert({
      landing_page_id: null,
      buyer_id: buyerId,
      seller_id: seller.id,
      product_id: product.id,
      buyer_name: name,
      buyer_phone: phoneNum,
      buyer_email: emailVal || null,
      buyer_address: String(address || "").trim().slice(0, 300) || null,
      buyer_city: String(city || "").trim().slice(0, 120) || null,
      buyer_note: String(note || "").trim().slice(0, 1000) || null,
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
    return NextResponse.json({ error: "create-failed" }, { status: 500 });
  }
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
    // Notification failure never fails the buyer's order.
  }
  return NextResponse.json({ ok: true, id: order.id, total_amount: total, currency: product.currency });
}
