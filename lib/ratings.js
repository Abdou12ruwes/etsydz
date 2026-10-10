// Batch-approved-review aggregates for product cards. One query per
// listing (never per card). RLS already exposes approved reviews publicly.

export async function loadRatings(supabase, productIds) {
  const map = {};
  const ids = [...new Set((productIds || []).filter(Boolean))];
  if (!supabase || ids.length === 0) return map;
  try {
    const { data } = await supabase
      .from("reviews")
      .select("product_id,rating")
      .eq("status", "approved")
      .in("product_id", ids)
      .limit(2000);
    const agg = {};
    for (const r of data || []) {
      if (!agg[r.product_id]) agg[r.product_id] = { sum: 0, n: 0 };
      agg[r.product_id].sum += Number(r.rating) || 0;
      agg[r.product_id].n += 1;
    }
    for (const pid of Object.keys(agg)) {
      const a = agg[pid];
      if (a.n > 0) map[pid] = { avg: (a.sum / a.n).toFixed(1), count: a.n };
    }
  } catch {
    // Cards render without ratings on error.
  }
  return map;
}
