import { NextResponse } from "next/server";
import { readJsonBody, isUuidLike } from "@/lib/requestGuard";
import { requireUser } from "@/lib/serverAuth";
import { createNotification } from "@/lib/notifyServer";

// Creator accepts/rejects a pending application. Only pending rows may
// transition; accepted rows can never be withdrawn or re-decided.
// On accept: links (or reuses) a conversation between creator and applicant
// through the existing messaging tables, plus a system message.
export async function POST(request, { params }) {
  const auth = await requireUser(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { user, admin } = auth;
  const { id } = await params;
  // L-11: path id must be a UUID before any database use.
  if (!isUuidLike(id)) return NextResponse.json({ error: "bad-request" }, { status: 400 });

  // L-11: bounded body reader (64KB cap) — never buffers unbounded input.
  const parsedBody = await readJsonBody(request);
  if (parsedBody.status === "too-large") {
    return NextResponse.json({ error: "too-large" }, { status: 413 });
  }
  if (parsedBody.status !== "ok") {
    return NextResponse.json({ error: "bad-request" }, { status: 400 });
  }
  const body = parsedBody.value;
  const decision = body?.decision;
  if (decision !== "accepted" && decision !== "rejected") {
    return NextResponse.json({ error: "bad-request" }, { status: 400 });
  }

  const { data: app } = await admin.from("collaboration_applications").select("*").eq("id", id).maybeSingle();
  if (!app) return NextResponse.json({ error: "not-found" }, { status: 404 });
  if (app.status !== "pending") return NextResponse.json({ error: "not-pending" }, { status: 409 });
  const { data: post } = await admin.from("collaboration_posts").select("id,creator_id,title,seller_id,product_id").eq("id", app.collaboration_id).maybeSingle();
  if (!post || post.creator_id !== user.id) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const { error } = await admin.from("collaboration_applications").update({ status: decision }).eq("id", id).eq("status", "pending");
  if (error) return NextResponse.json({ error: "decide-failed" }, { status: 500 });

  await createNotification(admin, {
    recipientId: app.applicant_id,
    type: decision === "accepted" ? "collab_accepted" : "collab_rejected",
    title: decision === "accepted" ? "Application accepted" : "Application declined",
    message: `${post.title}`.slice(0, 200),
    productId: post.product_id,
    sellerId: post.seller_id,
  });

  let conversationId = null;
  if (decision === "accepted") {
    conversationId = await linkConversation(admin, post, app.applicant_id);
  }
  return NextResponse.json({ ok: true, conversationId });
}

// Best-effort conversation link using the existing messaging schema
// (buyer/seller/product all required there). Resolves a valid seller +
// product context from either party; skips silently when none exists.
async function linkConversation(admin, post, applicantId) {
  try {
    let sellerId = post.seller_id;
    let buyerId = applicantId;
    if (!sellerId) {
      const { data: creatorSeller } = await admin.from("sellers").select("id").eq("user_id", post.creator_id).limit(1).maybeSingle();
      if (creatorSeller) {
        sellerId = creatorSeller.id;
      } else {
        const { data: applicantSeller } = await admin.from("sellers").select("id").eq("user_id", applicantId).limit(1).maybeSingle();
        if (!applicantSeller) return null;
        sellerId = applicantSeller.id;
        buyerId = post.creator_id;
      }
    }
    let productId = post.product_id;
    if (!productId) {
      const { data: prod } = await admin
        .from("products")
        .select("id")
        .eq("seller_id", sellerId)
        .is("deleted_at", null)
        .eq("is_archived", false)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!prod) return null;
      productId = prod.id;
    } else {
      const { data: prod } = await admin.from("products").select("id,deleted_at,is_archived").eq("id", productId).maybeSingle();
      if (!prod || prod.deleted_at || prod.is_archived) return null;
    }
    const { data: existing } = await admin
      .from("conversations")
      .select("id")
      .eq("buyer_id", buyerId)
      .eq("seller_id", sellerId)
      .eq("product_id", productId)
      .eq("status", "open")
      .maybeSingle();
    if (existing) return existing.id;
    const { data: created, error } = await admin
      .from("conversations")
      .insert({ buyer_id: buyerId, seller_id: sellerId, product_id: productId, status: "open" })
      .select("id")
      .single();
    if (error || !created) return null;
    await admin.from("messages").insert({
      conversation_id: created.id,
      sender_id: post.creator_id,
      body: "Your collaboration application was accepted. You can discuss the details here.",
    });
    return created.id;
  } catch {
    return null;
  }
}
