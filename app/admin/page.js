"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { categoryName } from "@/components/CategoriesSection";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { notifyEvent } from "@/lib/notifyClient";
import { safeExternalUrl } from "@/lib/safeUrl";

function Stat({ label, value, tone }) {
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 text-center shadow-sm">
      <p className={`text-2xl font-black tabular-nums ${tone || "text-slate-900 dark:text-slate-100"}`}>{value}</p>
      <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">{label}</p>
    </div>
  );
}

function StatusBadge({ value, map }) {
  const tone =
    value === "approved" || value === "published" || value === "active"
      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
      : value === "pending"
        ? "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
        : value === "suspended" || value === "rejected"
          ? "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300"
          : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300";
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold ${tone}`}>
      {map}
    </span>
  );
}

function Empty({ text }) {
  return (
    <p className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
      {text}
    </p>
  );
}

const BTN_APPROVE = "h-8 shrink-0 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50";
const BTN_DANGER = "h-8 shrink-0 rounded-lg border border-red-300 px-3 text-xs font-bold text-red-600 dark:text-red-400 transition-colors hover:bg-red-50 dark:hover:bg-red-950 disabled:opacity-50";
const BTN_WARN = "h-8 shrink-0 rounded-lg border border-amber-400 px-3 text-xs font-bold text-amber-700 dark:text-amber-400 transition-colors hover:bg-amber-50 dark:hover:bg-amber-950 disabled:opacity-50";

function AdminContent() {
  const { lang, t } = useLanguage();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [phase, setPhase] = useState("loading"); // loading | denied | ready
  const [sellers, setSellers] = useState([]);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [creators, setCreators] = useState([]);
  const [ownerNames, setOwnerNames] = useState({});
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [users, setUsers] = useState([]);
  const [userSearch, setUserSearch] = useState("");

  // Admin API helper: always sends the session Bearer token. RLS + role
  // are re-verified server-side on every call; nothing here is trusted.
  const adminFetch = async (path, opts) => {
    const supabase = getSupabaseClient();
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (!token) throw new Error("auth");
    // fetch body must be a string: serialize objects (DELETE with a plain
    // object body would otherwise throw before the request is even sent).
    const res = await fetch(path, {
      ...(opts || {}),
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: opts?.body ? JSON.stringify(opts.body) : undefined,
    });
    return { status: res.status, payload: await res.json().catch(() => ({})) };
  };

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push("/login");
      return;
    }
    let cancelled = false;
    (async () => {
      const supabase = getSupabaseClient();
      if (!supabase) {
        await Promise.resolve();
        if (!cancelled) setPhase("denied");
        return;
      }
      // Role is read from the profiles table on every load. Nothing from
      // localStorage, cookies, URLs or client state is trusted. Real
      // enforcement happens in RLS (is_admin() checks this same table).
      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .maybeSingle();
      if (cancelled) return;
      if (!profile || profile.role !== "admin") {
        setPhase("denied");
        return;
      }
      await loadAll(supabase, cancelled, setSellers, setProducts, setCategories, setOwnerNames, setCreators);
      if (!cancelled) setPhase("ready");
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user, router]);

  // Users load once the admin gate has passed. Reads use the
  // admin-only RLS policies; all mutations stay in server APIs.
  useEffect(() => {
    if (phase !== "ready") return;
    loadUsers("");
  }, [phase]);

  const refresh = async () => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    await loadAll(supabase, false, setSellers, setProducts, setCategories, setOwnerNames, setCreators);
  };

  const delErrorText = (code) => {
    if (code === "has-orders") return t("admDel.hasOrders");
    if (code === "self-delete") return t("admDel.selfDelete");
    if (code === "last-admin") return t("admDel.lastAdmin");
    return t("admDel.failed");
  };

  // One-click moderation: no second confirm screen. Server + RLS enforce
  // admin-only; notifications keep sellers informed.
  const runAction = async (kind, id, to) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const supabase = getSupabaseClient();
      if (kind === "reopen") {
        // Reopen workflow: approve clears the closure, reject keeps the
        // store closed. RLS sellers_admin_all enforces admin-only.
        const patch =
          to === "approved"
            ? { closed_at: null, close_reason: null, reopen_requested: false, reopen_reason: null }
            : { reopen_requested: false, reopen_reason: null };
        const { error } = await supabase.from("sellers").update(patch).eq("id", id);
        if (error) return setError(t("admin.actionFailed"));
        if (to === "approved") {
          notifyEvent({ type: "store_reopened", sellerId: id });
        }
      } else if (kind === "seller") {
        // Only the status column ever changes. Ownership, slug and role
        // are never touched. RLS sellers_admin_all enforces admin-only.
        const { error } = await supabase.from("sellers").update({ status: to }).eq("id", id);
        if (error) return setError(t("admin.actionFailed"));
        const map = { approved: "store_approved", rejected: "store_rejected", suspended: "store_suspended" };
        if (map[to]) notifyEvent({ type: map[to], sellerId: id });
      } else if (kind === "creator") {
        // Creator account request: only the status column changes. The DB
        // guard trigger re-verifies admin rights and the allowed transition.
        const { error } = await supabase.from("creators").update({ status: to }).eq("id", id);
        if (error) return setError(t("admin.actionFailed"));
      } else {
        // RLS products_admin_all enforces admin-only. Sellers can never do
        // this: their policies only allow draft/pending/published on own products.
        const { error } = await supabase.from("products").update({ status: to }).eq("id", id);
        if (error) return setError(t("admin.actionFailed"));
        notifyEvent({
          type: to === "published" ? "product_published" : "product_unpublished",
          productId: id,
        });
      }
      setNotice(t("admin.actionDone"));
      await refresh();
    } catch {
      setError(t("admin.actionFailed"));
    } finally {
      setBusy(false);
    }
  };

  // One-click permanent deletion. Server APIs guard order history,
  // self-deletion and last-admin; failures surface as messages.
  const executeDelete = async (kind, id) => {
    setBusy(true);
    setError("");
    try {
      const path =
        kind === "product"
          ? `/api/admin/products/${id}`
          : kind === "store"
            ? `/api/admin/stores/${id}`
            : `/api/admin/users/${id}`;
      const { status, payload } = await adminFetch(path, { method: "DELETE" });
      if (status !== 200 || !payload?.ok) {
        setError(delErrorText(payload?.error));
        return;
      }
      setNotice(t("admDel.deleted"));
      await refresh();
      await loadUsers(userSearch);
    } catch {
      setError(t("admDel.failed"));
    } finally {
      setBusy(false);
    }
  };

  async function loadUsers(q) {
    try {
      const supabase = getSupabaseClient();
      if (!supabase) return;
      let query = supabase.from("profiles").select("id,full_name,role,created_at").order("created_at", { ascending: false }).limit(50);
      if (q && q.trim()) query = query.ilike("full_name", `%${q.trim().replace(/[,()]/g, "")}%`);
      const { data } = await query;
      setUsers(data || []);
    } catch {
      // Users list is best-effort; deletion APIs enforce everything.
    }
  }

  if (phase === "loading") {
    return (
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-14 text-center sm:px-6">
        <p className="text-sm text-slate-500 dark:text-slate-400">{t("admin.loading")}</p>
      </main>
    );
  }

  if (phase === "denied") {
    return (
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-20 text-center sm:px-6">
        <p className="text-sm font-medium text-slate-600 dark:text-slate-400">{t("admin.unauthorized")}</p>
        <Link
          href="/"
          className="mt-6 inline-block rounded-full bg-emerald-600 px-7 py-3 text-sm font-bold text-white hover:bg-emerald-700"
        >
          {t("admin.backHome")}
        </Link>
      </main>
    );
  }

  const count = (list, status) => list.filter((x) => x.status === status).length;
  const pending = sellers.filter((s) => s.status === "pending");
  const pendingCreators = creators.filter((c) => c.status === "pending");
  const reopenRequests = sellers.filter((s) => s.reopen_requested);
  const catName = (id) => {
    const c = categories.find((x) => x.id === id);
    return c ? categoryName(c, lang) : "";
  };
  const storeOf = (sellerId) => sellers.find((s) => s.id === sellerId)?.store_name || "?";
  const productCountOf = (sellerId) => products.filter((p) => p.seller_id === sellerId).length;

  const nav = [
    { href: "#admin-pending", label: t("admin.applications"), badge: pending.length },
    { href: "#admin-creators", label: t("admin.creatorRequests"), badge: pendingCreators.length },
    { href: "#admin-reopen", label: t("admin.reopenTitle"), badge: reopenRequests.length },
    { href: "#admin-sellers", label: t("admin.allSellers"), badge: sellers.length },
    { href: "#admin-products", label: t("admin.productsMod"), badge: products.length },
    { href: "#admin-users", label: t("admDel.users"), badge: null },
    { href: "#admin-landing", label: t("land.title"), badge: null },
  ];

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100 sm:text-3xl">{t("admin.title")}</h1>

      <div className="mt-6 flex flex-col gap-6 lg:flex-row">
        <aside className="w-full shrink-0 lg:w-64">
          <div className="flex flex-col gap-4 lg:sticky lg:top-20">
            <div className="flex items-center gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm">
              <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-xl font-black text-white dark:bg-slate-100 dark:text-slate-900">
                {t("admin.title").charAt(0)}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-extrabold text-slate-900 dark:text-slate-100">{t("admin.title")}</p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {pending.length} {t("admin.statPending")}
                </p>
              </div>
            </div>
            <nav aria-label={t("admin.title")} className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:rounded-2xl lg:border lg:border-slate-200 lg:dark:border-slate-700 lg:bg-white lg:dark:bg-slate-900 lg:p-2 lg:shadow-sm">
              {nav.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-300 transition-colors hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-400 lg:border-transparent"
                >
                  {item.label}
                  {item.badge != null && item.badge > 0 && (
                    <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-black text-white">
                      {item.badge}
                    </span>
                  )}
                </a>
              ))}
            </nav>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="stats">
            <Stat label={t("admin.statSellers")} value={sellers.length} />
            <Stat label={t("admin.statPending")} value={count(sellers, "pending")} tone={pending.length > 0 ? "text-amber-600 dark:text-amber-400" : undefined} />
            <Stat label={t("admin.statProducts")} value={products.length} />
            <Stat label={t("admin.statPublished")} value={count(products, "published")} />
          </section>

          {notice && (
            <p role="status" className="mt-6 rounded-xl bg-emerald-50 dark:bg-emerald-950 px-4 py-3 text-sm font-medium text-emerald-800 dark:text-emerald-300">
              {notice}
            </p>
          )}
          {error && (
            <p role="alert" className="mt-6 rounded-xl bg-red-50 dark:bg-red-950 px-4 py-3 text-sm font-medium text-red-700 dark:text-red-400">
              {error}
            </p>
          )}

          <section id="admin-pending" className="mt-8 scroll-mt-6" aria-labelledby="admin-pending-h">
            <h2 id="admin-pending-h" className="mb-4 flex items-center gap-2 text-lg font-extrabold text-slate-900 dark:text-slate-100">
              {t("admin.applications")}
              {pending.length > 0 && (
                <span className="rounded-full bg-amber-500 px-2.5 py-0.5 text-xs font-black text-white">{pending.length}</span>
              )}
            </h2>
            {pending.length === 0 ? (
              <Empty text={t("admin.noPending")} />
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-amber-200 dark:border-amber-900 shadow-sm">
                <table className="w-full min-w-[640px] border-collapse bg-white dark:bg-slate-900 text-start text-xs">
                  <tbody>
                    {pending.map((s) => (
                      <tr key={s.id} className="border-b border-slate-100 dark:border-slate-800 last:border-0">
                        <td className="px-4 py-3">
                          <p className="font-extrabold text-slate-900 dark:text-slate-100">{s.store_name}</p>
                          <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                            /{s.slug} · {t(s.store_type === "physical" ? "store.physical" : "store.digital")} · {ownerNames[s.user_id] || s.user_id.slice(0, 8) + "…"}
                          </p>
                          {s.description && <p className="mt-1 line-clamp-2 leading-5 text-slate-500 dark:text-slate-400">{s.description}</p>}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-end">
                          <span className="inline-flex gap-2">
                            <button type="button" disabled={busy} onClick={() => runAction("seller", s.id, "approved")} className={BTN_APPROVE}>
                              {t("admin.approve")}
                            </button>
                            <button type="button" disabled={busy} onClick={() => runAction("seller", s.id, "rejected")} className={BTN_DANGER}>
                              {t("admin.reject")}
                            </button>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section id="admin-creators" className="mt-8 scroll-mt-6" aria-labelledby="admin-creators-h">
            <h2 id="admin-creators-h" className="mb-4 flex items-center gap-2 text-lg font-extrabold text-slate-900 dark:text-slate-100">
              {t("admin.creatorRequests")}
              {pendingCreators.length > 0 && (
                <span className="rounded-full bg-violet-500 px-2.5 py-0.5 text-xs font-black text-white">{pendingCreators.length}</span>
              )}
            </h2>
            {creators.length === 0 ? (
              <Empty text={t("admin.noCreatorRequests")} />
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-violet-200 dark:border-violet-900 shadow-sm">
                <table className="w-full min-w-[640px] border-collapse bg-white dark:bg-slate-900 text-start text-xs">
                  <tbody>
                    {creators.map((c) => (
                      <tr key={c.id} className="border-b border-slate-100 dark:border-slate-800 last:border-0">
                        <td className="px-4 py-3">
                          <p className="font-extrabold text-slate-900 dark:text-slate-100">
                            {c.display_name}{" "}
                            <StatusBadge value={c.status} map={t(`admin.cr.${c.status}`)} />
                          </p>
                          <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                            /creators/{c.slug} · {ownerNames[c.user_id] || c.user_id.slice(0, 8) + "…"} · {new Date(c.created_at).toLocaleDateString()}
                          </p>
                          {c.headline && <p className="mt-1 text-slate-500 dark:text-slate-400">{c.headline}</p>}
                          {c.bio && <p className="mt-1 line-clamp-2 leading-5 text-slate-500 dark:text-slate-400">{c.bio}</p>}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-end">
                          {c.status === "pending" ? (
                            <span className="inline-flex gap-2">
                              <button type="button" disabled={busy} onClick={() => runAction("creator", c.id, "active")} className={BTN_APPROVE}>
                                {t("admin.approve")}
                              </button>
                              <button type="button" disabled={busy} onClick={() => runAction("creator", c.id, "rejected")} className={BTN_DANGER}>
                                {t("admin.reject")}
                              </button>
                            </span>
                          ) : c.status === "active" ? (
                            <button type="button" disabled={busy} onClick={() => runAction("creator", c.id, "hidden")} className={BTN_DANGER}>
                              {t("admin.hide")}
                            </button>
                          ) : c.status === "hidden" ? (
                            <button type="button" disabled={busy} onClick={() => runAction("creator", c.id, "active")} className={BTN_APPROVE}>
                              {t("admin.publish")}
                            </button>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-500">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {reopenRequests.length > 0 && (
            <section id="admin-reopen" className="mt-8 scroll-mt-6" aria-labelledby="admin-reopen-h">
              <h2 id="admin-reopen-h" className="mb-4 text-lg font-extrabold text-slate-900 dark:text-slate-100">
                {t("admin.reopenTitle")}
              </h2>
              <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
                <table className="w-full min-w-[640px] border-collapse bg-white dark:bg-slate-900 text-start text-xs">
                  <tbody>
                    {reopenRequests.map((s) => (
                      <tr key={s.id} className="border-b border-slate-100 dark:border-slate-800 last:border-0">
                        <td className="px-4 py-3">
                          <p className="font-extrabold text-slate-900 dark:text-slate-100">{s.store_name}</p>
                          <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                            /{s.slug} · {new Date(s.closed_at).toLocaleDateString()}
                            {s.reopen_reason ? ` · ${s.reopen_reason}` : ""}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-end">
                          <span className="inline-flex gap-2">
                            <button type="button" disabled={busy} onClick={() => runAction("reopen", s.id, "approved")} className={BTN_APPROVE}>
                              {t("admin.approveReopen")}
                            </button>
                            <button type="button" disabled={busy} onClick={() => runAction("reopen", s.id, "rejected")} className={BTN_DANGER}>
                              {t("admin.rejectReopen")}
                            </button>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section id="admin-sellers" className="mt-8 scroll-mt-6" aria-labelledby="admin-sellers-h">
            <h2 id="admin-sellers-h" className="mb-4 text-lg font-extrabold text-slate-900 dark:text-slate-100">
              {t("admin.allSellers")} ({sellers.length})
            </h2>
            {sellers.length === 0 ? (
              <Empty text={t("admin.noSellers")} />
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
                <table className="w-full min-w-[760px] border-collapse bg-white dark:bg-slate-900 text-start text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                      <th scope="col" className="whitespace-nowrap px-4 py-3 text-start font-bold">{t("admin.allSellers")}</th>
                      <th scope="col" className="whitespace-nowrap px-4 py-3 text-start font-bold">{t("admin.owner")}</th>
                      <th scope="col" className="whitespace-nowrap px-4 py-3 text-start font-bold">{t("admin.statProducts")}</th>
                      <th scope="col" className="whitespace-nowrap px-4 py-3 text-start font-bold">{t("ord.status")}</th>
                      <th scope="col" className="whitespace-nowrap px-4 py-3 text-end font-bold">—</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sellers.map((s) => (
                      <tr key={s.id} className="border-t border-slate-100 dark:border-slate-800 align-top transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60">
                        <td className="max-w-[220px] px-4 py-3">
                          <p className="truncate font-extrabold text-slate-900 dark:text-slate-100">{s.store_name}</p>
                          <p className="mt-0.5 truncate text-slate-500 dark:text-slate-400" dir="ltr">/{s.slug}</p>
                          {safeExternalUrl(s.website_url) && (
                            <a href={safeExternalUrl(s.website_url)} target="_blank" rel="noopener noreferrer" className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline" dir="ltr">
                              {s.website_url}
                            </a>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-600 dark:text-slate-400">
                          {ownerNames[s.user_id] || s.user_id.slice(0, 8) + "…"}
                          <span className="block text-slate-400">{new Date(s.created_at).toLocaleDateString()}</span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-center font-black tabular-nums text-slate-800 dark:text-slate-200">
                          {productCountOf(s.id)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <StatusBadge value={s.status} map={`${t(`sell.status.${s.status}`)}${s.closed_at ? ` · ${t("set.closed")}` : ""}`} />
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-end">
                          <span className="inline-flex flex-wrap justify-end gap-1.5">
                            {(s.status === "pending" || s.status === "suspended") && (
                              <button type="button" disabled={busy} onClick={() => runAction("seller", s.id, "approved")} className={BTN_APPROVE}>
                                {s.status === "pending" ? t("admin.approve") : t("admin.restore")}
                              </button>
                            )}
                            {s.status === "pending" && (
                              <button type="button" disabled={busy} onClick={() => runAction("seller", s.id, "rejected")} className={BTN_DANGER}>
                                {t("admin.reject")}
                              </button>
                            )}
                            {s.status === "approved" && (
                              <button type="button" disabled={busy} onClick={() => runAction("seller", s.id, "suspended")} className={BTN_WARN}>
                                {t("admin.suspend")}
                              </button>
                            )}
                            <button type="button" disabled={busy} onClick={() => executeDelete("store", s.id)} className={BTN_DANGER}>
                              {t("admDel.delete")}
                            </button>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section id="admin-products" className="mt-8 scroll-mt-6" aria-labelledby="admin-products-h">
            <h2 id="admin-products-h" className="mb-4 text-lg font-extrabold text-slate-900 dark:text-slate-100">
              {t("admin.productsMod")} ({products.length})
            </h2>
            {products.length === 0 ? (
              <Empty text={t("admin.noProducts")} />
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
                <table className="w-full min-w-[760px] border-collapse bg-white dark:bg-slate-900 text-start text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                      <th scope="col" className="whitespace-nowrap px-4 py-3 text-start font-bold">{t("admin.productsMod")}</th>
                      <th scope="col" className="whitespace-nowrap px-4 py-3 text-start font-bold">{t("admin.byStore")}</th>
                      <th scope="col" className="whitespace-nowrap px-4 py-3 text-end font-bold">—</th>
                      <th scope="col" className="whitespace-nowrap px-4 py-3 text-start font-bold">{t("ord.status")}</th>
                      <th scope="col" className="whitespace-nowrap px-4 py-3 text-end font-bold">—</th>
                    </tr>
                  </thead>
                  <tbody>
                    {products.map((p) => (
                      <tr key={p.id} className="border-t border-slate-100 dark:border-slate-800 align-top transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60">
                        <td className="max-w-[220px] px-4 py-3">
                          <p className="truncate font-extrabold text-slate-900 dark:text-slate-100">{p.title}</p>
                          <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                            {catName(p.category_id) ? `${catName(p.category_id)} · ` : ""}{t(p.product_type === "physical" ? "phys.physical" : "phys.digital")} · {new Date(p.created_at).toLocaleDateString()}
                          </p>
                        </td>
                        <td className="max-w-[140px] truncate px-4 py-3 text-slate-600 dark:text-slate-400">{storeOf(p.seller_id)}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-end font-extrabold tabular-nums text-slate-800 dark:text-slate-200">
                          {Number(p.price).toLocaleString()} {p.currency}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <StatusBadge value={p.status} map={t(`prod.status.${p.status}`)} />
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-end">
                          <span className="inline-flex gap-1.5">
                            {p.status !== "published" ? (
                              <button type="button" disabled={busy} onClick={() => runAction("product", p.id, "published")} className={BTN_APPROVE}>
                                {t("admin.publish")}
                              </button>
                            ) : (
                              <button type="button" disabled={busy} onClick={() => runAction("product", p.id, "draft")} className={BTN_WARN}>
                                {t("admin.unpublish")}
                              </button>
                            )}
                            <button type="button" disabled={busy} onClick={() => executeDelete("product", p.id)} className={BTN_DANGER}>
                              {t("admDel.delete")}
                            </button>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section id="admin-users" className="mt-8 scroll-mt-6" aria-labelledby="admin-users-h">
            <h2 id="admin-users-h" className="mb-4 text-lg font-extrabold text-slate-900 dark:text-slate-100">
              {t("admDel.users")}
            </h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                loadUsers(userSearch);
              }}
              className="mb-4 flex gap-2"
            >
              <label htmlFor="admin-user-search" className="sr-only">{t("admDel.searchUsers")}</label>
              <input
                id="admin-user-search"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder={t("admDel.searchUsers")}
                className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm outline-none focus:border-emerald-500"
              />
              <button type="submit" className="h-10 shrink-0 rounded-xl bg-slate-900 px-4 text-xs font-bold text-white dark:bg-slate-100 dark:text-slate-900">
                {t("nav.search")}
              </button>
            </form>
            {users.length === 0 ? (
              <Empty text={t("cmp.empty")} />
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
                <table className="w-full min-w-[560px] border-collapse bg-white dark:bg-slate-900 text-start text-xs">
                  <tbody>
                    {users.map((u) => (
                      <tr key={u.id} className="border-b border-slate-100 dark:border-slate-800 last:border-0">
                        <td className="px-4 py-3">
                          <p className="font-extrabold text-slate-900 dark:text-slate-100">{u.full_name || t("rev.anonymous")}</p>
                          <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                            {t(`cmp.role.${u.role}`)} · {new Date(u.created_at).toLocaleDateString()}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-end">
                          <button type="button" disabled={busy} onClick={() => executeDelete("account", u.id)} className={BTN_DANGER}>
                            {t("admDel.delete")}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <div id="admin-landing" className="scroll-mt-6">
            <AdminLanding />
          </div>
        </div>
      </div>
    </main>
  );
}

function AdminLanding() {
  const { t } = useLanguage();
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const supabase = getSupabaseClient();
        const { data: me } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
        if (cancelled || !me || me.role !== "admin") return;
        const { data } = await supabase
          .from("landing_pages")
          .select("id,slug,title,is_published,seller_id,created_at")
          .order("created_at", { ascending: false })
          .limit(100);
        if (!cancelled) {
          setItems(data || []);
          setLoaded(true);
        }
      } catch {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const unpublish = async (id) => {
    try {
      const supabase = getSupabaseClient();
      await supabase.from("landing_pages").update({ is_published: false }).eq("id", id);
      setItems((list) => list.map((l) => (l.id === id ? { ...l, is_published: false } : l)));
    } catch {
      // Best-effort; RLS enforces admin-only.
    }
  };

  if (!loaded) return null;
  return (
    <section className="mt-10" aria-labelledby="admin-landing">
      <h2 id="admin-landing" className="mb-4 text-lg font-extrabold text-slate-900 dark:text-slate-100">
        {t("land.title")}
      </h2>
      {items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
          {t("land.empty")}
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((l) => (
            <article key={l.id} className="flex items-center gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-extrabold text-slate-900 dark:text-slate-100">{l.title}</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400" dir="ltr">/l/{l.slug}</span>
              </span>
              {l.is_published ? (
                <button
                  type="button"
                  onClick={() => unpublish(l.id)}
                  className="h-8 shrink-0 rounded-lg border border-amber-400 px-3 text-xs font-bold text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950"
                >
                  {t("land.unpublish")}
                </button>
              ) : (
                <span className="shrink-0 rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  {t("land.draft")}
                </span>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

async function loadAll(supabase, cancelled, setSellers, setProducts, setCategories, setOwnerNames, setCreators) {
  const [{ data: sellerRows }, { data: productRows }, { data: catRows }, { data: creatorRows }] = await Promise.all([
    supabase
      .from("sellers")
      .select("id,user_id,store_name,slug,description,website_url,logo_url,banner_url,status,created_at,closed_at,close_reason,reopen_requested,reopen_reason,store_type")
      .order("created_at", { ascending: false }),
    supabase
      .from("products")
      .select("id,title,seller_id,price,currency,category_id,status,created_at,product_type")
      .is("deleted_at", null)
      .eq("is_archived", false)
      .order("created_at", { ascending: false }),
    supabase.from("categories").select("id,name_ar,name_fr,name_en,slug"),
    // Creator account requests. RLS creators public read lets admins see
    // every row, including pending and rejected ones.
    supabase
      .from("creators")
      .select("id,user_id,display_name,headline,bio,slug,contact_email,status,created_at")
      .order("created_at", { ascending: false })
      .limit(100),
  ]);
  if (cancelled) return;
  setSellers(sellerRows || []);
  setProducts(productRows || []);
  setCategories(catRows || []);
  if (setCreators) setCreators(creatorRows || []);
  const userIds = [...new Set((sellerRows || []).map((s) => s.user_id))];
  if (userIds.length > 0) {
    const { data: profs } = await supabase.from("profiles").select("id,full_name").in("id", userIds);
    if (cancelled) return;
    const map = {};
    for (const p of profs || []) map[p.id] = p.full_name || "";
    setOwnerNames(map);
  }
}

export default function AdminPage() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-background">
          <Header />
          <AdminContent />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
