import { NextResponse } from "next/server";
import { requireUser } from "@/lib/serverAuth";
import { COMPLAINT_PUBLIC_COLS } from "@/lib/complaintValidation";

// Authenticated buyer: own complaints only (admin_notes never exposed).
export async function GET(request) {
  const auth = await requireUser(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { user, admin } = auth;
  const { data, error } = await admin
    .from("complaints")
    .select(COMPLAINT_PUBLIC_COLS)
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) return NextResponse.json({ error: "query-failed" }, { status: 500 });
  return NextResponse.json({ items: data || [] });
}
