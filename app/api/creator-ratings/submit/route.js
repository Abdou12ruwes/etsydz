import { NextResponse } from "next/server";
import { readJsonBody, isUuidLike } from "@/lib/requestGuard";
import { requireUser } from "@/lib/serverAuth";

// One real rating per signed-in user per creator. Re-submitting updates the
// existing rating. The creator is re-derived from the public slug server-side.
export async function POST(request) {
  const parsedBody = await readJsonBody(request);
  if (parsedBody.status === "too-large") {
    return NextResponse.json({ error: "too-large" }, { status: 413 });
  }
  if (parsedBody.status !== "ok") {
    return NextResponse.json({ error: "bad-request" }, { status: 400 });
  }

  const auth = await requireUser(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { user, admin } = auth;

  const { slug, rating, comment } = parsedBody.value || {};
  if (typeof slug !== "string" || !/^[a-z0-9-]{3,40}$/.test(slug)) {
    return NextResponse.json({ error: "bad-request" }, { status: 400 });
  }
  const stars = Number(rating);
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) {
    return NextResponse.json({ error: "bad-rating" }, { status: 400 });
  }
  const text = typeof comment === "string" ? comment.trim().slice(0, 500) : "";

  const { data: creator } = await admin
    .from("creators")
    .select("id,user_id,status")
    .eq("slug", slug)
    .maybeSingle();
  if (!creator || creator.status !== "active" || creator.user_id === user.id) {
    return NextResponse.json({ error: "not-eligible" }, { status: 403 });
  }

  const { data: existing } = await admin
    .from("creator_ratings")
    .select("id")
    .eq("creator_id", creator.id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (existing) {
    const { error } = await admin
      .from("creator_ratings")
      .update({ rating: stars, comment: text || null })
      .eq("id", existing.id)
      .eq("user_id", user.id);
    if (error) return NextResponse.json({ error: "save-failed" }, { status: 500 });
    return NextResponse.json({ ok: true, id: existing.id });
  }

  const { data: row, error } = await admin
    .from("creator_ratings")
    .insert({
      creator_id: creator.id,
      user_id: user.id,
      rating: stars,
      comment: text || null,
    })
    .select("id")
    .single();
  if (error || !row) {
    if (error?.code === "23505") return NextResponse.json({ error: "already-submitted" }, { status: 409 });
    return NextResponse.json({ error: "save-failed" }, { status: 500 });
  }
  return NextResponse.json({ ok: true, id: row.id });
}
