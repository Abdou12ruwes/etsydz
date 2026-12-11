import { NextResponse } from "next/server";
import { readJsonBody } from "@/lib/requestGuard";
import { verifyTurnstileToken } from "@/lib/turnstile";

export async function POST(request) {
  // L-11: bounded body reader (64KB cap) — never buffers unbounded input.
  const parsedBody = await readJsonBody(request);
  if (parsedBody.status === "too-large") {
    return NextResponse.json({ error: "too-large" }, { status: 413 });
  }
  const body = parsedBody.status === "ok" ? parsedBody.value : {};
  const token = body?.token;
  const ip =
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    null;

  const result = await verifyTurnstileToken(token, ip);
  if (!result.success) {
    return NextResponse.json({ success: false }, { status: 400 });
  }
  return NextResponse.json({ success: true });
}
