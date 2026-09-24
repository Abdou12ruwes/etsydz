import { NextResponse } from "next/server";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabaseClient";

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        configured: false,
        connected: false,
        message:
          "Supabase env vars are missing. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local",
      },
      { status: 200 }
    );
  }

  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const supabase = getSupabaseClient();

    // Real network check: getSession() alone is not enough, it can resolve
    // from local storage without any HTTP request. The Auth health endpoint
    // proves the URL is valid AND the server is reachable.
    const healthRes = await fetch(
      `${supabaseUrl.replace(/\/$/, "")}/auth/v1/health`,
      { headers: { apikey: supabaseAnonKey } }
    );

    if (!healthRes.ok) {
      const body = (await healthRes.text()).slice(0, 200);
      return NextResponse.json(
        {
          configured: true,
          connected: false,
          message:
            `Supabase Auth endpoint unreachable (http=${healthRes.status}). ` +
            `Check that NEXT_PUBLIC_SUPABASE_URL is exactly ` +
            `https://xyzcompany.supabase.co with no extra path. ` +
            `Response: ${body}`,
        },
        { status: 200 }
      );
    }

    // Auth reachable: confirm the JS client works too (needs no tables).
    const { error } = await supabase.auth.getSession();

    if (error) {
      return NextResponse.json(
        {
          configured: true,
          connected: false,
          message: `Reached Supabase but auth check failed: ${error.message}`,
        },
        { status: 200 }
      );
    }

    return NextResponse.json(
      {
        configured: true,
        connected: true,
        message: "Successfully communicated with Supabase.",
      },
      { status: 200 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        configured: true,
        connected: false,
        message: `Could not reach Supabase: ${err?.message || "unknown error"}`,
      },
      { status: 200 }
    );
  }
}
