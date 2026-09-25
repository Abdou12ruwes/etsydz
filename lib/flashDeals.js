// Shared Flash Deal helpers (pure logic, no I/O).
export function isDealLive(deal, now = Date.now()) {
  if (!deal || deal.status !== "active") return false;
  const start = new Date(deal.starts_at).getTime();
  const end = new Date(deal.ends_at).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return false;
  if (!(now >= start && now < end)) return false;
  if (deal.max_quantity != null && (deal.sold_quantity || 0) >= deal.max_quantity) return false;
  return true;
}

export function dealPhase(deal, now = Date.now()) {
  if (!deal) return "expired";
  if (deal.status === "cancelled") return "cancelled";
  const start = new Date(deal.starts_at).getTime();
  const end = new Date(deal.ends_at).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return "expired";
  if (now < start) return "upcoming";
  if (now >= end) return "expired";
  if (deal.max_quantity != null && (deal.sold_quantity || 0) >= deal.max_quantity) return "expired";
  return "active";
}

export function dealDiscountPct(deal) {
  const orig = Number(deal.original_price);
  const price = Number(deal.deal_price);
  if (!orig || orig <= 0 || !price || price >= orig) return 0;
  return Math.round((1 - price / orig) * 100);
}

export function dealRemaining(deal) {
  if (deal.max_quantity == null) return null;
  return Math.max(0, deal.max_quantity - (deal.sold_quantity || 0));
}

export function toLocalInput(iso) {
  try {
    const d = new Date(iso);
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch {
    return "";
  }
}

export function fromLocalInput(value) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
