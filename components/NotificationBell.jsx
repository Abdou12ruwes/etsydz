"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/LanguageProvider";
import { useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";

const POLL_MS = 30000;
const SEEN_KEY = "etsydz-notif-seen";
const MUTE_KEY = "etsydz-sound-muted";

function loadSeen() {
  try {
    return new Set(JSON.parse(window.localStorage.getItem(SEEN_KEY) || "[]"));
  } catch {
    return new Set();
  }
}

function saveSeen(set) {
  try {
    window.localStorage.setItem(SEEN_KEY, JSON.stringify([...set].slice(-60)));
  } catch {
    // Storage unavailable: dedup falls back to in-memory.
  }
}

// Tiny client-side chime (Web Audio, no asset, no dependency).
function playChime() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return false;
    const ctx = new Ctx();
    const unlock = () => {
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
    };
    if (ctx.state === "suspended") {
      unlock();
      return false;
    }
    [880, 660].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const t0 = ctx.currentTime + i * 0.14;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.25, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.14);
    });
    return true;
  } catch {
    return false;
  }
}

// Seller notification bell with lightweight polling (no realtime infra),
// unread badge, mute control persisted locally, and a chime for genuinely
// NEW unread notifications only (never on load, never twice, never for reads).
export default function NotificationBell({ onNavigate }) {
  const { t } = useLanguage();
  const { user, loading } = useAuth();
  const [isSeller, setIsSeller] = useState(false);
  const [unread, setUnread] = useState(0);
  const [recent, setRecent] = useState([]);
  const [open, setOpen] = useState(false);
  const [muted, setMuted] = useState(() => {
    try {
      return window.localStorage.getItem(MUTE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const seenRef = useRef(null);
  const firstRun = useRef(true);

  useEffect(() => {
    const unlock = () => {
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) {
          const ctx = new Ctx();
          if (ctx.state === "suspended") ctx.resume().catch(() => {});
          ctx.close?.().catch(() => {});
        }
      } catch {
        // Autoplay policy: sound simply stays silent until interaction.
      }
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  const fetchNotifs = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return null;
    const { data: seller } = await supabase.from("sellers").select("id").eq("user_id", user.id).maybeSingle();
    if (!seller) return { isSeller: false };
    const [{ data }, { count: unreadCount }] = await Promise.all([
      supabase
        .from("notifications")
        .select("id,title,type,is_read,created_at")
        .eq("recipient_user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(8),
      supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("recipient_user_id", user.id)
        .eq("is_read", false),
    ]);
    return { isSeller: true, recent: data || [], unread: unreadCount || 0 };
  }, [user]);

  useEffect(() => {
    if (loading || !user) return;
    let cancelled = false;
    if (!seenRef.current) seenRef.current = loadSeen();
    const apply = (res) => {
      if (!res || cancelled) return;
      if (!res.isSeller) {
        setIsSeller(false);
        return;
      }
      setIsSeller(true);
      setRecent(res.recent);
      setUnread(res.unread);
      // Sound only for unread notifications never seen before — never for
      // the initial batch, never twice, never on read actions.
      const fresh = res.recent.filter((n) => !n.is_read && !seenRef.current.has(n.id));
      const next = new Set(seenRef.current);
      for (const n of res.recent) next.add(n.id);
      seenRef.current = next;
      saveSeen(next);
      let mutedNow = false;
      try {
        mutedNow = window.localStorage.getItem(MUTE_KEY) === "1";
      } catch {
        // Ignore.
      }
      if (!firstRun.current && fresh.length > 0 && !mutedNow) playChime();
      firstRun.current = false;
    };
    fetchNotifs().then(apply).catch(() => {});
    const id = setInterval(() => {
      fetchNotifs().then(apply).catch(() => {});
    }, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [loading, user, fetchNotifs]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    try {
      window.localStorage.setItem(MUTE_KEY, next ? "1" : "0");
    } catch {
      // Ignore.
    }
  };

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
        className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-emerald-500"
      >
        <span aria-hidden="true" className="text-lg">🔔</span>
        {unread > 0 && (
          <span className="absolute -end-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-black text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="anim-drop-in absolute end-0 top-12 z-50 w-72 overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-4 py-2.5">
            <span className="text-xs font-extrabold text-slate-900 dark:text-slate-100">{t("nt.title")}</span>
            <span className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleMute}
                aria-pressed={muted}
                aria-label={muted ? t("nt.soundOn") : t("nt.soundOff")}
                title={muted ? t("nt.soundOn") : t("nt.soundOff")}
                className="text-sm"
              >
                <span aria-hidden="true">{muted ? "🔇" : "🔔"}</span>
              </button>
              {unread > 0 && (
                <button type="button" onClick={markAll} className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline">
                  {t("nt.markAllRead")}
                </button>
              )}
            </span>
          </div>
          {recent.length === 0 ? (
            <p className="px-4 py-5 text-center text-xs text-slate-400 dark:text-slate-500">{t("nt.empty")}</p>
          ) : (
            <ul className="max-h-64 overflow-y-auto">
              {recent.map((n) => (
                <li key={n.id} className={`border-b border-slate-50 px-4 py-2.5 text-xs ${n.is_read ? "text-slate-500 dark:text-slate-400" : "bg-emerald-50/50 font-bold text-slate-800 dark:text-slate-200"}`}>
                  {n.type === "order_update" ? t("nt.orderTitle") : n.title}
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
            className="block px-4 py-2.5 text-center text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            {t("nt.title")} →
          </Link>
        </div>
      )}
    </div>
  );
}
