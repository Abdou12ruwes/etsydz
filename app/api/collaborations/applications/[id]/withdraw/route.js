import { NextResponse } from "next/server";
import { isUuidLike } from "@/lib/requestGuard";
import { requireUser } from "@/lib/serverAuth";

// Withdraw own PENDING application. Accepted/rejected rows are terminal
// from the applicant side (creator decides those).
export async function POST(request, { params }) {
  const auth = await requireUser(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { user, admin } = auth;
  const { id } = await params;
  // L-11: path id must be a UUID before any database use.
  if (!isUuidLike(id)) return NextResponse.json({ error: "bad-request" }, { status: 400 });

  const { data: app } = await admin
    .from("collaboration_applications")
    .select("id,applicant_id,status")
    .eq("id", id)
    .maybeSingle();
  if (!app) return NextResponse.json({ error: "not-found" }, { status: 404 });
  if (app.applicant_id !== user.id) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  if (app.status !== "pending") return NextResponse.json({ error: "not-pending" }, { status: 409 });

  const { error } = await admin
    .from("collaboration_applications")
    .update({ status: "withdrawn" })
    .eq("id", id)
    .eq("status", "pending");
  if (error) return NextResponse.json({ error: "withdraw-failed" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
