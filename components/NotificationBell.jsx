"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/LanguageProvider";
import { useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";

// Seller notification bell. Only renders for store owners. Unread count and
// list come from the recipient's own rows (RLS); nothing leaks across users.
export default function NotificationBell({ onNavigate }) {
  const { t } = useLanguage();
  const { user, loading } = useAuth();
  const [isSeller, setIsSeller] = useState(false);
  const [unread, setUnread] = useState(0);
  const [recent, setRecent] = useState([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (loading || !user) return;
    let cancelled = false;
    (async () => {
      try {
        const supabase = getSupabaseClient();
        if (!supabase) return;
        const { data: seller } = await supabase.from("sellers").select("id").eq("user_id", user.id).maybeSingle();
        if (cancelled) return;
        if (!seller) {
          setIsSeller(false);
          return;
        }
        setIsSeller(true);
        const [{ data }, { count: unreadCount }] = await Promise.all([
          supabase
            .from("notifications")
            .select("id,title,is_read,created_at")
            .eq("recipient_user_id", user.id)
            .order("created_at", { ascending: false })
            .limit(8),
          supabase
            .from("notifications")
            .select("id", { count: "exact", head: true })
            .eq("recipient_user_id", user.id)
            .eq("is_read", false),
        ]);
        if (cancelled) return;
        setRecent(data || []);
        setUnread(unreadCount || 0);
      } catch {
        // Bell hides on error.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loading, user]);

  const markAll = async () => {
    try {
      const supabase = getSupabaseClient();
      await supabase.from("notifications").update({ is_read: true }).eq("recipient_user_id", user.id).eq("is_read", false);
      setUnread(0);
      setRecent((list) => list.map((n) => ({ ...n, is_read: true })));
    } catch {
      // Best-effort.
    }
  };

  if (!isSeller) return null;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={t("nt.title")}
        className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 text-slate-700 hover:border-emerald-500"
      >
        <span aria-hidden="true" className="text-lg">🔔</span>
        {unread > 0 && (
          <span className="absolute -end-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-black text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute end-0 top-12 z-50 w-72 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
            <span className="text-xs font-extrabold text-slate-900">{t("nt.title")}</span>
            {unread > 0 && (
              <button type="button" onClick={markAll} className="text-[11px] font-bold text-emerald-700 hover:underline">
                {t("nt.markAllRead")}
              </button>
            )}
          </div>
          {recent.length === 0 ? (
            <p className="px-4 py-5 text-center text-xs text-slate-400">{t("nt.empty")}</p>
          ) : (
            <ul className="max-h-64 overflow-y-auto">
              {recent.map((n) => (
                <li key={n.id} className={`border-b border-slate-50 px-4 py-2.5 text-xs ${n.is_read ? "text-slate-500" : "bg-emerald-50/50 font-bold text-slate-800"}`}>
                  {n.title}
                </li>
              ))}
            </ul>
          )}
          <Link
            href="/seller/notifications"
            onClick={() => {
              setOpen(false);
              if (onNavigate) onNavigate();
            }}
            className="block px-4 py-2.5 text-center text-xs font-bold text-emerald-700 hover:bg-slate-50"
          >
            {t("nt.title")} →
          </Link>
        </div>
      )}
    </div>
  );
}
