"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import FileUploader from "@/components/FileUploader";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";

const RETENTION_DAYS = 7;

function daysLeft(deletedAt) {
  const elapsed = (Date.now() - new Date(deletedAt).getTime()) / 86400000;
  return Math.max(0, Math.ceil(RETENTION_DAYS - elapsed));
}

function TrashContent() {
  const { t } = useLanguage();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [phase, setPhase] = useState("loading");
  const [seller, setSeller] = useState(null);
  const [items, setItems] = useState([]);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [uploads, setUploads] = useState({});

  const load = async (supabase, sellerId) => {
    const { data: trashed } = await supabase
      .from("products")
      .select("id,title,slug,status,previous_status,deleted_at,is_archived,file_path,file_name")
      .eq("seller_id", sellerId)
      .not("deleted_at", "is", null)
      .order("deleted_at", { ascending: false });
    const { data: archived } = await supabase
      .from("products")
      .select("id,title,slug,status,previous_status,deleted_at,is_archived,file_path,file_name")
      .eq("seller_id", sellerId)
      .eq("is_archived", true)
      .order("deleted_at", { ascending: false });
    const seen = new Set();
    const merged = [];
    for (const p of [...(trashed || []), ...(archived || [])]) {
      if (!seen.has(p.id)) {
        seen.add(p.id);
        merged.push(p);
      }
    }
    return merged;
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
        if (!cancelled) setPhase("error");
        return;
      }
      const { data: sellerRow } = await supabase
        .from("sellers")
        .select("id,status,closed_at")
        .eq("user_id", user.id)
        .maybeSingle();
      if (cancelled) return;
      if (!sellerRow) {
        setPhase("no-store");
        return;
      }
      setSeller(sellerRow);
      const rows = await load(supabase, sellerRow.id);
      if (!cancelled) {
        setItems(rows);
        setPhase("ready");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user, router]);

  const restore = async (p) => {
    setError("");
    setNotice("");
    // Archived products whose file was permanently deleted need a new upload.
    const uploaded = uploads[p.id];
    if (p.is_archived && p.file_name && !p.file_path && !uploaded) {
      return setError(t("trash.needFile"));
    }
    // A closed store cannot bring back public products.
    if (seller.closed_at && (p.previous_status === "published" || (!p.previous_status && p.status === "published"))) {
      return setError(t("set.closedNote"));
    }
    try {
      const supabase = getSupabaseClient();
      const patch = {
        deleted_at: null,
        status: p.previous_status || "draft",
        previous_status: null,
        is_archived: false,
      };
      if (uploaded) {
        patch.file_path = uploaded.path;
        patch.file_name = uploaded.name;
        patch.file_size_bytes = uploaded.size;
      }
      const { error } = await supabase
        .from("products")
        .update(patch)
        .eq("id", p.id)
        .eq("seller_id", seller.id);
      if (error) return setError(t("dash.saveFailed"));
      // Restoring with a replacement file starts a fresh download allowance.
      if (uploaded) {
        try {
          const { data } = await supabase.auth.getSession();
          const token = data?.session?.access_token;
          if (token) {
            await fetch("/api/downloads/reset", {
              method: "POST",
              headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
              body: JSON.stringify({ productId: p.id }),
            });
          }
        } catch {
          // Best-effort; restore already succeeded.
        }
      }
      const rows = await load(supabase, seller.id);
      setItems(rows);
      setUploads((u) => {
        const next = { ...u };
        delete next[p.id];
        return next;
      });
      setNotice(t("trash.restored"));
    } catch {
      setError(t("dash.saveFailed"));
    }
  };

  if (phase === "loading" || phase === "error") {
    return (
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-14 text-center sm:px-6">
        <p className="text-sm text-slate-500 dark:text-slate-400">{t("dash.loading")}</p>
      </main>
    );
  }

  if (phase === "no-store") {
    return (
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-14 text-center sm:px-6">
        <p className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 text-sm font-medium text-slate-700 dark:text-slate-300">
          {t("dash.noStore")}
        </p>
        <Link href="/sell" className="mt-5 inline-block rounded-full bg-emerald-600 px-7 py-3 text-sm font-bold text-white">
          {t("dash.createStore")}
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100">{t("trash.title")}</h1>
      {notice && (
        <p role="status" className="mt-4 rounded-xl bg-emerald-50 dark:bg-emerald-950 px-4 py-3 text-sm font-medium text-emerald-800 dark:text-emerald-300">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-red-50 dark:bg-red-950 px-4 py-3 text-sm font-medium text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
      {items.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          {t("trash.empty")}
        </p>
      ) : (
        <div className="mt-6 space-y-4">
          {items.map((p) => (
            <article key={p.id} className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm">
              <h2 className="truncate text-sm font-extrabold text-slate-900 dark:text-slate-100">{p.title}</h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {t("trash.originalStatus")}: {t(`prod.status.${p.previous_status || p.status}`)} ·{" "}
                {t("trash.deletedOn")}: {new Date(p.deleted_at).toLocaleDateString()} ·{" "}
                {p.is_archived ? (
                  <span className="font-bold text-slate-700 dark:text-slate-300">{t("trash.archived")}</span>
                ) : (
                  <span>{t("trash.daysLeft")}: {daysLeft(p.deleted_at)}</span>
                )} ·{" "}
                {p.file_path ? t("trash.fileKept") : p.file_name ? t("trash.fileGone") : "–"}
              </p>
              {p.is_archived && (
                <p className="mt-2 rounded-xl bg-slate-100 dark:bg-slate-800 px-3 py-2 text-xs text-slate-500 dark:text-slate-400">
                  {t("trash.archivedNote")}
                </p>
              )}
              {p.is_archived && p.file_name && !p.file_path && !uploads[p.id] && (
                <div className="mt-3">
                  <FileUploader
                    sellerId={seller.id}
                    productId={p.id}
                    existing={null}
                    persisted={false}
                    onChange={(meta) => {
                      if (meta) setUploads((u) => ({ ...u, [p.id]: meta }));
                    }}
                  />
                </div>
              )}
              {uploads[p.id] && (
                <p className="mt-2 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  {uploads[p.id].name} ✓
                </p>
              )}
              <div className="mt-3">
                <button
                  type="button"
                  onClick={() => restore(p)}
                  className="h-9 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  {t("trash.restore")}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
      <Link href="/seller" className="mt-6 inline-block text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">
        ← {t("dash.title")}
      </Link>
    </main>
  );
}

export default function TrashPage() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
          <Header />
          <TrashContent />
          <Footer />
        </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
