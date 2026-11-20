// Server-side helper to verify a Cloudflare Turnstile token.
// Docs: https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
export async function verifyTurnstileToken(token, remoteIp) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  // If Turnstile is not configured, treat as disabled (allow).
  if (!secret) return { success: true, skipped: true };
  if (!token) return { success: false, error: "missing-token" };

  try {
    const body = new URLSearchParams();
    body.append("secret", secret);
    body.append("response", token);
    if (remoteIp) body.append("remoteip", remoteIp);

    const res = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      { method: "POST", body }
    );
    const data = await res.json();
    return { success: Boolean(data.success), data };
  } catch {
    return { success: false, error: "verification-failed" };
  }
}
