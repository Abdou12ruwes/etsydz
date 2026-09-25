"use client";

import Link from "next/link";
import { useLanguage } from "@/components/LanguageProvider";
import { categoryName } from "@/components/CategoriesSection";

export function collabStatusOf(post) {
  if (!post) return "closed";
  if (post.status !== "open") return post.status;
  if (post.expires_at && new Date(post.expires_at).getTime() <= Date.now()) return "expired";
  return "open";
}

// Public opportunity card. Shows only public-safe fields (no contact data).
export default function CollaborationCard({ post, category }) {
  const { lang, t } = useLanguage();
  const status = collabStatusOf(post);
  const budget =
    post.budget_min != null || post.budget_max != null
      ? `${post.budget_min != null ? Number(post.budget_min).toLocaleString() : "…"} – ${
          post.budget_max != null ? Number(post.budget_max).toLocaleString() : "…"
        } ${post.currency || "DZD"}`
      : null;

  return (
    <Link
      href={`/collaborations/${post.id}`}
      className="group flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md hover:border-emerald-500"
    >
      <span className="flex flex-wrap items-center gap-1.5">
        <span className="rounded-full bg-emerald-50 dark:bg-emerald-950 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
          {t(`collab.type.${post.collaboration_type}`)}
        </span>
        {post.product_type && (
          <span className="rounded-full bg-sky-50 dark:bg-sky-950 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wide text-sky-700 dark:text-sky-300">
            {post.product_type === "physical" ? t("phys.physical") : t("phys.digital")}
          </span>
        )}
        {post.remote_allowed && (
          <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[10px] font-bold text-slate-500 dark:text-slate-400">
            {t("collab.remote")}
          </span>
        )}
      </span>
      <span className="mt-2.5 line-clamp-2 min-h-12 text-sm font-extrabold leading-6 tracking-tight text-slate-900 dark:text-slate-100 group-hover:text-emerald-700">
        {post.title}
      </span>
      <span className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500 dark:text-slate-400">
        {post.description}
      </span>
      <span className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
        {category && <span>{categoryName(category, lang)}</span>}
        {budget && (
          <span className="font-extrabold text-emerald-700 dark:text-emerald-400" dir="ltr">
            {budget}
          </span>
        )}
        {post.location && <span>{post.location}</span>}
      </span>
      <span className="mt-2 text-[11px] text-slate-400">
        {post.expires_at ? `${t("collab.expires")}: ${new Date(post.expires_at).toLocaleDateString()}` : t("collab.noExpiry")} · {t(`collab.status.${status}`)}
      </span>
    </Link>
  );
}
