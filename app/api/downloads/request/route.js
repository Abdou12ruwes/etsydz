import { NextResponse } from "next/server";
import { requireUser } from "@/lib/serverAuth";

const MAX_DOWNLOADS = 3;
const URL_TTL_SECONDS = 600; // 10 minutes

// Secure free-product download: full server-side eligibility check, download
// counted at signed-URL generation, private file never exposed publicly.
export async function POST(request) {
  const auth = await requireUser(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { user, admin } = auth;

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "bad-request" }, { status: 400 });
  }
  const { slug } = body || {};
  if (!slug) return NextResponse.json({ error: "bad-request" }, { status: 400 });

  const { data: product } = await admin
    .from("products")
    .select("id,seller_id,price,file_path,status,deleted_at,is_archived")
    .eq("slug", slug)
    .maybeSingle();
  if (
    !product ||
    product.status !== "published" ||
    product.deleted_at ||
    product.is_archived ||
    Number(product.price) !== 0 ||
    !product.file_path
  ) {
    return NextResponse.json({ error: "not-eligible" }, { status: 403 });
  }
  const { data: seller } = await admin
    .from("sellers")
    .select("status,closed_at")
    .eq("id", product.seller_id)
    .maybeSingle();
  if (!seller || seller.status !== "approved" || seller.closed_at) {
    return NextResponse.json({ error: "not-eligible" }, { status: 403 });
  }

  const { count } = await admin
    .from("product_downloads")
    .select("id", { count: "exact", head: true })
    .eq("product_id", product.id)
    .eq("user_id", user.id);
  if ((count || 0) >= MAX_DOWNLOADS) {
    return NextResponse.json({ error: "limit-reached" }, { status: 403 });
  }

  const { error: insErr } = await admin.from("product_downloads").insert({
    product_id: product.id,
    user_id: user.id,
  });
  if (insErr) return NextResponse.json({ error: "track-failed" }, { status: 500 });

  const { data: signed, error: signErr } = await admin.storage
    .from("product-files")
    .createSignedUrl(product.file_path, URL_TTL_SECONDS);
  if (signErr || !signed?.signedUrl) {
    return NextResponse.json({ error: "sign-failed" }, { status: 500 });
  }
  return NextResponse.json({ url: signed.signedUrl, remaining: MAX_DOWNLOADS - (count || 0) - 1 });
}
