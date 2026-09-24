// Shared complaint constants + validation (client UX + server enforcement).
// Server always re-validates; client checks are convenience only.
export const COMPLAINT_CATEGORIES = [
  "general",
  "product",
  "seller",
  "order",
  "payment",
  "technical",
  "fraud",
  "copyright",
  "other",
];

export const COMPLAINT_STATUSES = ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED", "REJECTED"];

export const COMPLAINT_PRIORITIES = ["LOW", "NORMAL", "HIGH", "URGENT"];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateComplaintInput(input) {
  const name = typeof input?.name === "string" ? input.name.trim().slice(0, 120) : "";
  const email = typeof input?.email === "string" ? input.email.trim().slice(0, 160) : "";
  const phone = typeof input?.phone === "string" ? input.phone.trim().slice(0, 40) : "";
  const category = input?.category;
  const subject = typeof input?.subject === "string" ? input.subject.trim().slice(0, 160) : "";
  const message = typeof input?.message === "string" ? input.message.trim().slice(0, 5000) : "";
  if (!name) return { error: "bad-name" };
  if (!email || !EMAIL_RE.test(email)) return { error: "bad-email" };
  if (!COMPLAINT_CATEGORIES.includes(category)) return { error: "bad-category" };
  if (!subject) return { error: "bad-subject" };
  if (!message) return { error: "bad-message" };
  return { ok: true, name, email, phone: phone || null, category, subject, message };
}

export function complaintNumber() {
  const d = new Date();
  const ymd =
    `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}`;
  const rand = Array.from({ length: 6 }, () => "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 32)]).join("");
  return `ETS-${ymd}-${rand}`;
}

// Columns safe to expose to non-admin readers (never admin_notes).
export const COMPLAINT_PUBLIC_COLS =
  "id,complaint_number,user_role,name,category,subject,message,product_id,seller_id,order_id,status,priority,created_at,updated_at,resolved_at";
