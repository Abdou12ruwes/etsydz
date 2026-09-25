"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/components/LanguageProvider";

// Live countdown to a deal's end time. Ticks every second, cleans up on
// unmount. Purely presentational: liveness is decided by isDealLive().
export default function DealCountdown({ endsAt, compact }) {
  const { t } = useLanguage();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const diff = Math.max(0, new Date(endsAt).getTime() - now);
  const d = Math.floor(diff / 86400000);
  const h = Math.floor((diff % 86400000) / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  const s = Math.floor((diff % 60000) / 1000);
  const pad = (n) => String(n).padStart(2, "0");
  const parts =
    d > 0
      ? [
          [pad(d), t("deal.day")],
          [pad(h), t("deal.hour")],
          [pad(m), t("deal.minute")],
        ]
      : [
          [pad(h), t("deal.hour")],
          [pad(m), t("deal.minute")],
          [pad(s), t("deal.second")],
        ];

  return (
    <span
      className={`inline-flex items-center gap-1.5 ${compact ? "" : "rounded-xl bg-slate-950/80 px-3 py-1.5"}`}
      role="timer"
      aria-live="off"
    >
      {parts.map(([v, unit], i) => (
        <span key={unit} className="flex items-baseline gap-0.5">
          {i > 0 && (
            <span aria-hidden="true" className={compact ? "text-slate-400" : "text-white/50"}>
              :
            </span>
          )}
          <span className={`font-black tabular-nums ${compact ? "text-xs text-slate-700 dark:text-slate-300" : "text-sm text-white"}`}>
            {v}
          </span>
          <span className={`text-[10px] font-semibold ${compact ? "text-slate-400" : "text-white/60"}`}>
            {unit}
          </span>
        </span>
      ))}
    </span>
  );
}
