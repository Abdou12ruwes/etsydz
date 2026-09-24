import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { createNotification } from "@/lib/notifyServer";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SPAM_WINDOW_MS = 60 * 60 * 1000;
const SPAM_MAX = 5;

// Guest-capable order creation. Price, seller and landing ownership are
// ALWAYS re-derived server-side from the database; client price/seller
// values are ignored entirely. Authenticated buyers are linked when a
// valid Bearer token is provided, otherwise the order is a guest order.
export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "bad-request" }, { status: 400 });
  }
  const {
    landingSlug,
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
    .select("id,seller_id,product_id,is_published,order_fields")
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
  const unitPrice = Number(product.price);
  const total = Math.round(unitPrice * qty * 100) / 100;

  // Light anti-spam: cap orders per phone+product per hour.
  const since = new Date(Date.now() - SPAM_WINDOW_MS).toISOString();
  const { count: recent } = await admin
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("product_id", product.id)
    .eq("buyer_phone", phoneNum)
    .gte("created_at", since);
  if ((recent || 0) >= SPAM_MAX) {
    return NextResponse.json({ error: "rate-limited" }, { status: 429 });
  }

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
      buyer_note: fields.note === false ? null : String(note || "").trim().slice(0, 1000) || null,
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
