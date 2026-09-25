import { NextResponse } from "next/server";
import { readJsonBody } from "@/lib/requestGuard";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

const COOKIE = "etsydz_vid";
const DEDUPE_SECONDS = 60;
const EVENTS = new Set([
  "page_view", "product_view", "store_view", "search",
  "favorite", "follow", "contact_seller", "download", "checkout_click",
]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Privacy-conscious first-party visit tracking. The visitor id lives in an
// httpOnly cookie the browser sends automatically; client JS never sees it.
// Same visitor+page+event within DEDUPE_SECONDS is recorded once, so
// refreshes don't inflate unique counts. Writes use service_role because
// the table has NO client insert policy (visitors can't write directly).
export async function POST(request) {
  // L-11: bounded body reader (64KB cap). Malformed JSON keeps the
  // intentional {} fallback contract; only oversized bodies are rejected.
  const parsedBody = await readJsonBody(request);
  if (parsedBody.status === "too-large") {
    return NextResponse.json({ error: "too-large" }, { status: 413 });
  }
  const body = parsedBody.status === "ok" ? parsedBody.value : {};
  const event = EVENTS.has(body?.event) ? body.event : "page_view";
  let page = typeof body?.page === "string" ? body.page.slice(0, 500) : "/";
  if (!page.startsWith("/")) page = "/";

  let visitorId = request.cookies.get(COOKIE)?.value || "";
  if (!UUID_RE.test(visitorId)) {
    visitorId = crypto.randomUUID();
  }

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const since = new Date(Date.now() - DEDUPE_SECONDS * 1000).toISOString();
      const { data: recent } = await admin
        .from("site_analytics")
        .select("id")
        .eq("visitor_id", visitorId)
        .eq("event_type", event)
        .eq("page_path", page)
        .gte("created_at", since)
        .limit(1);
      if (!recent || recent.length === 0) {
        await admin.from("site_analytics").insert({
          visitor_id: visitorId,
          event_type: event,
          page_path: page,
        });
      }
    } catch {
      // Tracking is best-effort; never fail the request.
    }
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, visitorId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 90 * 24 * 3600,
  });
  return res;
}
