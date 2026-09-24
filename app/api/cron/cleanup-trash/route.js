import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

const RETENTION_DAYS = 7;
const MESSAGE_RETENTION_DAYS = 7;

// Trash retention + closed-conversation message retention cleanup.
// Call on a schedule (cron) with CRON_SECRET:
//   GET /api/cron/cleanup-trash?secret=...  (or header x-cron-secret)
// Products trashed >7 days ago become archived; their Storage file is
// permanently deleted. Rows + analytics stay. Messages of conversations
// closed >7 days ago are permanently deleted; emptied closed conversations
// are removed too. Active conversations are never touched. Client timers
// are NOT cleanup.
export async function GET(request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "cron-not-configured" }, { status: 500 });
  const url = new URL(request.url);
  const provided = url.searchParams.get("secret") || request.headers.get("x-cron-secret");
  if (provided !== secret) return NextResponse.json({ error: "forbidden" }, { status: 403 });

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
