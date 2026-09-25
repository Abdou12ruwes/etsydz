import { NextResponse } from "next/server";
import { requireUser } from "@/lib/serverAuth";

const DAYS = [1, 7, 30, 90];

// Strict numeric normalization at the API boundary: Supabase count
// aggregates arrive as number|null, and any unexpected shape must never
// reach the UI as undefined/null. Only finite numbers pass through;
// anything else becomes 0 (missing analytics displays as 0, never fake data).
function num(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

const ZERO_TOTALS = { views: 0, clicks: 0, favs: 0, reviews: 0 };

// Seller intelligence: aggregates over the caller's OWN products only.
// Seller identity derives from the session; product lists come from the
// database, never from client input. Includes category benchmarks
// (marketplace-wide numbers only) and low-stock flags. No buyer rows.
export async function GET(request) {
  const auth = await requireUser(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { user, admin } = auth;

  const q = new URL(request.url).searchParams;
  const rawDays = parseInt(q.get("days") || "7", 10);
  const days = DAYS.includes(rawDays) ? rawDays : 7;
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const prevSince = new Date(Date.now() - days * 2 * 86400000).toISOString();

  try {
    const { data: sellers } = await admin.from("sellers").select("id").eq("user_id", user.id);
    const sellerIds = (sellers || []).map((s) => s.id);
    if (sellerIds.length === 0) {
      return NextResponse.json({ products: [], benchmarks: {}, totals: { ...ZERO_TOTALS } });
    }
    const { data: products } = await admin
      .from("products")
      .select("id,title,slug,price,currency,product_type,category_id,status,stock_quantity")
      .in("seller_id", sellerIds)
      .is("deleted_at", null)
      .eq("is_archived", false)
      .order("created_at", { ascending: false })
      .limit(200);
    const list = products || [];
    const perProduct = [];
    for (const p of list) {
      const [views, prevViews, clicks, favs, reviews] = await Promise.all([
        (async () => {
          const { count } = await admin.from("product_views").select("id", { count: "exact", head: true }).eq("product_id", p.id).gte("created_at", since);
          return count || 0;
        }),
        (async () => {
          const { count } = await admin.from("product_views").select("id", { count: "exact", head: true }).eq("product_id", p.id).gte("created_at", prevSince).lt("created_at", since);
          return count || 0;
        })(),
        (async () => {
          const { count } = await admin.from("buy_clicks").select("id", { count: "exact", head: true }).eq("product_id", p.id).gte("created_at", since);
          return count || 0;
        })(),
        (async () => {
          const { count } = await admin.from("favorites").select("id", { count: "exact", head: true }).eq("product_id", p.id);
          return count || 0;
        })(),
        (async () => {
          const { count } = await admin.from("reviews").select("id", { count: "exact", head: true }).eq("product_id", p.id).eq("status", "approved");
          return count || 0;
        })(),
      ]);
      perProduct.push({
        id: p.id,
        title: p.title,
        slug: p.slug,
        price: p.price,
        currency: p.currency,
        product_type: p.product_type,
        category_id: p.category_id,
        status: p.status,
        stock_quantity: p.stock_quantity,
        views: num(views),
        prevViews: num(prevViews),
        clicks: num(clicks),
        favs: num(favs),
        reviews: num(reviews),
      });
    }

    // Category benchmarks: marketplace-wide averages over eligible products.
    const catIds = [...new Set(list.map((p) => p.category_id).filter(Boolean))];
    const benchmarks = {};
    for (const cid of catIds) {
      const { data: catProds } = await admin
        .from("products")
        .select("id")
        .eq("category_id", cid)
        .eq("status", "published")
        .is("deleted_at", null)
        .eq("is_archived", false)
        .limit(500);
      const cids = (catProds || []).map((p) => p.id);
      let avgViews = 0;
      if (cids.length > 0) {
        const { count } = await admin
          .from("product_views")
          .select("id", { count: "exact", head: true })
          .in("product_id", cids)
          .gte("created_at", since);
        avgViews = Math.round(((count || 0) / cids.length) * 10) / 10;
      }
      benchmarks[cid] = { products: num(cids.length), avgViews: num(avgViews) };
    }

    const totals = {
      views: perProduct.reduce((s, p) => s + num(p.views), 0),
      clicks: perProduct.reduce((s, p) => s + num(p.clicks), 0),
      favs: perProduct.reduce((s, p) => s + num(p.favs), 0),
      reviews: perProduct.reduce((s, p) => s + num(p.reviews), 0),
    };
    return NextResponse.json({ products: perProduct, benchmarks, totals, days });
  } catch {
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
