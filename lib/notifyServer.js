// Server-side notification creation (service_role). Called by API routes
// after they validate the triggering event. Also attempts an email for
// important types without ever failing the request if email is down.
import { sendEmail, notificationEmail } from "@/lib/email";

const EMAIL_TYPES = new Set([
  "store_approved",
  "store_rejected",
  "store_suspended",
  "store_reopened",
  "review",
  "buy_click",
]);

export async function createNotification(admin, { recipientId, type, title, message, productId, sellerId }) {
  if (!recipientId || !type || !title) return { ok: false };
  const { error } = await admin.from("notifications").insert({
    recipient_user_id: recipientId,
    type,
    title,
    message: message || null,
    product_id: productId || null,
    seller_id: sellerId || null,
  });
  if (error) return { ok: false };
  if (EMAIL_TYPES.has(type)) {
    try {
      const { data: u } = await admin.auth.admin.getUserById(recipientId);
      if (u?.user?.email) {
        await sendEmail({ to: u.user.email, subject: `Etsydz: ${title}`, html: notificationEmail({ title, message }) });
      }
    } catch {
      // Email is best-effort only.
    }
  }
  return { ok: true };
}
