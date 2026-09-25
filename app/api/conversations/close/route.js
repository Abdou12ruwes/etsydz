import { NextResponse } from "next/server";
import { readJsonBody, isUuidLike } from "@/lib/requestGuard";
import { requireUser } from "@/lib/serverAuth";
import { createNotification } from "@/lib/notifyServer";

// Close a conversation. Either participant may close; closed threads reject
// new messages (enforced here and by RLS having no client update path).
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
  const { conversationId } = body || {};
  if (!conversationId || !isUuidLike(conversationId)) return NextResponse.json({ error: "bad-request" }, { status: 400 });

  const { data: conv } = await admin
    .from("conversations")
    .select("id,buyer_id,seller_id,status")
    .eq("id", conversationId)
    .maybeSingle();
  if (!conv) return NextResponse.json({ error: "not-found" }, { status: 404 });
  const { data: seller } = await admin
    .from("sellers")
    .select("user_id")
    .eq("id", conv.seller_id)
    .maybeSingle();
  const isBuyer = conv.buyer_id === user.id;
  const isSeller = seller?.user_id === user.id;
  if (!isBuyer && !isSeller) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  if (conv.status === "closed") return NextResponse.json({ ok: true });

  const { error } = await admin
    .from("conversations")
    .update({ status: "closed", closed_at: new Date().toISOString() })
    .eq("id", conv.id);
  if (error) return NextResponse.json({ error: "close-failed" }, { status: 500 });

  const recipientId = isBuyer ? seller?.user_id : conv.buyer_id;
  if (recipientId && recipientId !== user.id) {
    await createNotification(admin, {
      recipientId,
      type: "conversation_closed",
      title: "Conversation closed",
      message: "A conversation was closed.",
      productId: null,
      sellerId: conv.seller_id,
    });
  }
  return NextResponse.json({ ok: true });
}
