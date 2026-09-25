"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ConfirmModal from "@/components/ConfirmModal";
import { categoryName } from "@/components/CategoriesSection";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { notifyEvent } from "@/lib/notifyClient";
import { safeExternalUrl } from "@/lib/safeUrl";

function Stat({ label, value }) {
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 text-center shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md">
      <p className="text-2xl font-black tabular-nums text-slate-900 dark:text-slate-100">{value}</p>
      <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">{label}</p>
    </div>
  );
}

function AdminContent() {
  const { lang, t } = useLanguage();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [phase, setPhase] = useState("loading"); // loading | denied | ready
  const [sellers, setSellers] = useState([]);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [ownerNames, setOwnerNames] = useState({});
  const [expanded, setExpanded] = useState(null);
  const [confirm, setConfirm] = useState(null); // {kind, id, name}
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [delTarget, setDelTarget] = useState(null);
  const [delBusy, setDelBusy] = useState(false);
  const [users, setUsers] = useState([]);
  const [userSearch, setUserSearch] = useState("");
  const [audit, setAudit] = useState([]);

  // Admin API helper: always sends the session Bearer token. RLS + role
  // are re-verified server-side on every call; nothing here is trusted.
  const adminFetch = async (path, opts) => {
    const supabase = getSupabaseClient();
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (!token) throw new Error("auth");
    const res = await fetch(path, {
      ...(opts || {}),
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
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
      await loadAll(supabase, cancelled, setSellers, setProducts, setCategories, setOwnerNames);
      if (!cancelled) setPhase("ready");
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user, router]);

  // Users + audit load once the admin gate has passed. Reads use the
  // admin-only RLS policies; all mutations stay in server APIs.
  useEffect(() => {
    if (phase !== "ready") return;
    loadUsers("");
    loadAudit();
  }, [phase]);

  const refresh = async () => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    await loadAll(supabase, false, setSellers, setProducts, setCategories, setOwnerNames);
  };

  const delErrorText = (code) => {
    if (code === "has-orders") return t("admDel.hasOrders");
    if (code === "self-delete") return t("admDel.selfDelete");
    if (code === "last-admin") return t("admDel.lastAdmin");
    return t("admDel.failed");
  };

  const openStoreDelete = async (s) => {
    setError("");
    try {
      const { status, payload } = await adminFetch(`/api/admin/stores/${s.id}/impact`);
      if (status !== 200 || !payload?.counts) {
        setError(t("admDel.failed"));
        return;
      }
      const c = payload.counts;
      setDelTarget({
        kind: "store",
        id: s.id,
        title: t("admDel.deleteStore"),
        lines: [
          `${s.store_name} (/${s.slug})`,
          `${t("admDel.storeImpact")}: ${c.products} ${t("admDel.impactProducts")} (${c.published} ${t("admDel.impactPublished")}), ${c.files} ${t("admDel.impactFiles")}, ${c.reviews} ${t("admDel.impactReviews")}, ${c.messages} ${t("admDel.impactMessages")}, ${c.orders} ${t("admDel.impactOrders")}`,
        ],
      });
    } catch {
      setError(t("admDel.failed"));
    }
  };

  const openUserDelete = (u) => {
    setError("");
    setDelTarget({
      kind: "account",
      id: u.id,
      title: t("admDel.deleteAccount"),
      lines: [`${u.full_name || "?"} (${t(`cmp.role.${u.role}`)})`],
    });
  };

  const executeDelete = async (reason) => {
    if (!delTarget) return;
    setDelBusy(true);
    setError("");
    try {
      const path =
        delTarget.kind === "product"
          ? `/api/admin/products/${delTarget.id}`
          : delTarget.kind === "store"
            ? `/api/admin/stores/${delTarget.id}`
            : `/api/admin/users/${delTarget.id}`;
      const { status, payload } = await adminFetch(path, {
        method: "DELETE",
        body: { reason: reason || null },
      });
      if (status !== 200 || !payload?.ok) {
        setError(delErrorText(payload?.error));
        return;
      }
      setDelTarget(null);
      setNotice(t("admDel.deleted"));
      await refresh();
      await loadUsers(userSearch);
      await loadAudit();
    } catch {
      setError(t("admDel.failed"));
    } finally {
      setDelBusy(false);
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

  async function loadAudit() {
    try {
      const supabase = getSupabaseClient();
      if (!supabase) return;
      const { data } = await supabase.from("admin_audit_logs").select("*").order("created_at", { ascending: false }).limit(30);
      setAudit(data || []);
    } catch {
      // Audit viewer is best-effort.
    }
  }

  const runAction = async () => {
    if (!confirm) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const supabase = getSupabaseClient();
      if (confirm.kind === "reopen") {
        // Reopen workflow: approve clears the closure, reject keeps the
        // store closed. RLS sellers_admin_all enforces admin-only.
        const patch =
          confirm.to === "approved"
            ? { closed_at: null, close_reason: null, reopen_requested: false, reopen_reason: null }
            : { reopen_requested: false, reopen_reason: null };
        const { error } = await supabase.from("sellers").update(patch).eq("id", confirm.id);
        if (error) return setError(t("admin.actionFailed"));
        if (confirm.to === "approved") {
          notifyEvent({ type: "store_reopened", sellerId: confirm.id });
        }
      } else if (confirm.kind === "seller") {
        // Only the status column ever changes. Ownership, slug and role
        // are never touched. RLS sellers_admin_all enforces admin-only.
        const { error } = await supabase.from("sellers").update({ status: confirm.to }).eq("id", confirm.id);
        if (error) return setError(t("admin.actionFailed"));
        const map = { approved: "store_approved", rejected: "store_rejected", suspended: "store_suspended" };
        if (map[confirm.to]) notifyEvent({ type: map[confirm.to], sellerId: confirm.id });
      } else {
        // RLS products_admin_all enforces admin-only. Sellers can never do
        // this: their policies only allow draft/pending/published on own products.
        const { error } = await supabase.from("products").update({ status: confirm.to }).eq("id", confirm.id);
        if (error) return setError(t("admin.actionFailed"));
        notifyEvent({
          type: confirm.to === "published" ? "product_published" : "product_unpublished",
          productId: confirm.id,
        });
      }
      setConfirm(null);
      setNotice(t("admin.actionDone"));
      await refresh();
    } catch {
      setError(t("admin.actionFailed"));
    } finally {
      setBusy(false);
    }
  };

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
  const reopenRequests = sellers.filter((s) => s.reopen_requested);
  const catName = (id) => {
    const c = categories.find((x) => x.id === id);
    return c ? categoryName(c, lang) : "";
  };
  const storeOf = (sellerId) => sellers.find((s) => s.id === sellerId)?.store_name || "?";

  const confirmBox = confirm && (
    <div className="rounded-2xl border border-amber-300 bg-amber-50 dark:bg-amber-950 p-4">
      <p className="text-sm font-bold text-amber-900">
        {confirm.title} — {confirm.name}
      </p>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={runAction}
          className="h-9 rounded-lg bg-amber-600 px-4 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-60"
        >
          {t("admin.confirmYes")}
        </button>
        <button
          type="button"
          onClick={() => setConfirm(null)}
          className="h-9 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-4 text-xs font-semibold text-slate-700 dark:text-slate-300"
        >
          {t("admin.confirmNo")}
        </button>
      </div>
    </div>
  );

  const sellerCard = (s, showActions) => {
    const prods = products.filter((p) => p.seller_id === s.id);
    const isOpen = expanded === s.id;
    return (
      <article key={s.id} className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm">
        <button
          type="button"
          onClick={() => setExpanded(isOpen ? null : s.id)}
          className="flex w-full items-center justify-between gap-2 text-start"
          aria-expanded={isOpen}
        >
          <span className="min-w-0">
            <span className="block truncate text-sm font-extrabold text-slate-900 dark:text-slate-100">{s.store_name}</span>
            <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
              /{s.slug} · {t(s.store_type === "physical" ? "store.physical" : "store.digital")} · {t(`sell.status.${s.status}`)}{s.closed_at ? ` · ${t("set.closed")}` : ""} · {prods.length} {t("admin.productsCount")}
            </span>
          </span>
          <span aria-hidden="true" className="shrink-0 text-slate-400 dark:text-slate-500">{isOpen ? "▾" : "▸"}</span>
        </button>

        {isOpen && (
          <div className="mt-3 space-y-1.5 border-t border-slate-100 dark:border-slate-800 pt-3 text-xs text-slate-600 dark:text-slate-400">
            {s.description && <p className="leading-5">{s.description}</p>}
            <p><span className="font-bold">{t("admin.owner")}: </span>{ownerNames[s.user_id] || s.user_id.slice(0, 8) + "…"}</p>
            <p><span className="font-bold">{t("admin.created")}: </span>{new Date(s.created_at).toLocaleDateString()}</p>
            {safeExternalUrl(s.website_url) && (
              <p>
                <a href={safeExternalUrl(s.website_url)} target="_blank" rel="noopener noreferrer" className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline" dir="ltr">
                  {s.website_url}
                </a>
              </p>
            )}
            <div className="flex gap-2 pt-1">
              {(s.logo_url || s.banner_url) && (
                <span className="rounded bg-slate-100 dark:bg-slate-800 px-2 py-1 text-[11px]">logo/banner ✓</span>
              )}
            </div>
          </div>
        )}

        {showActions && (
          <div className="mt-3 flex flex-wrap gap-2">
            {(s.status === "pending" || s.status === "suspended") && (
              <button
                type="button"
                onClick={() => setConfirm({ kind: "seller", id: s.id, name: s.store_name, to: "approved", title: t("admin.confirmApprove") })}
                className="h-8 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700"
              >
                {s.status === "pending" ? t("admin.approve") : t("admin.restore")}
              </button>
            )}
            {s.status === "pending" && (
              <button
                type="button"
                onClick={() => setConfirm({ kind: "seller", id: s.id, name: s.store_name, to: "rejected", title: t("admin.confirmReject") })}
                className="h-8 rounded-lg border border-red-300 px-3 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950"
              >
                {t("admin.reject")}
              </button>
            )}
            {s.status === "approved" && (
              <button
                type="button"
                onClick={() => setConfirm({ kind: "seller", id: s.id, name: s.store_name, to: "suspended", title: t("admin.confirmSuspend") })}
                className="h-8 rounded-lg border border-amber-400 px-3 text-xs font-bold text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950"
              >
                {t("admin.suspend")}
              </button>
            )}
            <button
              type="button"
              onClick={() => openStoreDelete(s)}
              className="h-8 rounded-lg border border-red-300 px-3 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950"
            >
              {t("admDel.delete")}
            </button>
          </div>
        )}
      </article>
    );
  };

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100 sm:text-3xl">{t("admin.title")}</h1>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link href="/admin/complaints" className="inline-block rounded-full border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-300 hover:border-emerald-500">
          {t("cmp.title")}
        </Link>
        <Link href="/admin/market-intelligence" className="inline-block rounded-full border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-300 hover:border-emerald-500">
          {t("mi.nav")}
        </Link>
      </div>

      <section className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8" aria-label="stats">
        <Stat label={t("admin.statSellers")} value={sellers.length} />
        <Stat label={t("admin.statPending")} value={count(sellers, "pending")} />
        <Stat label={t("admin.statApproved")} value={count(sellers, "approved")} />
        <Stat label={t("admin.statSuspended")} value={count(sellers, "suspended")} />
        <Stat label={t("admin.statRejected")} value={count(sellers, "rejected")} />
        <Stat label={t("admin.statProducts")} value={products.length} />
        <Stat label={t("admin.statPublished")} value={count(products, "published")} />
        <Stat label={t("admin.statDrafts")} value={count(products, "draft")} />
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
      {confirmBox && <div className="mt-6">{confirmBox}</div>}

      <section className="mt-10" aria-labelledby="admin-pending">
        <h2 id="admin-pending" className="mb-4 text-lg font-extrabold text-slate-900 dark:text-slate-100">
          {t("admin.applications")}
        </h2>
        {pending.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
            {t("admin.noPending")}
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">{pending.map((s) => sellerCard(s, true))}</div>
        )}
      </section>

      <section className="mt-10" aria-labelledby="admin-sellers">
        <h2 id="admin-sellers" className="mb-4 text-lg font-extrabold text-slate-900 dark:text-slate-100">
          {t("admin.allSellers")}
        </h2>
        {sellers.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
            {t("admin.noSellers")}
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">{sellers.map((s) => sellerCard(s, s.status !== "rejected"))}</div>
        )}
      </section>

      <section className="mt-10" aria-labelledby="admin-reopen">
        <h2 id="admin-reopen" className="mb-4 text-lg font-extrabold text-slate-900 dark:text-slate-100">
          {t("admin.reopenTitle")}
        </h2>
        {reopenRequests.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
            {t("admin.noReopen")}
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {reopenRequests.map((s) => (
              <article key={s.id} className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm">
                <h3 className="truncate text-sm font-extrabold text-slate-900 dark:text-slate-100">{s.store_name}</h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  /{s.slug} · {new Date(s.closed_at).toLocaleDateString()}
                  {s.reopen_reason ? ` · ${s.reopen_reason}` : ""}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirm({ kind: "reopen", id: s.id, name: s.store_name, to: "approved", title: t("admin.approveReopen") })}
                    className="h-8 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    {t("admin.approveReopen")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirm({ kind: "reopen", id: s.id, name: s.store_name, to: "rejected", title: t("admin.rejectReopen") })}
                    className="h-8 rounded-lg border border-red-300 px-3 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950"
                  >
                    {t("admin.rejectReopen")}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="mt-10" aria-labelledby="admin-products">
        <h2 id="admin-products" className="mb-4 text-lg font-extrabold text-slate-900 dark:text-slate-100">
          {t("admin.productsMod")}
        </h2>
        {products.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
            {t("admin.noProducts")}
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {products.map((p) => (
              <article key={p.id} className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm">
                <h3 className="truncate text-sm font-extrabold text-slate-900 dark:text-slate-100">{p.title}</h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {t("admin.byStore")}: {storeOf(p.seller_id)} · {t(p.product_type === "physical" ? "phys.physical" : "phys.digital")}
                  {catName(p.category_id) && ` · ${catName(p.category_id)}`} ·{" "}
                  {Number(p.price).toLocaleString()} {p.currency} · {t(`prod.status.${p.status}`)} ·{" "}
                  {new Date(p.created_at).toLocaleDateString()}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {p.status !== "published" ? (
                    <button
                      type="button"
                      onClick={() => setConfirm({ kind: "product", id: p.id, name: p.title, to: "published", title: t("admin.confirmPublish") })}
                      className="h-8 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      {t("admin.publish")}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirm({ kind: "product", id: p.id, name: p.title, to: "draft", title: t("admin.confirmUnpublish") })}
                      className="h-8 rounded-lg border border-amber-400 px-3 text-xs font-bold text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950"
                    >
                      {t("admin.unpublish")}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setDelTarget({
                        kind: "product",
                        id: p.id,
                        title: t("admDel.deleteProduct"),
                        lines: [
                          p.title,
                          `${t("admin.byStore")}: ${storeOf(p.seller_id)}`,
                          ...(p.status === "published" ? [t("admDel.publishedWarn")] : []),
                        ],
                      })
                    }
                    className="h-8 rounded-lg border border-red-300 px-3 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950"
                  >
                    {t("admDel.delete")}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
      <section className="mt-10" aria-labelledby="admin-users">
        <h2 id="admin-users" className="mb-4 text-lg font-extrabold text-slate-900 dark:text-slate-100">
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
          <p className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
            {t("cmp.empty")}
          </p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {users.map((u) => (
              <li key={u.id} className="flex items-center gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-sm">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-extrabold text-slate-900 dark:text-slate-100">
                    {u.full_name || t("rev.anonymous")}
                  </span>
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                    {t(`cmp.role.${u.role}`)} · {new Date(u.created_at).toLocaleDateString()}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => openUserDelete(u)}
                  className="h-8 shrink-0 rounded-lg border border-red-300 px-3 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950"
                >
                  {t("admDel.delete")}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-10" aria-labelledby="admin-audit">
        <h2 id="admin-audit" className="mb-4 text-lg font-extrabold text-slate-900 dark:text-slate-100">
          {t("admDel.audit")}
        </h2>
        {audit.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
            {t("admDel.auditEmpty")}
          </p>
        ) : (
          <ul className="space-y-2">
            {audit.map((a) => (
              <li key={a.id} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 text-xs text-slate-600 dark:text-slate-400">
                <span className="font-extrabold text-slate-900 dark:text-slate-100">
                  {a.entity_type}: {a.entity_name || a.entity_id.slice(0, 8)}
                </span>
                {a.reason ? <span className="ms-2">· {a.reason}</span> : null}
                <span className="ms-2 text-slate-400">· {new Date(a.created_at).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <AdminLanding />
      <AdminCollabs />
      {delTarget && (
        <ConfirmModal
          title={delTarget.title}
          lines={delTarget.lines}
          reasonLabel={t("admDel.reason")}
          requireWord
          busy={delBusy}
          onCancel={() => {
            if (!delBusy) setDelTarget(null);
          }}
          onConfirm={(reason) => executeDelete(reason)}
        />
      )}
    </main>
  );
}

function AdminCollabs() {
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
          .from("collaboration_posts")
          .select("id,title,status,created_at")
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

  const moderate = async (id, status) => {
    try {
      const supabase = getSupabaseClient();
      const { data: session } = await supabase.auth.getSession();
      const token = session?.session?.access_token;
      if (!token) return;
      const res = await fetch(`/api/collaborations/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) return;
      if (status === "removed") {
        setItems((list) => list.filter((p) => p.id !== id));
      } else {
        setItems((list) => list.map((p) => (p.id === id ? { ...p, status } : p)));
      }
    } catch {
      // Best-effort; server enforces admin-only.
    }
  };

  if (!loaded) return null;
  return (
    <section className="mt-10" aria-labelledby="admin-collabs">
      <h2 id="admin-collabs" className="mb-4 text-lg font-extrabold text-slate-900 dark:text-slate-100">
        {t("collab.title")}
      </h2>
      {items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
          {t("collab.noPosts")}
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((p) => (
            <article key={p.id} className="flex items-center gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm">
              <span className="min-w-0 flex-1">
                <Link href={`/collaborations/${p.id}`} className="block truncate text-sm font-extrabold text-slate-900 dark:text-slate-100 hover:text-emerald-700">
                  {p.title}
                </Link>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  {t(`collab.status.${p.status}`)} · {new Date(p.created_at).toLocaleDateString()}
                </span>
              </span>
              {p.status !== "removed" && (
                <button
                  type="button"
                  onClick={() => moderate(p.id, "removed")}
                  className="h-8 shrink-0 rounded-lg border border-red-300 px-3 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950"
                >
                  {t("collab.delete")}
                </button>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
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

async function loadAll(supabase, cancelled, setSellers, setProducts, setCategories, setOwnerNames) {
  const [{ data: sellerRows }, { data: productRows }, { data: catRows }] = await Promise.all([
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
  ]);
  if (cancelled) return;
  setSellers(sellerRows || []);
  setProducts(productRows || []);
  setCategories(catRows || []);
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
        <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
          <Header />
          <AdminContent />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
