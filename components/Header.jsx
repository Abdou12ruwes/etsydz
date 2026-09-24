"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/components/LanguageProvider";
import { useAuth } from "@/components/AuthProvider";
import NotificationBell from "@/components/NotificationBell";
import MessageIcon from "@/components/MessageIcon";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { LOCALES } from "@/lib/i18n";

export default function Header() {
  const { lang, setLang, t } = useLanguage();
  const { user, loading, signOut } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState("");
  const router = useRouter();

  const submitSearch = (e) => {
    e.preventDefault();
    router.push(`/products?search=${encodeURIComponent(query.trim())}`);
    setMenuOpen(false);
  };

  const handleLogout = async () => {
    await signOut();
    setMenuOpen(false);
    router.push("/");
  };

  const displayName =
    user?.user_metadata?.full_name || user?.email || "";

  // "My store" label once the user owns a seller record. /sell stays the
  // target until the dashboard phase; no dashboard is created here.
  const [hasStore, setHasStore] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!user) {
        await Promise.resolve();
        if (!cancelled) {
          setHasStore(false);
          setIsAdmin(false);
        }
        return;
      }
      try {
        const supabase = getSupabaseClient();
        if (!supabase) return;
        const { data } = await supabase
          .from("sellers")
          .select("id")
          .eq("user_id", user.id)
          .maybeSingle();
        if (!cancelled) setHasStore(Boolean(data));
        // Admin badge comes from the profiles table on every auth change.
        // Hiding the link is UX only; /admin re-verifies the role itself.
        const { data: profile } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .maybeSingle();
        if (!cancelled) setIsAdmin(profile?.role === "admin");
      } catch {
        // Keep the default labels on error.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);
  const sellLabel = hasStore ? t("nav.myStore") : t("nav.sell");

  const links = [
    { href: "/", label: t("nav.home") },
    { href: "/categories", label: t("nav.categories") },
    { href: "/stores", label: t("nav.stores") },
    { href: "/about", label: t("nav.about") },
  ];

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:gap-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2" aria-label="Etsydz">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-lg font-black text-white">
            E
          </span>
          <span className="text-xl font-extrabold tracking-tight text-slate-900">
            Etsydz
          </span>
        </Link>

        <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex" aria-label="Main">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="transition-colors hover:text-emerald-700">
              {l.label}
            </Link>
          ))}
        </nav>

        <form onSubmit={submitSearch} className="ms-auto hidden min-w-0 flex-1 max-w-xs items-center lg:flex" role="search">
          <label htmlFor="header-search" className="sr-only">
            {t("search.label")}
          </label>
          <input
            id="header-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("hero.searchPlaceholder")}
            className="h-10 w-full rounded-full border border-slate-200 bg-slate-50 px-4 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white"
          />
        </form>

        <select
          value={lang}
          onChange={(e) => setLang(e.target.value)}
          aria-label="Language"
          className="h-10 cursor-pointer rounded-full border border-slate-200 bg-white px-2 text-sm font-medium text-slate-700 outline-none focus:border-emerald-500"
        >
          {LOCALES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.label}
            </option>
          ))}
        </select>

        <Link
          href={hasStore ? "/seller" : "/sell"}
          className="hidden h-10 items-center rounded-full bg-emerald-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 sm:flex"
        >
          {sellLabel}
        </Link>

        {!loading && isAdmin && (
          <Link
            href="/admin"
            className="hidden h-10 items-center rounded-full bg-slate-900 px-4 text-sm font-semibold text-white transition-colors hover:bg-slate-700 sm:flex"
          >
            {t("nav.admin")}
          </Link>
        )}

        {!loading && !user && (
          <>
            <Link
              href="/login"
              className="hidden h-10 items-center text-sm font-semibold text-slate-700 hover:text-emerald-700 md:flex"
            >
              {t("auth.loginButton")}
            </Link>
            <Link
              href="/signup"
              className="hidden h-10 items-center rounded-full border border-slate-300 px-4 text-sm font-semibold text-slate-800 transition-colors hover:border-emerald-500 hover:text-emerald-700 md:flex"
            >
              {t("auth.createAccount")}
            </Link>
          </>
        )}
        {!loading && user && (
          <>
            <Link
              href="/favorites"
              className="hidden h-10 items-center text-sm font-semibold text-slate-700 hover:text-emerald-700 md:flex"
            >
              {t("nav.favorites")}
            </Link>
            <Link
              href="/following"
              className="hidden h-10 items-center text-sm font-semibold text-slate-700 hover:text-emerald-700 md:flex"
            >
              {t("nav.following")}
            </Link>
            <span className="hidden max-w-[140px] truncate text-sm font-semibold text-slate-700 md:block" title={displayName}>
              {displayName}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="hidden h-10 items-center rounded-full border border-slate-300 px-4 text-sm font-semibold text-slate-700 transition-colors hover:border-red-400 hover:text-red-600 md:flex"
            >
              {t("auth.logout")}
            </button>
            <span className="hidden md:block">
              <NotificationBell />
            </span>
            <span className="hidden md:block">
              <MessageIcon />
            </span>
          </>
        )}

        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          aria-expanded={menuOpen}
          aria-label="Menu"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 text-slate-700 md:hidden"
        >
          <span aria-hidden="true" className="text-lg">{menuOpen ? "✕" : "☰"}</span>
        </button>
      </div>

      {menuOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-3 md:hidden">
          <form onSubmit={submitSearch} className="mb-3 flex gap-2" role="search">
            <label htmlFor="mobile-search" className="sr-only">
              {t("search.label")}
            </label>
            <input
              id="mobile-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("hero.searchPlaceholder")}
              className="h-11 min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              className="h-11 shrink-0 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white"
            >
              {t("nav.search")}
            </button>
          </form>
          <nav className="flex flex-col gap-1" aria-label="Mobile">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setMenuOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                {l.label}
              </Link>
            ))}
            <Link
              href={hasStore ? "/seller" : "/sell"}
              onClick={() => setMenuOpen(false)}
              className="mt-1 rounded-lg bg-emerald-600 px-3 py-2.5 text-center text-sm font-semibold text-white"
            >
              {sellLabel}
            </Link>
            {!loading && isAdmin && (
              <Link
                href="/admin"
                onClick={() => setMenuOpen(false)}
                className="rounded-lg bg-slate-900 px-3 py-2.5 text-center text-sm font-semibold text-white"
              >
                {t("nav.admin")}
              </Link>
            )}
            {!loading && !user && (
              <>
                <Link
                  href="/login"
                  onClick={() => setMenuOpen(false)}
                  className="rounded-lg border border-slate-200 px-3 py-2.5 text-center text-sm font-semibold text-slate-700"
                >
                  {t("auth.loginButton")}
                </Link>
                <Link
                  href="/signup"
                  onClick={() => setMenuOpen(false)}
                  className="rounded-lg border border-emerald-600 px-3 py-2.5 text-center text-sm font-semibold text-emerald-700"
                >
                  {t("auth.createAccount")}
                </Link>
              </>
            )}
            {!loading && user && (
              <>
                <p className="truncate rounded-lg bg-slate-50 px-3 py-2.5 text-center text-sm font-semibold text-slate-700">
                  {displayName}
                </p>
                <Link
                  href="/favorites"
                  onClick={() => setMenuOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  {t("nav.favorites")}
                </Link>
                <Link
                  href="/following"
                  onClick={() => setMenuOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  {t("nav.following")}
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="rounded-lg border border-slate-200 px-3 py-2.5 text-center text-sm font-semibold text-red-600"
                >
                  {t("auth.logout")}
                </button>
                <div className="flex justify-center gap-2 py-1">
                  <NotificationBell onNavigate={() => setMenuOpen(false)} />
                  <MessageIcon onNavigate={() => setMenuOpen(false)} />
                </div>
              </>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
