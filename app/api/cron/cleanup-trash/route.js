import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

const RETENTION_DAYS = 7;
const MESSAGE_RETENTION_DAYS = 7;

// Compare two secret strings in constant time. Returns false (instead of
// throwing) when the inputs differ in length.
function secretsEqual(a, b) {
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

// Trash retention + closed-conversation message retention cleanup.
// Call on a schedule (cron) with CRON_SECRET sent ONLY as a header:
//   GET /api/cron/cleanup-trash
//   Authorization: Bearer <CRON_SECRET>
// Query-string (?secret=...) and x-cron-secret transports are rejected so
// the secret never travels in URLs, logs, or request metadata.
// Products trashed >7 days ago become archived; their Storage file is
// permanently deleted. Rows + analytics stay. Messages of conversations
// closed >7 days ago are permanently deleted; emptied closed conversations
// are removed too. Active conversations are never touched. Client timers
// are NOT cleanup.
export async function GET(request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "cron-not-configured" }, { status: 500 });
  const url = new URL(request.url);
  // Fail closed: the secret must never appear in the URL.
  if (url.searchParams.has("secret")) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const header = request.headers.get("authorization") || "";
  const provided = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!provided || !secretsEqual(provided, secret)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: "misconfigured" }, { status: 500 });

  const cutoff = new Date(Date.now() - RETENTION_DAYS * 24 * 3600 * 1000).toISOString();
  const { data: expired, error } = await admin
    .from("products")
    .select("id,file_path")
    .eq("is_archived", false)
    .not("deleted_at", "is", null)
    .lt("deleted_at", cutoff)
    .limit(100);
  if (error) return NextResponse.json({ error: "query-failed" }, { status: 500 });

  let archived = 0;
  for (const p of expired || []) {
    try {
      if (p.file_path) {
        await admin.storage.from("product-files").remove([p.file_path]);
      }
      await admin
        .from("products")
        .update({ is_archived: true, file_path: null, file_size_bytes: null })
        .eq("id", p.id);
      archived += 1;
    } catch {
      // Continue with the next product; retry next cron run.
    }
  }

  // Closed-conversation message retention: permanently delete messages of
  // conversations closed more than MESSAGE_RETENTION_DAYS ago, then remove
  // closed conversations left with no messages. Open conversations and
  // their messages are never touched.
  let messagesPurged = 0;
  let conversationsRemoved = 0;
  try {
    const msgCutoff = new Date(Date.now() - MESSAGE_RETENTION_DAYS * 24 * 3600 * 1000).toISOString();
    const { data: oldClosed } = await admin
      .from("conversations")
      .select("id")
      .eq("status", "closed")
      .lt("closed_at", msgCutoff)
      .limit(100);
    for (const c of oldClosed || []) {
      try {
        const { count } = await admin
          .from("messages")
          .delete({ count: "exact" })
          .eq("conversation_id", c.id);
        messagesPurged += count || 0;
        const { count: left } = await admin
          .from("messages")
          .select("id", { count: "exact", head: true })
          .eq("conversation_id", c.id);
        if (!left) {
          await admin.from("conversations").delete().eq("id", c.id);
          conversationsRemoved += 1;
        }
      } catch {
        // Continue; retry next cron run.
      }
    }
  } catch {
    // Message retention failure must not fail trash cleanup reporting.
  }
  return NextResponse.json({ ok: true, archived, messagesPurged, conversationsRemoved });
}
