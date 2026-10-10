"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/components/LanguageProvider";
import { useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";

function Stars({ value }) {
  return (
    <span aria-label={`${value}/5`} className="text-amber-500">
      {"★".repeat(value)}
      <span className="text-slate-300">{"★".repeat(5 - value)}</span>
    </span>
  );
}

async function loadReviews(supabase, productId, uid) {
  const { data: approved } = await supabase
    .from("reviews")
    .select("id,user_id,rating,comment,created_at")
    .eq("product_id", productId)
    .eq("status", "approved")
    .order("created_at", { ascending: false });
  let mine = null;
  if (uid) {
    const { data } = await supabase
      .from("reviews")
      .select("id,rating,comment,status")
      .eq("product_id", productId)
      .eq("user_id", uid)
      .maybeSingle();
    mine = data || null;
  }
  const ids = [...new Set([...(approved || []).map((r) => r.user_id), ...(mine ? [uid] : [])])];
  const map = {};
  if (ids.length > 0) {
    const { data: profs } = await supabase.from("public_profile_names").select("id,full_name").in("id", ids);
    for (const p of profs || []) map[p.id] = p.full_name;
  }
  return { approved: approved || [], mine, map };
}

// Reviews for one product. productId comes from the loaded product, user_id
// from the session. RLS: anyone reads approved; authors read/write own as
// pending; unique(product_id,user_id) blocks duplicates.
export default function ReviewSection({ productId }) {
  const { t } = useLanguage();
  const { user, loading } = useAuth();
  const router = useRouter();
  const [reviews, setReviews] = useState([]);
  const [names, setNames] = useState({});
  const [own, setOwn] = useState(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (loading) return;
      try {
        const supabase = getSupabaseClient();
        if (!supabase) return;
        const { approved, mine, map } = await loadReviews(supabase, productId, user?.id);
        if (cancelled) return;
        setReviews(approved);
        setOwn(mine);
        setNames(map);
        if (mine) {
          setRating(mine.rating);
          setComment(mine.comment || "");
        }
      } catch {
        // Section stays empty on error.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loading, user, productId]);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    if (!user) return;
    if (rating < 1 || rating > 5) return setError(t("rev.ratingRequired"));
    setBusy(true);
    try {
      const supabase = getSupabaseClient();
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) return setError(t("rev.loginRequired"));
      // Instant publish through the server API (no moderation queue).
      const res = await fetch("/api/reviews/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ productId, rating, comment: comment.trim() }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || !out?.ok) {
        if (out?.error === "already-submitted") return setError(t("rev.alreadySubmitted"));
        if (out?.error === "bad-rating") return setError(t("rev.ratingRequired"));
        if (out?.error === "not-eligible") return setError(t("ord.notEligible"));
        if (res.status === 401 || out?.error === "missing token" || out?.error === "invalid session") {
          setError(t("rev.loginRequired"));
          setTimeout(() => router.push("/login"), 1500);
          return;
        }
        return setError(t("rev.failed"));
      }
      setNotice(t("rev.submitted"));
      const refreshed = await loadReviews(supabase, productId, user.id);
      setReviews(refreshed.approved);
      setOwn(refreshed.mine);
      setNames(refreshed.map);
    } catch {
      setError(t("rev.failed"));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    try {
      const supabase = getSupabaseClient();
      await supabase.from("reviews").delete().eq("id", own.id).eq("user_id", user.id);
      setOwn(null);
      setRating(0);
      setComment("");
      setConfirmDelete(false);
      const refreshed = await loadReviews(supabase, productId, user.id);
      setReviews(refreshed.approved);
      setNames(refreshed.map);
    } catch {
      setError(t("rev.failed"));
    }
  };

  const avg =
    reviews.length > 0
      ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)
      : null;
  const dist = [5, 4, 3, 2, 1].map((s) => ({
    stars: s,
    n: reviews.filter((r) => r.rating === s).length,
  }));

  return (
    <section className="mt-12" aria-labelledby="reviews-heading">
      <h2 id="reviews-heading" className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
        {t("rev.title")}
      </h2>

      {reviews.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{t("rev.empty")}</p>
      ) : (
        <div className="mt-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            <span className="text-2xl font-black text-slate-900 dark:text-slate-100">{avg}</span> ·{" "}
            {reviews.length} {t("rev.count")}
          </p>
          <div className="mt-3 space-y-1.5">
            {dist.map((d) => (
              <div key={d.stars} className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="w-6 shrink-0 font-bold">{d.stars}★</span>
                <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <span
                    className="block h-full rounded-full bg-amber-400"
                    style={{ width: `${reviews.length ? Math.round((d.n / reviews.length) * 100) : 0}%` }}
                  />
                </span>
                <span className="w-6 shrink-0 text-end">{d.n}</span>
              </div>
            ))}
          </div>
          <ul className="mt-5 space-y-4 border-t border-slate-100 dark:border-slate-800 pt-5">
            {reviews.map((r) => (
              <li key={r.id} className="text-sm">
                <p className="flex items-center gap-2">
                  <Stars value={r.rating} />
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    {names[r.user_id] || t("rev.anonymous")}
                  </span>
                  <span className="text-xs text-slate-400 dark:text-slate-500">
                    {new Date(r.created_at).toLocaleDateString()}
                  </span>
                </p>
                {r.comment && <p className="mt-1 leading-6 text-slate-600 dark:text-slate-400">{r.comment}</p>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-6 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
        {loading ? null : !user ? (
          <div className="text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">{t("rev.loginRequired")}</p>
            <Link
              href="/login"
              className="mt-3 inline-block rounded-full bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
            >
              {t("auth.loginButton")}
            </Link>
          </div>
        ) : own && own.status !== "pending" ? (
          <p className="text-sm font-medium text-slate-600 dark:text-slate-400">{t("rev.alreadySubmitted")}</p>
        ) : (
          <form onSubmit={submit} noValidate>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
              {own ? t("rev.editTitle") : t("rev.addTitle")}
            </h3>
            <div className="mt-3" role="group" aria-label={t("rev.rating")}>
              <p className="mb-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">{t("rev.rating")}</p>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setRating(s)}
                    aria-pressed={rating === s}
                    aria-label={`${s}/5`}
                    className={`h-10 w-10 rounded-lg border text-xl transition-colors ${
                      s <= rating
                        ? "border-amber-400 bg-amber-50 dark:bg-amber-950 text-amber-500"
                        : "border-slate-200 dark:border-slate-700 text-slate-300 hover:border-amber-300"
                    }`}
                  >
                    <span aria-hidden="true">★</span>
                  </button>
                ))}
                <span className="ms-2 self-center text-sm font-bold text-slate-600 dark:text-slate-400">
                  {rating > 0 ? `${rating}/5` : ""}
                </span>
              </div>
            </div>
            <label htmlFor="rev-comment" className="mb-1.5 mt-4 block text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t("rev.comment")}
            </label>
            <textarea
              id="rev-comment"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={3}
              maxLength={1000}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-sm outline-none focus:border-emerald-500 focus:bg-white"
            />
            {error && (
              <p role="alert" className="mt-3 rounded-xl bg-red-50 dark:bg-red-950 px-4 py-2.5 text-sm font-medium text-red-700 dark:text-red-400">
                {error}
              </p>
            )}
            {notice && (
              <p role="status" className="mt-3 rounded-xl bg-emerald-50 dark:bg-emerald-950 px-4 py-2.5 text-sm font-medium text-emerald-800 dark:text-emerald-300">
                {notice}
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={busy}
                className="h-11 rounded-xl bg-emerald-600 px-6 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                {own ? t("rev.update") : t("rev.submit")}
              </button>
              {own && (
                confirmDelete ? (
                  <>
                    <span className="self-center text-xs font-semibold text-red-700 dark:text-red-400">
                      {t("rev.confirmDelete")}
                    </span>
                    <button
                      type="button"
                      onClick={remove}
                      className="h-11 rounded-xl bg-red-600 px-4 text-sm font-bold text-white hover:bg-red-700"
                    >
                      {t("dash.confirmYes")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 px-4 text-sm font-semibold text-slate-600 dark:text-slate-400"
                    >
                      {t("dash.confirmNo")}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="h-11 rounded-xl border border-red-300 px-4 text-sm font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950"
                  >
                    {t("rev.delete")}
                  </button>
                ))}
            </div>
            {own && own.status === "pending" && (
              <p className="mt-3 text-xs text-slate-400 dark:text-slate-500">{t("rev.pendingNote")}</p>
            )}
          </form>
        )}

        {user && own && (
          <div className="mt-4 border-t border-slate-100 dark:border-slate-800 pt-4">
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">{t("rev.yourReview")}</p>
            <p className="mt-1 text-sm">
              <Stars value={own.rating} />
              {own.comment && <span className="ms-2 text-slate-600 dark:text-slate-400">{own.comment}</span>}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
