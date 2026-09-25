import { NextResponse } from "next/server";
import { readJsonBody, isUuidLike } from "@/lib/requestGuard";
import { requireUser } from "@/lib/serverAuth";
import { createNotification } from "@/lib/notifyServer";

// Apply to an open, unexpired collaboration. Applicant is always the session
// user (never own post). One pending application enforced by partial unique
// index; 23505 maps to a clean duplicate error.
export async function POST(request) {
  const auth = await requireUser(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { user, admin } = auth;

  // L-11: bounded body reader (64KB cap) — never buffers unbounded input.
  const parsedBody = await readJsonBody(request);
  if (parsedBody.status === "too-large") {
    return NextResponse.json({ error: "too-large" }, { status: 413 });
  }
  if (parsedBody.status !== "ok") {
    return NextResponse.json({ error: "bad-request" }, { status: 400 });
  }
  const body = parsedBody.value;
  const { collaborationId, message, proposedBudget } = body || {};
  const text = typeof message === "string" ? message.trim().slice(0, 2000) : "";
  if (!collaborationId || !isUuidLike(collaborationId) || !text) return NextResponse.json({ error: "bad-request" }, { status: 400 });
  let budget = null;
  if (proposedBudget !== undefined && proposedBudget !== "" && proposedBudget !== null) {
    budget = Number(proposedBudget);
    if (!Number.isFinite(budget) || budget < 0) return NextResponse.json({ error: "bad-budget" }, { status: 400 });
  }

  const { data: post } = await admin.from("collaboration_posts").select("id,creator_id,title,status,expires_at").eq("id", collaborationId).maybeSingle();
  if (!post || post.status !== "open") return NextResponse.json({ error: "not-eligible" }, { status: 403 });
  if (post.expires_at && new Date(post.expires_at).getTime() <= Date.now()) {
    return NextResponse.json({ error: "not-eligible" }, { status: 403 });
  }
  if (post.creator_id === user.id) return NextResponse.json({ error: "own-post" }, { status: 400 });

  const { data, error } = await admin
    .from("collaboration_applications")
    .insert({ collaboration_id: post.id, applicant_id: user.id, message: text, proposed_budget: budget, status: "pending" })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") return NextResponse.json({ error: "duplicate" }, { status: 409 });
    return NextResponse.json({ error: "apply-failed" }, { status: 500 });
  }

  await createNotification(admin, {
    recipientId: post.creator_id,
    type: "collab_application",
    title: "New collaboration application",
    message: `${post.title}`.slice(0, 200),
    productId: null,
    sellerId: null,
  });
  return NextResponse.json({ ok: true, id: data.id });
}
