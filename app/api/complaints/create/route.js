import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { createNotification } from "@/lib/notifyServer";
import { validateComplaintInput, complaintNumber } from "@/lib/complaintValidation";

const GUEST_MAX = 3;
const USER_MAX = 10;
const WINDOW_MS = 60 * 60 * 1000;

// Guest + authenticated complaint filing. Identity (if any) comes from an
// optional Bearer token; guests file with name/email. Rate-limited
// server-side by email (guests) or user id. Notifies all admins.
export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "bad-request" }, { status: 400 });
  }
  const checked = validateComplaintInput(body);
  if (checked.error) return NextResponse.json({ error: checked.error }, { status: 400 });
  const { name, email, phone, category, subject, message } = checked;
  const { productSlug, sellerSlug, orderId } = body || {};

  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: "misconfigured" }, { status: 500 });

  // Optional auth: link the complaint when a valid token is provided.
  let userId = null;
  let userRole = "guest";
  const header = request.headers.get("authorization") || "";
  if (header.startsWith("Bearer ")) {
    try {
      const probe = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { data } = await probe.auth.getUser(header.slice(7));
      if (data?.user) {
        userId = data.user.id;
        const { data: own } = await admin.from("sellers").select("id").eq("user_id", userId).limit(1);
        userRole = own && own.length > 0 ? "seller" : "buyer";
      }
    } catch {
      // Continue as guest.
    }
  }

  // Resolve optional references (existence only; never trusted blindly).
  let productId = null;
  let sellerId = null;
  let orderRowId = null;
  if (productSlug) {
    const { data: p } = await admin.from("products").select("id,seller_id").eq("slug", productSlug).maybeSingle();
    if (!p) return NextResponse.json({ error: "bad-product" }, { status: 400 });
    productId = p.id;
    sellerId = p.seller_id;
  }
  if (sellerSlug) {
    const { data: s } = await admin.from("sellers").select("id").eq("slug", sellerSlug).maybeSingle();
    if (!s) return NextResponse.json({ error: "bad-seller" }, { status: 400 });
    sellerId = s.id;
  }
  if (orderId) {
    const { data: o } = await admin.from("orders").select("id,buyer_id,seller_id").eq("id", orderId).maybeSingle();
    if (!o) return NextResponse.json({ error: "bad-order" }, { status: 400 });
    if (userId && o.buyer_id !== userId) {
      const { data: own } = await admin.from("sellers").select("id").eq("user_id", userId);
      if (!(own || []).some((s) => s.id === o.seller_id)) {
        return NextResponse.json({ error: "bad-order" }, { status: 400 });
      }
    }
    orderRowId = o.id;
    if (!sellerId) sellerId = o.seller_id;
  }

  // Server-side anti-spam (counts only; IP never stored or exposed).
  const since = new Date(Date.now() - WINDOW_MS).toISOString();
  if (userId) {
    const { count } = await admin.from("complaints").select("id", { count: "exact", head: true }).eq("user_id", userId).gte("created_at", since);
    if ((count || 0) >= USER_MAX) return NextResponse.json({ error: "rate-limited" }, { status: 429 });
  } else {
    const { count } = await admin.from("complaints").select("id", { count: "exact", head: true }).eq("email", email).gte("created_at", since);
    if ((count || 0) >= GUEST_MAX) return NextResponse.json({ error: "rate-limited" }, { status: 429 });
  }

  let number = null;
  let created = null;
  for (let i = 0; i < 5 && !created; i++) {
    number = complaintNumber();
    const { data, error } = await admin
      .from("complaints")
      .insert({
        complaint_number: number,
        user_id: userId,
        user_role: userRole,
        name,
        email,
        phone,
        category,
        subject,
        message,
        product_id: productId,
        seller_id: sellerId,
        order_id: orderRowId,
        status: "OPEN",
        priority: category === "fraud" ? "HIGH" : "NORMAL",
      })
      .select("id")
      .single();
    if (!error && data) {
      created = data;
    } else if (!error || error.code !== "23505") {
      return NextResponse.json({ error: "create-failed" }, { status: 500 });
    }
  }
  if (!created) return NextResponse.json({ error: "create-failed" }, { status: 500 });

  // Notify every admin (in-app). Failure never fails the complaint.
  try {
    const { data: admins } = await admin.from("profiles").select("id").eq("role", "admin");
    for (const a of admins || []) {
      await createNotification(admin, {
        recipientId: a.id,
        type: "complaint_new",
        title: "New complaint received",
        message: `${number} — ${subject}`.slice(0, 200),
        productId,
        sellerId,
      });
    }
  } catch {
    // Best-effort.
  }
  return NextResponse.json({ ok: true, number });
}
