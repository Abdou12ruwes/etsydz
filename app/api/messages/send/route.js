import { NextResponse } from "next/server";
import { readJsonBody, isUuidLike } from "@/lib/requestGuard";
import { requireUser } from "@/lib/serverAuth";
import { createNotification } from "@/lib/notifyServer";

const MAX_LEN = 2000;
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX = 10;

// Send a plain-text message. Sender is always the session user; the
// conversation must be open and belong to them. Rate-limited server-side.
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
  const text = typeof body?.body === "string" ? body.body.trim() : "";
  const { conversationId } = body || {};
  if (!conversationId || !isUuidLike(conversationId) || !text) return NextResponse.json({ error: "bad-request" }, { status: 400 });
  if (text.length > MAX_LEN) return NextResponse.json({ error: "too-long" }, { status: 400 });

  const { data: conv } = await admin
    .from("conversations")
    .select("id,buyer_id,seller_id,status")
    .eq("id", conversationId)
    .maybeSingle();
  if (!conv || conv.status !== "open") {
    return NextResponse.json({ error: "not-eligible" }, { status: 403 });
  }
  const { data: seller } = await admin
    .from("sellers")
    .select("user_id")
    .eq("id", conv.seller_id)
    .maybeSingle();
  const isBuyer = conv.buyer_id === user.id;
  const isSeller = seller?.user_id === user.id;
  if (!isBuyer && !isSeller) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const since = new Date(Date.now() - RATE_WINDOW_MS).toISOString();
  const { count } = await admin
    .from("messages")
    .select("id", { count: "exact", head: true })
    .eq("sender_id", user.id)
    .gte("created_at", since);
  if ((count || 0) >= RATE_MAX) {
    return NextResponse.json({ error: "rate-limited" }, { status: 429 });
  }

  const { data: msg, error } = await admin
    .from("messages")
    .insert({ conversation_id: conv.id, sender_id: user.id, body: text.slice(0, MAX_LEN) })
    .select("id,created_at")
    .single();
  if (error) return NextResponse.json({ error: "send-failed" }, { status: 500 });

  // Notify the other party (in-app; fire-and-forget email rules apply).
  const recipientId = isBuyer ? seller?.user_id : conv.buyer_id;
  if (recipientId && recipientId !== user.id) {
    await createNotification(admin, {
      recipientId,
      type: "message",
      title: "New message",
      message: text.slice(0, 120),
      productId: null,
      sellerId: conv.seller_id,
    });
  }
  return NextResponse.json({ id: msg.id, created_at: msg.created_at });
}
