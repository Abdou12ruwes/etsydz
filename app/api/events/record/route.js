import { NextResponse } from "next/server";
import { readJsonBody } from "@/lib/requestGuard";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

const COOKIE = "etsydz_eid";
const DEDUPE_SECONDS = 60;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KINDS = new Set(["product_view", "buy_click", "landing_event"]);
const LP_EVENTS = new Set(["view", "view_content", "cta_click", "checkout_init", "purchase", "order_submitted"]);

// Per-target hourly volume caps (generous for legitimate traffic; they
// bound how much one product/landing can be inflated per hour).
const VIEW_MAX_HR = 1000;
const CLICK_MAX_HR = 300;
const LP_MAX_HR = 1000;

// Best-effort per-source cap (per instance, memory-only, never persisted).
const IP_WINDOW_MS = 60 * 1000;
const IP_MAX = 60;
const ipHits = new Map();

// M-4 analytics ingestion: the ONLY writer of product_views / buy_clicks /
// landing_page_events (direct anonymous INSERT policies are removed).
// Every event is validated against the database (product/landing must
// exist and be publicly eligible); user_id comes from an optional,
// validated Bearer token and is never trusted from the body.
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
  const kind = KINDS.has(body?.kind) ? body.kind : null;
  if (!kind) return NextResponse.json({ error: "bad-request" }, { status: 400 });

  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: "misconfigured" }, { status: 500 });

  // Optional buyer link: validated token only, guests continue as null.
  let userId = null;
  const header = request.headers.get("authorization") || "";
  if (header.startsWith("Bearer ")) {
    try {
      const probe = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { data } = await probe.auth.getUser(header.slice(7));
      if (data?.user) userId = data.user.id;
    } catch {
      // Guest event continues without a user link.
    }
  }

  // Visitor identity for dedupe: httpOnly cookie, never client-readable.
  let visitorId = request.cookies.get(COOKIE)?.value || "";
  if (!UUID_RE.test(visitorId)) visitorId = crypto.randomUUID();

  // Source throttle: rightmost X-Forwarded-For entry only (see M-3).
  const ip = (() => {
    try {
      const parts = (request.headers.get("x-forwarded-for") || "").split(",").map((p) => p.trim()).filter(Boolean);
      const last = parts.length > 0 ? parts[parts.length - 1].slice(0, 64) : "";
      return /^[0-9a-fA-F.:]+$/.test(last) ? last : "";
    } catch {
      return "";
    }
  })();
  if (ip) {
    const now = Date.now();
    const arr = (ipHits.get(ip) || []).filter((t) => now - t < IP_WINDOW_MS);
    if (arr.length >= IP_MAX) return NextResponse.json({ error: "rate-limited" }, { status: 429 });
    arr.push(now);
    if (ipHits.size > 5000) {
      const oldest = [...ipHits.entries()].sort((a, b) => a[1][0] - b[1][0])[0];
      ipHits.delete(oldest[0]);
    }
    ipHits.set(ip, arr);
  }

  const sinceDedupe = new Date(Date.now() - DEDUPE_SECONDS * 1000).toISOString();
  const sinceHour = new Date(Date.now() - 3600 * 1000).toISOString();
  let insert = null;
  let dedupeQuery = null;
  let capQuery = null;
  let capMax = 0;
  let table = null;

  if (kind === "product_view" || kind === "buy_click") {
    const slug = typeof body?.productSlug === "string" ? body.productSlug : "";
    if (!slug) return NextResponse.json({ error: "bad-request" }, { status: 400 });
    const { data: product } = await admin
      .from("products")
      .select("id,seller_id,status,deleted_at,is_archived")
      .eq("slug", slug)
      .maybeSingle();
    if (!product || product.status !== "published" || product.deleted_at || product.is_archived) {
      return NextResponse.json({ error: "not-eligible" }, { status: 403 });
    }
    const { data: seller } = await admin
      .from("sellers")
      .select("id,status,closed_at")
      .eq("id", product.seller_id)
      .maybeSingle();
    if (!seller || seller.status !== "approved" || seller.closed_at) {
      return NextResponse.json({ error: "not-eligible" }, { status: 403 });
    }
    if (kind === "product_view") {
      insert = { product_id: product.id, user_id: userId, visitor_id: visitorId };
      dedupeQuery = admin.from("product_views").select("id").eq("product_id", product.id).eq("visitor_id", visitorId).gte("created_at", sinceDedupe).limit(1);
      capQuery = admin.from("product_views").select("id", { count: "exact", head: true }).eq("product_id", product.id).gte("created_at", sinceHour);
      capMax = VIEW_MAX_HR;
    } else {
      insert = { product_id: product.id, seller_id: product.seller_id, user_id: userId, visitor_id: visitorId };
      dedupeQuery = admin.from("buy_clicks").select("id").eq("product_id", product.id).eq("visitor_id", visitorId).gte("created_at", sinceDedupe).limit(1);
      capQuery = admin.from("buy_clicks").select("id", { count: "exact", head: true }).eq("product_id", product.id).gte("created_at", sinceHour);
      capMax = CLICK_MAX_HR;
    }
    table = kind === "product_view" ? "product_views" : "buy_clicks";
  } else {    const slug = typeof body?.landingSlug === "string" ? body.landingSlug : "";
    const event = LP_EVENTS.has(body?.event) ? body.event : null;
    if (!slug || !event) return NextResponse.json({ error: "bad-request" }, { status: 400 });
    const { data: lp } = await admin.from("landing_pages").select("id,is_published").eq("slug", slug).maybeSingle();
    if (!lp || !lp.is_published) return NextResponse.json({ error: "not-eligible" }, { status: 403 });
    insert = { landing_page_id: lp.id, event, user_id: userId, visitor_id: visitorId };
    dedupeQuery = admin.from("landing_page_events").select("id").eq("landing_page_id", lp.id).eq("event", event).eq("visitor_id", visitorId).gte("created_at", sinceDedupe).limit(1);
    capQuery = admin.from("landing_page_events").select("id", { count: "exact", head: true }).eq("landing_page_id", lp.id).gte("created_at", sinceHour);
    capMax = LP_MAX_HR;
    table = "landing_page_events";
  }

  // Dedupe: same visitor + target + event within the window is recorded
  // once (mirrors the /api/track pattern). Cookie rotation is possible,
  // but then the IP cap and per-target volume caps still bind the attacker.
  try {
    const { data: recent } = await dedupeQuery;
    if (recent && recent.length > 0) return respondOk(visitorId, true);
  } catch {
    // Dedupe failure must not block legitimate analytics.
  }

  try {
    const { count } = await capQuery;
    if ((count || 0) >= capMax) return NextResponse.json({ error: "rate-limited" }, { status: 429 });
  } catch {
    // Cap-check failure must not block legitimate analytics.
  }

  try {
    const { error } = await admin.from(table).insert(insert);
    if (error) return NextResponse.json({ error: "record-failed" }, { status: 500 });
  } catch {
    return NextResponse.json({ error: "record-failed" }, { status: 500 });
  }
  return respondOk(visitorId, false);
}

function respondOk(visitorId, deduped) {
  const res = NextResponse.json({ ok: true, deduped });
  res.cookies.set(COOKIE, visitorId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 90 * 24 * 3600,
  });
  return res;
}
