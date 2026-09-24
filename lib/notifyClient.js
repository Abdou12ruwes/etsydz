"use client";

import { getSupabaseClient } from "@/lib/supabaseClient";

// Fire-and-forget event notifier. Server validates the event and composes
// all text; failures never break the user flow.
export async function notifyEvent(payload) {
  try {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (!token) return;
    await fetch("/api/notifications/create", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
  } catch {
    // Notifications are best-effort.
  }
}
