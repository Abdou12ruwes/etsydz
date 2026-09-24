// Server-only Supabase admin client (service_role).
// NEVER import this file from client components ("use client").
// NEVER expose SUPABASE_SERVICE_ROLE_KEY to the browser: it must be a
// plain server env var, never NEXT_PUBLIC_*.
import { createClient } from "@supabase/supabase-js";

let cached = null;

export function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  if (!cached) {
    cached = createClient(url, key, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }
  return cached;
}
