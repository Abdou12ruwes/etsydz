// Server-side auth resolution for API routes.
// The browser sends its Supabase access token as `Authorization: Bearer …`.
// We validate it with the Auth server and return the user + an admin client.
// Seller identity always derives from this user, never from request bodies.
import { createClient } from "@supabase/supabase-js";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export async function requireUser(request) {
  const header = request.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return { error: "missing token", status: 401 };
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return { error: "server misconfigured", status: 500 };
  const client = createClient(url, anon, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data?.user) return { error: "invalid session", status: 401 };
  const admin = getSupabaseAdmin();
  if (!admin) return { error: "server misconfigured", status: 500 };
  return { user: data.user, admin };
}

export async function requireSeller(admin, userId) {
  const { data: seller } = await admin
    .from("sellers")
    .select("id,user_id,status,closed_at")
    .eq("user_id", userId)
    .maybeSingle();
  // Suspended/rejected/closed stores keep no write powers: uploads,
  // deletions, buyer messaging and download resets all require an active
  // store. "pending" stays allowed so new sellers can build their store.
  if (!seller || seller.closed_at || seller.status === "suspended" || seller.status === "rejected") {
    return null;
  }
  return seller;
}
