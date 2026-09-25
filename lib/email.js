// Email abstraction (server-only). Uses Resend when configured, otherwise
// skips silently so the app never breaks in development. In-app database
// notifications always work regardless of email configuration.
export async function sendEmail({ to, subject, html }) {
  const apiKey = process.env.EMAIL_RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from || !to) {
    return { sent: false, reason: "email-not-configured" };
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from, to, subject, html }),
    });
    if (!res.ok) return { sent: false, reason: `provider-${res.status}` };
    return { sent: true };
  } catch {
    return { sent: false, reason: "network" };
  }
}

export function notificationEmail({ title, message }) {
  // L-4: canonical HTML text escaping (& first to prevent double-encoding).
  const safe = (s) =>
    String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  return `<div style="font-family:sans-serif;direction:rtl"><h2>${safe(title)}</h2><p>${safe(message)}</p><p style="color:#888">Etsydz</p></div>`;
}
