import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabaseClient";

const CACHE_MS = 60 * 1000;
let cached = null;
let cachedAt = 0;

// Public aggregates only: no rows, no ids, no timestamps, no personal data.
// No login required. Results cached 60s per server instance to protect the
// database; values always originate from real tables via site_stats().
export async function GET() {
  if (cached && Date.now() - cachedAt < CACHE_MS) {
    return NextResponse.json(cached);
  }
  try {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error("config");
    const { data, error } = await supabase.rpc("site_stats");
    if (error || !data) throw error || new Error("empty");
    cached = {
      visitors: Number(data.visitors) || 0,
      registeredUsers: Number(data.registeredUsers) || 0,
      registeredSellers: Number(data.registeredSellers) || 0,
      stores: Number(data.stores) || 0,
      products: Number(data.products) || 0,
    };
    // 'downloads' appears once the extended site_stats() is deployed.
    if (data.downloads != null) cached.downloads = Number(data.downloads) || 0;
    cachedAt = Date.now();
    return NextResponse.json(cached);
  } catch {
    // On failure serve the last known good values rather than fake zeros.
    if (cached) return NextResponse.json(cached);
    return NextResponse.json(
      { visitors: 0, registeredUsers: 0, registeredSellers: 0, stores: 0, products: 0 },
      { status: 503 }
    );
  }
}
