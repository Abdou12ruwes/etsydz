import { NextResponse } from "next/server";
import { requireUser } from "@/lib/serverAuth";
import { createNotification } from "@/lib/notifyServer";
import { COMPLAINT_STATUSES, COMPLAINT_PRIORITIES } from "@/lib/complaintValidation";

const STATUS_MESSAGES = {
  OPEN: "تم استلام شكواك",
  IN_PROGRESS: "تتم الآن مراجعة شكواك",
  RESOLVED: "تمت معالجة شكواك",
  CLOSED: "تم إغلاق الشكوى",
};

// Admin: update status/priority/notes of one complaint. Notifies the
// complainant (if registered) only when the status actually changes.
export async function PATCH(request, { params }) {
  const auth = await requireUser(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { user, admin } = auth;
  const { id } = await params;

  const { data: me } = await admin.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (!me || me.role !== "admin") return NextResponse.json({ error: "forbidden" }, { status: 403 });

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "bad-request" }, { status: 400 });
  }
  const patch = {};
  if (body.status !== undefined) {
    if (!COMPLAINT_STATUSES.includes(body.status)) return NextResponse.json({ error: "bad-status" }, { status: 400 });
    patch.status = body.status;
    if (body.status === "RESOLVED" || body.status === "CLOSED") {
      patch.resolved_at = new Date().toISOString();
    }
  }
  if (body.priority !== undefined) {
    if (!COMPLAINT_PRIORITIES.includes(body.priority)) return NextResponse.json({ error: "bad-priority" }, { status: 400 });
    patch.priority = body.priority;
  }
  if (body.admin_notes !== undefined) {
    patch.admin_notes = String(body.admin_notes || "").slice(0, 2000) || null;
  }
  if (Object.keys(patch).length === 0) return NextResponse.json({ error: "bad-request" }, { status: 400 });

  const { data: before } = await admin.from("complaints").select("id,user_id,status,complaint_number").eq("id", id).maybeSingle();
  if (!before) return NextResponse.json({ error: "not-found" }, { status: 404 });

  const { error } = await admin.from("complaints").update(patch).eq("id", id);
  if (error) return NextResponse.json({ error: "update-failed" }, { status: 500 });

  if (patch.status && patch.status !== before.status && before.user_id) {
    await createNotification(admin, {
      recipientId: before.user_id,
      type: "complaint_update",
      title: STATUS_MESSAGES[patch.status] || patch.status,
      message: `${before.complaint_number}`,
      productId: null,
      sellerId: null,
    });
  }
  return NextResponse.json({ ok: true });
}
