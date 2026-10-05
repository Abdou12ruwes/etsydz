import { NextResponse } from "next/server";
import { isUuidLike } from "@/lib/requestGuard";
import { requireUser } from "@/lib/serverAuth";

// DELETE /api/conversations/[id] — a participant deletes their own thread.
// Messages cascade with the conversation row. Either the buyer or the
// seller-store owner may delete; anyone else is denied. RLS has no client
// DELETE path, so this service_role route is the only way.
export async function DELETE(request, { params }) {
  const auth = await requireUser(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { user, admin } = auth;
  const { id } = await params;
  if (!isUuidLike(id)) return NextResponse.json({ error: "bad-request" }, { status: 400 });

  const { data: conv } = await admin
    .from("conversations")
    .select("id,buyer_id,seller_id")
    .eq("id", id)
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

  const { error } = await admin.from("conversations").delete().eq("id", conv.id);
  if (error) return NextResponse.json({ error: "delete-failed" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
