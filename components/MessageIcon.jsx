"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/LanguageProvider";
import { useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";

// Messages inbox icon with total unread count (buyer + own-store threads).
// Renders nothing when logged out. Counts derive from RLS-visible rows only.
export default function MessageIcon({ onNavigate }) {
  const { t } = useLanguage();
  const { user, loading } = useAuth();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (loading || !user) return;
    let cancelled = false;
    (async () => {
      try {
        const supabase = getSupabaseClient();
        if (!supabase) return;
        const { data: mySellers } = await supabase.from("sellers").select("id").eq("user_id", user.id);
        const sellerIds = (mySellers || []).map((s) => s.id);
        const orParts = [`buyer_id.eq.${user.id}`];
        for (const id of sellerIds) orParts.push(`seller_id.eq.${id}`);
        const { data: convs } = await supabase
          .from("conversations")
          .select("id")
          .or(orParts.join(","))
          .limit(100);
        const ids = (convs || []).map((c) => c.id);
        if (cancelled || ids.length === 0) return;
        const { count } = await supabase
          .from("messages")
          .select("id", { count: "exact", head: true })
          .in("conversation_id", ids)
          .neq("sender_id", user.id)
          .is("read_at", null);
        if (!cancelled) setUnread(count || 0);
      } catch {
        // Icon hides the badge on error.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loading, user]);

  if (loading || !user) return null;

  return (
    <Link
      href="/messages"
      onClick={onNavigate}
      aria-label={t("nav.messages")}
      className="relative flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-emerald-500"
    >
      <span aria-hidden="true" className="text-lg">💬</span>
      {unread > 0 && (
        <span className="absolute -end-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-black text-white">
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </Link>
  );
}
