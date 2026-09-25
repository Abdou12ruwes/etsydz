// Shared collaboration constants + validation (client UX + server enforcement).
export const COLLAB_TYPES = [
  "partnership",
  "designer",
  "developer",
  "marketing",
  "content",
  "photography",
  "video",
  "supplier",
  "distributor",
  "reseller",
  "other",
];

export const COLLAB_STATUSES = ["open", "paused", "closed", "expired", "removed"];
export const COLLAB_APP_STATUSES = ["pending", "accepted", "rejected", "withdrawn"];
export const COLLAB_PRODUCT_TYPES = ["digital", "physical"];

export function validateCollabInput(input) {
  const title = typeof input?.title === "string" ? input.title.trim().slice(0, 160) : "";
  const description = typeof input?.description === "string" ? input.description.trim().slice(0, 5000) : "";
  if (!title) return { error: "bad-title" };
  if (!description) return { error: "bad-description" };
  if (!COLLAB_TYPES.includes(input?.collaboration_type)) return { error: "bad-type" };
  if (input?.product_type != null && !COLLAB_PRODUCT_TYPES.includes(input.product_type)) {
    return { error: "bad-product-type" };
  }
  const toNum = (v) => (v === "" || v == null ? null : Number(v));
  const budgetMin = toNum(input?.budget_min);
  const budgetMax = toNum(input?.budget_max);
  if ((budgetMin !== null && (!Number.isFinite(budgetMin) || budgetMin < 0)) ||
      (budgetMax !== null && (!Number.isFinite(budgetMax) || budgetMax < 0))) {
    return { error: "bad-budget" };
  }
  if (budgetMin !== null && budgetMax !== null && budgetMax < budgetMin) {
    return { error: "bad-budget" };
  }
  let expiresAt = null;
  if (input?.expires_at) {
    const d = new Date(input.expires_at);
    if (Number.isNaN(d.getTime()) || d.getTime() <= Date.now()) return { error: "bad-expiry" };
    expiresAt = d.toISOString();
  }
  return {
    ok: true,
    title,
    description,
    collaboration_type: input.collaboration_type,
    product_type: input.product_type || null,
    category_id: input.category_id || null,
    budget_min: budgetMin,
    budget_max: budgetMax,
    location: typeof input?.location === "string" ? input.location.trim().slice(0, 120) || null : null,
    remote_allowed: input?.remote_allowed !== false,
    expiresAt,
  };
}
