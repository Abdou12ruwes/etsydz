"use client";

// Daily activity bars (views + clicks), pure SVG, theme-aware via
// currentColor, responsive via viewBox. Text equivalents accompany it.
export default function ActivityChart({ points }) {
  const data = Array.isArray(points) ? points : [];
  const max = Math.max(1, ...data.map((p) => Math.max(p.views || 0, p.clicks || 0)));
  const W = 640;
  const H = 200;
  const pad = 26;
  const n = Math.max(1, data.length);
  const gw = (W - pad * 2) / n;
  const bw = Math.min(14, (gw - 8) / 2);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full text-slate-200 dark:text-slate-700" role="img" aria-label="activity chart">
      {[0.25, 0.5, 0.75, 1].map((f) => (
        <line
          key={f}
          x1={pad}
          x2={W - 8}
          y1={H - pad - (H - pad * 2) * f}
          y2={H - pad - (H - pad * 2) * f}
          stroke="currentColor"
          strokeWidth="1"
        />
      ))}
      {data.map((p, i) => {
        const hv = ((H - pad * 2) * (p.views || 0)) / max;
        const hc = ((H - pad * 2) * (p.clicks || 0)) / max;
        const x0 = pad + i * gw + (gw - bw * 2) / 2;
        return (
          <g key={p.day || i}>
            <rect x={x0} y={H - pad - hv} width={bw} height={Math.max(hv, p.views > 0 ? 2 : 0)} rx="2" fill="#10b981">
              <title>{`${p.day}: ${p.views} views`}</title>
            </rect>
            <rect x={x0 + bw} y={H - pad - hc} width={bw} height={Math.max(hc, p.clicks > 0 ? 2 : 0)} rx="2" fill="#f59e0b">
              <title>{`${p.day}: ${p.clicks} clicks`}</title>
            </rect>
          </g>
        );
      })}
      <g fontSize="9" fill="currentColor" className="text-slate-500 dark:text-slate-400">
        {[data[0], data[Math.floor((n - 1) / 2)], data[n - 1]].map(
          (p, i) =>
            p && (
              <text key={i} x={pad + ((W - pad * 2) * i) / 2} y={H - 8} textAnchor="middle">
                {(p.day || "").slice(5)}
              </text>
            )
        )}
      </g>
    </svg>
  );
}
