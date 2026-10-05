"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import ConfirmModal from "@/components/ConfirmModal";
import { SellerFrame } from "@/components/SellerShell";

function ThreadContent({ conversationId }) {
  const { t } = useLanguage();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [phase, setPhase] = useState("loading");
  const [conv, setConv] = useState(null);
  const [product, setProduct] = useState(null);
  const [otherName, setOtherName] = useState("");
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [delBusy, setDelBusy] = useState(false);
  const bottomRef = useRef(null);

  const loadAll = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return null;
    const { data: c } = await supabase.from("conversations").select("*").eq("id", conversationId).maybeSingle();
    if (!c) return { denied: true };
    const { data: seller } = await supabase.from("public_sellers").select("id,store_name,slug").eq("id", c.seller_id).maybeSingle();
    // Seller identity without exposing seller.user_id: compare the
    // conversation store against the caller's own store record.
    const { data: mine } = await supabase.from("sellers").select("id").eq("user_id", user.id).maybeSingle();
    const iAmBuyer = c.buyer_id === user.id;
    const iAmSeller = mine?.id === c.seller_id;
    if (!iAmBuyer && !iAmSeller) return { denied: true };
    const [{ data: prod }, { data: msgs }] = await Promise.all([
      supabase.from("products").select("id,title,slug").eq("id", c.product_id).maybeSingle(),
      supabase.from("messages").select("id,sender_id,body,created_at,read_at").eq("conversation_id", c.id).order("created_at", { ascending: true }).limit(500),
    ]);
    let name = "";
    if (iAmBuyer) {
      name = seller?.store_name || "";
    } else {
      const { data: prof } = await supabase.from("public_profile_names").select("full_name").eq("id", c.buyer_id).maybeSingle();
      name = prof?.full_name || t("rev.anonymous");
    }
    // Mark received messages as read (receiver-only RLS + immutability trigger).
    await supabase.from("messages").update({ read_at: new Date().toISOString() }).eq("conversation_id", c.id).neq("sender_id", user.id).is("read_at", null);
    const { data: refreshed } = await supabase.from("messages").select("id,sender_id,body,created_at,read_at").eq("conversation_id", c.id).order("created_at", { ascending: true }).limit(500);
    return { conv: c, product: prod, otherName: name, messages: refreshed || msgs || [] };
  }, [conversationId, user, t]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push("/login");
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const loaded = await loadAll();
        if (cancelled) return;
        if (!loaded || loaded.denied) {
          setPhase("denied");
          return;
        }
        setConv(loaded.conv);
        setProduct(loaded.product);
        setOtherName(loaded.otherName);
        setMessages(loaded.messages);
        setPhase("ready");
      } catch {
        if (!cancelled) setPhase("denied");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user, router, loadAll]);

  // If the session is lost after load (expiry, sign-out elsewhere),
  // send the user to login instead of rendering with a null user.
  useEffect(() => {
    if (!authLoading && !user) router.push("/login");
  }, [authLoading, user, router]);

  // Light polling for new messages while the thread is open.
  useEffect(() => {
    if (phase !== "ready" || !user || conv?.status !== "open") return undefined;
    const id = setInterval(async () => {
      try {
        const loaded = await loadAll();
        if (loaded && !loaded.denied) setMessages(loaded.messages);
      } catch {
        // Polling is best-effort.
      }
    }, 10000);
    return () => clearInterval(id);
  }, [phase, user, conv, loadAll]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages, phase]);

  const authedPost = async (path, payload) => {
    const supabase = getSupabaseClient();
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (!token) {
      router.push("/login");
      return null;
    }
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
    return res.json().catch(() => ({}));
  };

  const send = async (e) => {
    e.preventDefault();
    setError("");
    const text = draft.trim();
    if (!text) return;
    if (text.length > 2000) return setError(t("msg.tooLong"));
    setBusy(true);
    try {
      const out = await authedPost("/api/messages/send", { conversationId, body: text });
      if (!out) return;
      if (out.error === "rate-limited") return setError(t("msg.rateLimited"));
      if (out.error || !out.id) return setError(t("msg.failed"));
      setDraft("");
      const loaded = await loadAll();
      if (loaded && !loaded.denied) setMessages(loaded.messages);
    } catch {
      setError(t("msg.failed"));
    } finally {
      setBusy(false);
    }
  };

  const removeThread = async () => {
    setDelBusy(true);
    try {
      const supabase = getSupabaseClient();
      const { data } = await supabase.auth.getSession();
      const token = data?.session?.access_token;
      if (!token) {
        router.push("/login");
        return;
      }
      const res = await fetch(`/api/conversations/${conversationId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        setConfirmDelete(false);
        return setError(t("msg.failed"));
      }
      router.push("/messages");
    } catch {
      setConfirmDelete(false);
      setError(t("msg.failed"));
    } finally {
      setDelBusy(false);
    }
  };
  const close = async () => {
    try {
      await authedPost("/api/conversations/close", { conversationId });
      const loaded = await loadAll();
      if (loaded && !loaded.denied) {
        setConv(loaded.conv);
        setMessages(loaded.messages);
      }
      setConfirmClose(false);
    } catch {
      setError(t("msg.failed"));
    }
  };

  if (phase === "loading") {
    return (
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-14 text-center sm:px-6">
        <p className="text-sm text-slate-500 dark:text-slate-400">{t("msg.loading")}</p>
      </main>
    );
  }

  if (phase === "denied" || !conv) {
    return (
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-20 text-center sm:px-6">
        <p className="text-sm font-medium text-slate-600 dark:text-slate-400">{t("pd.notFound")}</p>
        <Link href="/messages" className="mt-6 inline-block rounded-full bg-emerald-600 px-7 py-3 text-sm font-bold text-white">
          {t("msg.title")}
        </Link>
      </main>
    );
  }

  // Never render conversation data without an authenticated user. While the
  // redirect above takes effect, show loading instead of crashing on user.id.
  if (!user) {
    return (
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-14 text-center sm:px-6">
        <p className="text-sm text-slate-500 dark:text-slate-400">{t("msg.loading")}</p>
      </main>
    );
  }

  const closed = conv.status === "closed";

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-6 sm:px-6">
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-700 pb-3">
        <Link href="/messages" className="text-slate-500 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400" aria-label="←">←</Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base font-extrabold text-slate-900 dark:text-slate-100">{otherName}</h1>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
            {product?.title || ""} · {t(`msg.status.${conv.status}`)}
          </p>
        </div>
        {!closed && (
          confirmClose ? (
            <span className="flex items-center gap-1.5">
              <span className="hidden text-xs font-semibold text-red-700 dark:text-red-400 sm:inline">{t("msg.confirmClose")}</span>
              <button type="button" onClick={close} className="h-8 rounded-lg bg-red-600 px-3 text-xs font-bold text-white">
                {t("dash.confirmYes")}
              </button>
              <button type="button" onClick={() => setConfirmClose(false)} className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold text-slate-600 dark:text-slate-400">
                {t("dash.confirmNo")}
              </button>
            </span>
          ) : (
            <button type="button" onClick={() => setConfirmClose(true)} className="h-8 shrink-0 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-bold text-slate-600 dark:text-slate-400 hover:border-red-300 hover:text-red-600 dark:hover:text-red-400">
              {t("msg.close")}
            </button>
          )
        )}
        <button
          type="button"
          onClick={() => setConfirmDelete(true)}
          aria-label={t("dash.delete")}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-sm text-red-600 dark:text-red-400 transition-colors hover:border-red-300 hover:bg-red-50 dark:hover:bg-red-950"
        >
          ✕
        </button>
      </div>

      <div className="flex min-h-[40vh] flex-1 flex-col gap-2 overflow-y-auto py-4" aria-live="polite">
        {messages.map((m) => {
          const mine = m.sender_id === user.id;
          return (
            <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm leading-6 ${mine ? "bg-emerald-600 text-white" : "bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200"}`}>
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
                <p className={`mt-1 text-[11px] ${mine ? "text-emerald-100" : "text-slate-400 dark:text-slate-500"}`}>
                  {new Date(m.created_at).toLocaleString()}
                  {mine && m.read_at ? " ✓✓" : ""}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {closed ? (
        <p className="rounded-xl bg-slate-100 dark:bg-slate-800 px-4 py-3 text-center text-sm font-medium text-slate-500 dark:text-slate-400">
          {t("msg.closed")}
        </p>
      ) : (
        <form onSubmit={send} className="flex gap-2 border-t border-slate-200 dark:border-slate-700 pt-3">
          <label htmlFor="msg-draft" className="sr-only">{t("msg.placeholder")}</label>
          <textarea
            id="msg-draft"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t("msg.placeholder")}
            rows={2}
            maxLength={2000}
            className="min-w-0 flex-1 resize-none rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-2.5 text-sm outline-none focus:border-emerald-500 focus:bg-white"
          />
          <button
            type="submit"
            disabled={busy || !draft.trim()}
            className="h-11 shrink-0 self-end rounded-xl bg-emerald-600 px-5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {t("msg.send")}
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="mt-2 rounded-xl bg-red-50 dark:bg-red-950 px-4 py-2.5 text-sm font-medium text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
      {confirmDelete && (
        <ConfirmModal
          title={t("dash.delete")}
          lines={[otherName]}
          onConfirm={removeThread}
          onCancel={() => !delBusy && setConfirmDelete(false)}
          busy={delBusy}
        />
      )}
    </main>
  );
}

export default function ThreadPage({ params }) {
  return (
    <LanguageProvider>
      <AuthProvider>
        <ThreadGate params={params} />
      </AuthProvider>
    </LanguageProvider>
  );
}

// Sellers keep the dashboard sidebar inside the thread; buyers see the
// plain layout.
function ThreadGate({ params }) {
  const { user, loading: authLoading } = useAuth();
  const [id, setId] = useState(null);
  const [hasStore, setHasStore] = useState(null);

  useEffect(() => {
    Promise.resolve(params).then((p) => setId(p.id));
  }, [params]);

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

  if (!id) return null;
  if (hasStore) {
    return (
      <SellerFrame>
        <ThreadContent conversationId={id} />
      </SellerFrame>
    );
  }
  return (
    <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
      <Header />
      <ThreadContent conversationId={id} />
      <Footer />
    </div>
  );
}
