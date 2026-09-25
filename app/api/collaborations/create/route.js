import { NextResponse } from "next/server";
import { readJsonBody, isUuidLike } from "@/lib/requestGuard";
import { requireUser } from "@/lib/serverAuth";
import { validateCollabInput } from "@/lib/collabValidation";

// Create an opportunity. Creator is always the session user; an optional
// seller link must belong to them. No contact details are stored on posts.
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
  const checked = validateCollabInput(body);
  if (checked.error) return NextResponse.json({ error: checked.error }, { status: 400 });

  let sellerId = null;
  if (body?.seller_id) {
    // L-11: UUID shape first (existing bad-seller contract preserved).
    if (!isUuidLike(body.seller_id)) return NextResponse.json({ error: "bad-seller" }, { status: 400 });
    const { data: own } = await admin.from("sellers").select("id").eq("id", body.seller_id).eq("user_id", user.id).maybeSingle();
    if (!own) return NextResponse.json({ error: "bad-seller" }, { status: 400 });
    sellerId = own.id;
  }
  let categoryId = null;
  if (body?.category_id) {
    // L-11: UUID shape first (existing bad-category contract preserved).
    if (!isUuidLike(body.category_id)) return NextResponse.json({ error: "bad-category" }, { status: 400 });
    const { data: cat } = await admin.from("categories").select("id").eq("id", body.category_id).maybeSingle();
    if (!cat) return NextResponse.json({ error: "bad-category" }, { status: 400 });
    categoryId = cat.id;
  }

  const { data, error } = await admin
    .from("collaboration_posts")
    .insert({
      creator_id: user.id,
      seller_id: sellerId,
      title: checked.title,
      description: checked.description,
      collaboration_type: checked.collaboration_type,
      product_type: checked.product_type,
      category_id: categoryId,
      budget_min: checked.budget_min,
      budget_max: checked.budget_max,
      currency: "DZD",
      location: checked.location,
      remote_allowed: checked.remote_allowed,
      status: "open",
      expires_at: checked.expiresAt,
    })
    .select("id")
    .single();
  if (error || !data) return NextResponse.json({ error: "create-failed" }, { status: 500 });
  return NextResponse.json({ ok: true, id: data.id });
}
