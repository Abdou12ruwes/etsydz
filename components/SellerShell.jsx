"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { safeImageUrl } from "@/lib/safeUrl";

const NAV_ITEMS = [
  { href: "/seller", labelKey: "dash.title", icon: "grid" },
  { href: "/seller/analytics", labelKey: "dash.analytics", icon: "chart" },
  { href: "/seller/orders", labelKey: "land.orders", icon: "bag" },
  { href: "/seller/landing", labelKey: "land.title", icon: "layout" },
  { href: "/messages", labelKey: "nav.messages", icon: "chat" },
  { href: "/seller/notifications", labelKey: "nt.title", icon: "bell" },
  { href: "/seller/trash", labelKey: "dash.trash", icon: "trash" },
];

function navIcon(name) {
  const cls = "h-5 w-5 shrink-0";
  switch (name) {
    case "grid":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={cls} aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></svg>
      );
    case "chart":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className={cls} aria-hidden="true"><path d="M4 20V10" /><path d="M10 20V4" /><path d="M16 20v-7" /><path d="M22 20H2" /></svg>
      );
    case "bag":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" className={cls} aria-hidden="true"><path d="M6 8h15l-1.5 12h-12z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></svg>
      );
    case "layout":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={cls} aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18" /><circle cx="6.5" cy="6.5" r="0.5" fill="currentColor" /></svg>
      );
    case "chat":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" className={cls} aria-hidden="true"><path d="M21 12a8 8 0 0 1-8 8H4l2-3a8 8 0 1 1 15-5z" /></svg>
      );
    case "bell":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={cls} aria-hidden="true"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8" /><path d="M10.3 21a2 2 0 0 0 3.4 0" /></svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className={cls} aria-hidden="true"><path d="M4 7h16" /><path d="M9 7V5h6v2" /><path d="M6 7l1 13h10l1-13" /></svg>
      );
  }
}

// Persistent seller sidebar: visible on every /seller/* page. Store card
// + vertical nav with the current section highlighted.
function SellerSidebar() {
  const { t } = useLanguage();
  const { user } = useAuth();
  const pathname = usePathname();
  const [store, setStore] = useState(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const supabase = getSupabaseClient();
        if (!supabase) return;
        const { data } = await supabase
          .from("sellers")
          .select("id,store_name,slug,logo_url,status")
          .eq("user_id", user.id)
          .maybeSingle();
        if (!cancelled) setStore(data || null);
      } catch {
        // Sidebar is auxiliary; pages gate themselves.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const isActive = (href) =>
    href === "/seller" ? pathname === "/seller" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <aside className="w-full shrink-0 lg:w-64">
      <div className="flex flex-col gap-4 lg:sticky lg:top-20">
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm">
          {store && safeImageUrl(store.logo_url) ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={safeImageUrl(store.logo_url)}
              alt={store.store_name}
              className="h-12 w-12 shrink-0 rounded-xl bg-slate-100 dark:bg-slate-800 object-cover"
            />
          ) : (
            <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-xl font-black text-white">
              {store ? store.store_name.charAt(0) : "·"}
            </span>
          )}
          <div className="min-w-0">
            {store ? (
              <Link href={`/stores/${store.slug}`} className="truncate text-base font-extrabold text-slate-900 dark:text-slate-100 hover:text-emerald-700 dark:hover:text-emerald-400">
                {store.store_name}
              </Link>
            ) : (
              <p className="truncate text-base font-extrabold text-slate-900 dark:text-slate-100">
                {t("dash.title")}
              </p>
            )}
            {store && (
              <p className="mt-0.5 truncate text-sm text-slate-500 dark:text-slate-400" dir="ltr">/{store.slug}</p>
            )}
          </div>
        </div>
        <nav aria-label={t("dash.title")} className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:rounded-2xl lg:border lg:border-slate-200 lg:dark:border-slate-700 lg:bg-white lg:dark:bg-slate-900 lg:p-2 lg:shadow-sm">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex shrink-0 items-center gap-3 whitespace-nowrap rounded-xl px-4 py-3 text-sm font-bold transition-colors ${
                  active
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-400 lg:border-transparent"
                }`}
              >
                {navIcon(item.icon)}
                {t(item.labelKey)}
              </Link>
            );
          })}
        </nav>
      </div>
    </aside>
  );
}

export default function SellerShell({ children }) {
  return (
    <LanguageProvider>
      <AuthProvider>
        <SellerFrame>{children}</SellerFrame>
      </AuthProvider>
    </LanguageProvider>
  );
}

// Same shell without providers (for pages that already provide them,
// e.g. /messages which is shared between buyers and sellers).
export function SellerFrame({ children }) {
  return (
    <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
      <Header />
      <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <div className="flex flex-col gap-6 lg:flex-row">
          <SellerSidebar />
          <div className="min-w-0 flex-1">{children}</div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
