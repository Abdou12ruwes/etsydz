"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { SellerFrame } from "@/components/SellerShell";
import ConfirmModal from "@/components/ConfirmModal";

// Shared inbox: buyer threads + own-store threads, with last message and
// unread counts. One batched messages query (no N+1).
function InboxContent() {
  const { t } = useLanguage();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [phase, setPhase] = useState("loading");
  const [items, setItems] = useState([]);
  const [delId, setDelId] = useState(null);
  const [delBusy, setDelBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push("/login");
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const supabase = getSupabaseClient();
        const { data: mySellers } = await supabase.from("sellers").select("id").eq("user_id", user.id);
        const sellerIds = (mySellers || []).map((s) => s.id);
        const orParts = [`buyer_id.eq.${user.id}`];
        for (const id of sellerIds) orParts.push(`seller_id.eq.${id}`);
        const { data: convs } = await supabase
          .from("conversations")
          .select("id,buyer_id,seller_id,product_id,status,updated_at")
          .or(orParts.join(","))
          .order("updated_at", { ascending: false })
          .limit(50);
        if (cancelled) return;
        const list = convs || [];
        if (list.length === 0) {
          setItems([]);
          setPhase("ready");
          return;
        }
        const convIds = list.map((c) => c.id);
        const [msgRes, prodRes, sellRes, profRes] = await Promise.all([
          supabase.from("messages").select("id,conversation_id,sender_id,body,created_at,read_at").in("conversation_id", convIds).order("created_at", { ascending: false }).limit(300),
          supabase.from("products").select("id,title,slug").in("id", [...new Set(list.map((c) => c.product_id))]),
          supabase.from("public_sellers").select("id,store_name,slug").in("id", [...new Set(list.map((c) => c.seller_id))]),
          supabase.from("public_profile_names").select("id,full_name").in("id", [...new Set(list.map((c) => c.buyer_id))]),
        ]);
        if (cancelled) return;
        const prodMap = {};
        for (const p of prodRes.data || []) prodMap[p.id] = p;
        const sellMap = {};
        for (const s of sellRes.data || []) sellMap[s.id] = s;
        const profMap = {};
        for (const p of profRes.data || []) profMap[p.id] = p.full_name;
        const merged = list.map((c) => {
          const msgs = (msgRes.data || []).filter((m) => m.conversation_id === c.id);
          const last = msgs[0] || null;
          const unread = msgs.filter((m) => !m.read_at && m.sender_id !== user.id).length;
          const iAmBuyer = c.buyer_id === user.id;
          return {
            ...c,
            product: prodMap[c.product_id],
            store: sellMap[c.seller_id],
            otherName: iAmBuyer
              ? sellMap[c.seller_id]?.store_name || "?"
              : profMap[c.buyer_id] || t("rev.anonymous"),
            last,
            unread,
            iAmBuyer,
          };
        });
        setItems(merged);
        setPhase("ready");
      } catch {
        if (!cancelled) setPhase("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user, router, t]);

  if (phase === "loading") {
    return (
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-14 text-center sm:px-6">
        <p className="text-sm text-slate-500 dark:text-slate-400">{t("msg.loading")}</p>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100">{t("msg.title")}</h1>
      {phase === "error" || items.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 p-8 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400">{t("msg.empty")}</p>
          <Link href="/products" className="mt-4 inline-block rounded-full bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white">
            {t("msg.browse")}
          </Link>
        </div>
      ) : (
        <ul className="mt-6 space-y-3">
          {items.map((c) => (
            <li key={c.id} className="flex items-stretch gap-2">
              <Link
                href={`/messages/${c.id}`}
                className="flex min-w-0 flex-1 gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm hover:border-emerald-500"
              >
                <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-50 dark:bg-emerald-950 text-lg">
                  {c.iAmBuyer ? "🏪" : "👤"}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-sm font-extrabold text-slate-900 dark:text-slate-100">{c.otherName}</span>
                    {c.unread > 0 && (
                      <span className="shrink-0 rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-black text-white">
                        {c.unread}
                      </span>
                    )}
                    <span className="ms-auto shrink-0 rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      {t(`msg.status.${c.status}`)}
                    </span>
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-slate-500 dark:text-slate-400">
                    {c.product?.title || ""} · {c.last ? c.last.body.slice(0, 80) : "…"}
                  </span>
                </span>
              </Link>
              <button
                type="button"
                onClick={() => setDelId(c.id)}
                aria-label={t("dash.delete")}
                className="flex w-11 shrink-0 items-center justify-center rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-red-600 dark:text-red-400 shadow-sm transition-colors hover:border-red-300 hover:bg-red-50 dark:hover:bg-red-950"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
      {delId && (
        <ConfirmModal
          title={t("dash.delete")}
          lines={[]}
          onConfirm={async () => {
            setDelBusy(true);
            try {
              const supabase = getSupabaseClient();
              const { data } = await supabase.auth.getSession();
              const token = data?.session?.access_token;
              if (!token) {
                router.push("/login");
                return;
              }
              const res = await fetch(`/api/conversations/${delId}`, {
                method: "DELETE",
                headers: { Authorization: `Bearer ${token}` },
              });
              if (!res.ok) {
                setError(t("msg.failed"));
                return;
              }
              setItems((list) => list.filter((x) => x.id !== delId));
              setDelId(null);
            } finally {
              setDelBusy(false);
            }
          }}
          onCancel={() => !delBusy && setDelId(null)}
          busy={delBusy}
        />
      )}
      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-red-50 dark:bg-red-950 px-4 py-3 text-sm font-medium text-red-700 dark:text-red-400">{error}</p>
      )}
    </main>
  );
}

export default function MessagesPage() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <MessagesGate />
      </AuthProvider>
    </LanguageProvider>
  );
}

// Sellers keep the dashboard sidebar inside messages; buyers see the
// plain layout.
function MessagesGate() {
  const { user, loading: authLoading } = useAuth();
  const [hasStore, setHasStore] = useState(null);

  useEffect(() => {
    if (authLoading || !user) return;
    let cancelled = false;
    (async () => {
      try {
        const supabase = getSupabaseClient();
        if (!supabase) return;
        const { data } = await supabase.from("sellers").select("id").eq("user_id", user.id).maybeSingle();
        if (!cancelled) setHasStore(Boolean(data));
      } catch {
        if (!cancelled) setHasStore(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user]);

  if (hasStore) {
    return (
      <SellerFrame>
        <InboxContent />
      </SellerFrame>
    );
  }
  return (
    <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
      <Header />
      <InboxContent />
      <Footer />
    </div>
  );
}
