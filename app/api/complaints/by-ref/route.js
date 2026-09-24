import { NextResponse } from "next/server";
import { requireUser } from "@/lib/serverAuth";
import { COMPLAINT_PUBLIC_COLS } from "@/lib/complaintValidation";

// Single complaint by reference number. Owner-only (admins use the admin API).
export async function GET(request) {
  const auth = await requireUser(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { user, admin } = auth;
  const ref = new URL(request.url).searchParams.get("ref");
  if (!ref) return NextResponse.json({ error: "bad-request" }, { status: 400 });
  const { data } = await admin
    .from("complaints")
    .select(COMPLAINT_PUBLIC_COLS)
    .eq("complaint_number", ref)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!data) return NextResponse.json({ error: "not-found" }, { status: 404 });
  return NextResponse.json({ item: data });
}
