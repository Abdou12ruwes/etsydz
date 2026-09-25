"use client";

import { useLanguage } from "@/components/LanguageProvider";

// Shared intelligence UI atoms: stat cards, bars, section shells.
// CSS/SVG only, no chart dependency, dark-mode + RTL safe.
export function StatCard({ label, value, sub }) {
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 text-center shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md">
      <p className="text-2xl font-black tabular-nums text-slate-900 dark:text-slate-100">{value}</p>
      <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">{label}</p>
      {sub != null && sub !== "" && (
        <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">{sub}</p>
      )}
    </div>
  );
}

export function Section({ id, title, subtitle, children }) {
  return (
    <section className="mt-10" aria-labelledby={id}>
      <h2 id={id} className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
        {title}
      </h2>
      {subtitle && (
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>
      )}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function HBar({ label, value, max, suffix }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="min-w-0 truncate font-bold text-slate-700 dark:text-slate-300">{label}</span>
        <span className="shrink-0 font-black tabular-nums text-slate-900 dark:text-slate-100">
          {Number(value).toLocaleString()}
          {suffix ? ` ${suffix}` : ""}
        </span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="img" aria-label={`${label}: ${value}`}>
        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function Empty({ text }) {
  const { t } = useLanguage();
  return (
    <p className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
      {text || t("mi.empty")}
    </p>
  );
}

export function PeriodFilter({ value, onChange }) {
  const { t } = useLanguage();
  const opts = [
    ["1", t("mi.p1")],
    ["7", t("mi.p7")],
    ["30", t("mi.p30")],
    ["90", t("mi.p90")],
  ];
  return (
    <span className="flex items-center gap-2">
      <label htmlFor="mi-period" className="text-xs font-bold text-slate-500 dark:text-slate-400">
        {t("mi.period")}
      </label>
      <select
        id="mi-period"
        value={String(value)}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-9 cursor-pointer rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-700 dark:text-slate-300 outline-none focus:border-emerald-500"
      >
        {opts.map(([v, label]) => (
          <option key={v} value={v}>
            {label}
          </option>
        ))}
      </select>
    </span>
  );
}

export function TypeFilter({ value, onChange }) {
  const { t } = useLanguage();
  const opts = [
    ["all", t("phys.allTypes")],
    ["digital", t("phys.digital")],
    ["physical", t("phys.physical")],
  ];
  return (
    <span className="flex rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1" role="group" aria-label={t("phys.filterType")}>
      {opts.map(([v, label]) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(v)}
          aria-pressed={value === v}
          className={`h-8 rounded-full px-3 text-xs font-bold transition-colors sm:px-4 ${
            value === v ? "bg-emerald-600 text-white" : "text-slate-600 dark:text-slate-300 hover:text-emerald-700"
          }`}
        >
          {label}
        </button>
      ))}
    </span>
  );
}
