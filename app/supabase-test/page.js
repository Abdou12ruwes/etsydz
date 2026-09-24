"use client";

import { useEffect, useState } from "react";

export default function SupabaseTestPage() {
  const [status, setStatus] = useState({ state: "loading" });

  useEffect(() => {
    fetch("/api/supabase-status")
      .then((res) => res.json())
      .then((data) => setStatus({ state: "done", ...data }))
      .catch((err) =>
        setStatus({
          state: "error",
          configured: false,
          connected: false,
          message: err?.message || "Request failed",
        })
      );
  }, []);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-zinc-50 p-8 font-sans dark:bg-black">
      <h1 className="text-2xl font-semibold">Supabase connection test</h1>

      {status.state === "loading" && <p>Checking connection…</p>}

      {status.state !== "loading" && (
        <div className="rounded border p-4 text-sm">
          <p>Configured: {String(status.configured)}</p>
          <p>Connected: {String(status.connected)}</p>
          <p>Message: {status.message}</p>
        </div>
      )}

      <p className="text-xs text-zinc-500">
        Uses NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY from
        .env.local (no credentials hardcoded).
      </p>
    </main>
  );
}
