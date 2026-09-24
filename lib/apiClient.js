"use client";

import { getSupabaseClient } from "@/lib/supabaseClient";

// Authenticated fetch helper: attaches the Supabase access token when a
// session exists, works anonymously otherwise. Never exposes tokens.
export async function apiFetch(path, { method = "GET", body } = {}) {
  const supabase = getSupabaseClient();
  let token = null;
  if (supabase) {
    try {
      const { data } = await supabase.auth.getSession();
      token = data?.session?.access_token || null;
    } catch {
      // Continue unauthenticated.
    }
  }
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const payload = await res.json().catch(() => ({}));
  return { status: res.status, payload };
}
