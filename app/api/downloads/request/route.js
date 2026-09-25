import { NextResponse } from "next/server";
import { readJsonBody } from "@/lib/requestGuard";
import { createClient } from "@supabase/supabase-js";
import { requireUser } from "@/lib/serverAuth";

const URL_TTL_SECONDS = 600; // 10 minutes
// Quota (max 3 downloads per user/product) is enforced atomically inside
// claim_product_download(); this route never counts rows itself.

// Secure free-product download: full server-side eligibility check, download
// counted at signed-URL generation, private file never exposed publicly.
export async function POST(request) {
  const auth = await requireUser(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { admin } = auth;

  // L-11: bounded body reader (64KB cap) — never buffers unbounded input.
  const parsedBody = await readJsonBody(request);
  if (parsedBody.status === "too-large") {
    return NextResponse.json({ error: "too-large" }, { status: 413 });
  }
  if (parsedBody.status !== "ok") {
    return NextResponse.json({ error: "bad-request" }, { status: 400 });
  }
  const body = parsedBody.value;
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

  // L-6 atomic claim: the COUNT-then-INSERT sequence was racy under
  // concurrency. The claim (lock -> re-validate -> count -> insert)
  // happens atomically inside claim_product_download(), invoked as the
  // caller through a user-scoped client so auth.uid() is the session
  // user — never a client-supplied id. Eligibility above is kept for
  // precise HTTP codes; the RPC re-enforces it under the lock.
  const rawHeader = request.headers.get("authorization") || "";
  const callerToken = rawHeader.startsWith("Bearer ") ? rawHeader.slice(7) : "";
  const rpcUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const rpcAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!callerToken || !rpcUrl || !rpcAnon) {
    return NextResponse.json({ error: "misconfigured" }, { status: 500 });
  }
  const userClient = createClient(rpcUrl, rpcAnon, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${callerToken}` } },
  });
  const { data: claim, error: claimErr } = await userClient.rpc("claim_product_download", {
    p_product_id: product.id,
  });
  if (claimErr) {
    // Controlled quota/eligibility failures map to 403; anything else is
    // a server failure. Internal database messages are never exposed.
    const msg = claimErr.message || "";
    if (msg.includes("limit-reached")) {
      return NextResponse.json({ error: "limit-reached" }, { status: 403 });
    }
    if (msg.includes("not-eligible") || msg.includes("not-authenticated") || msg.includes("bad-request")) {
      return NextResponse.json({ error: "not-eligible" }, { status: 403 });
    }
    return NextResponse.json({ error: "track-failed" }, { status: 500 });
  }
  const remaining = Number(claim?.remaining ?? 0);

  const { data: signed, error: signErr } = await admin.storage
    .from("product-files")
    .createSignedUrl(product.file_path, URL_TTL_SECONDS);
  if (signErr || !signed?.signedUrl) {
    return NextResponse.json({ error: "sign-failed" }, { status: 500 });
  }
  return NextResponse.json({ url: signed.signedUrl, remaining });
}
