import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabaseClient";

const DAYS = [1, 7, 30, 90];
const TYPES = ["all", "digital", "physical"];
const CACHE_MS = 60 * 1000;
const cache = new Map();

// Public market intelligence: aggregates only (products, categories,
// type performance, price ranges, flash deals, daily series). No login.
// No user rows, no messages, no orders. Cached 60s per parameter set.
export async function GET(request) {
  const q = new URL(request.url).searchParams;
  const rawDays = parseInt(q.get("days") || "7", 10);
  const days = DAYS.includes(rawDays) ? rawDays : 7;
  const type = TYPES.includes(q.get("type")) ? q.get("type") : "all";
  const key = `${days}:${type}`;

  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) {
    return NextResponse.json(hit.data);
  }
  try {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error("config");
    const { data, error } = await supabase.rpc("market_intelligence", {
      p_days: days,
      p_type: type,
    });
    if (error || !data) throw error || new Error("empty");
    cache.set(key, { at: Date.now(), data });
    if (cache.size > 24) {
      const oldest = [...cache.entries()].sort((a, b) => a[1].at - b[1].at)[0];
      cache.delete(oldest[0]);
    }
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
}
