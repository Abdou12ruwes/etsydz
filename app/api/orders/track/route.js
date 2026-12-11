import { NextResponse } from "next/server";
import { readJsonBody } from "@/lib/requestGuard";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

// Guest order tracking by phone number. Returns only safe display fields
// for the most recent orders placed with that exact phone number. No auth
// required (guests have no accounts); throttled per source to prevent
// phone-number enumeration.
const IP_WINDOW_MS = 10 * 60 * 1000;
const IP_MAX = 10;
const ipHits = new Map();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function sourceIp(request) {
  try {
    const xff = request.headers.get("x-forwarded-for") || "";
    const parts = xff.split(",").map((p) => p.trim()).filter(Boolean);
    if (parts.length > 0) {
      const ip = parts[parts.length - 1].slice(0, 64);
      if (/^[0-9a-fA-F.:]+$/.test(ip)) return ip;
    }
    return "";
  } catch {
    return "";
  }
}

function ipAllowed(ip) {
  if (!ip) return true;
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

export async function POST(request) {
  const parsedBody = await readJsonBody(request);
  if (parsedBody.status === "too-large") {
    return NextResponse.json({ error: "too-large" }, { status: 413 });
  }
  if (parsedBody.status !== "ok") {
    return NextResponse.json({ error: "bad-request" }, { status: 400 });
  }
  const raw = typeof parsedBody.value?.phone === "string" ? parsedBody.value.phone.trim().slice(0, 160) : "";
  const isEmail = raw.includes("@");
  let query;
  if (isEmail) {
    if (!EMAIL_RE.test(raw)) {
      return NextResponse.json({ error: "bad-identifier" }, { status: 400 });
    }
  } else {
    const digits = raw.replace(/[^0-9]/g, "");
    if (digits.length < 9 || digits.length > 15) {
      return NextResponse.json({ error: "bad-identifier" }, { status: 400 });
    }
  }
  if (!ipAllowed(sourceIp(request))) {
    return NextResponse.json({ error: "rate-limited" }, { status: 429 });
  }

  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: "misconfigured" }, { status: 500 });

  let q = admin
    .from("orders")
    .select("id,product_id,seller_id,status,quantity,total_amount,currency,created_at,buyer_phone")
    .order("created_at", { ascending: false })
    .limit(20);
  if (isEmail) {
    // Escape LIKE wildcards: ilike must match the address LITERALLY, or a
    // caller could probe other people's orders with % / _ patterns.
    const escaped = raw.replace(/[\\%_]/g, (m) => `\\${m}`);
    q = q.ilike("buyer_email", escaped);
  } else {
    // Exact match plus a spaceless variant (the order form allows spaces).
    const noSpace = raw.replace(/\s+/g, "");
    q = q.in("buyer_phone", raw === noSpace ? [raw] : [raw, noSpace]);
  }
  const { data: rows } = await q;
  if (!rows || rows.length === 0) return NextResponse.json({ ok: true, orders: [] });

  const [{ data: prods }, { data: sellers }] = await Promise.all([
    admin.from("products").select("id,title").in("id", [...new Set(rows.map((o) => o.product_id))]),
    admin.from("sellers").select("id,store_name").in("id", [...new Set(rows.map((o) => o.seller_id))]),
  ]);
  const titles = {};
  for (const p of prods || []) titles[p.id] = p.title;
  const stores = {};
  for (const s of sellers || []) stores[s.id] = s.store_name;

  return NextResponse.json({
    ok: true,
    orders: rows.map((o) => ({
      id: o.id.slice(0, 8),
      status: o.status,
      quantity: o.quantity,
      total: o.total_amount,
      currency: o.currency,
      created_at: o.created_at,
      product: titles[o.product_id] || null,
      store: stores[o.seller_id] || null,
    })),
  });
}
