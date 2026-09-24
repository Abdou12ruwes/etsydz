import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

const RETENTION_DAYS = 7;

// Trash retention cleanup. Call on a schedule (cron) with CRON_SECRET:
//   GET /api/cron/cleanup-trash?secret=...  (or header x-cron-secret)
// Products trashed >7 days ago become archived; their Storage file is
// permanently deleted. Rows + analytics stay. Client timers are NOT cleanup.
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
  return NextResponse.json({ ok: true, archived });
}
