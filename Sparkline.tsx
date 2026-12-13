import type { GapPoint } from "@/lib/gaps";

/** Errors per session. Hollow dot = skill not tested that session. */
export default function Sparkline({ series, label }: { series: GapPoint[]; label: string }) {
  const w = 130, h = 36, pad = 5;
  const max = Math.max(1, ...series.map((p) => p.errors));
  const x = (i: number) => (series.length === 1 ? w / 2 : pad + (i * (w - 2 * pad)) / (series.length - 1));
  const y = (v: number) => h - pad - (v / max) * (h - 2 * pad);
  const tested = series.map((p, i) => ({ ...p, i })).filter((p) => p.asked > 0);
  const path = tested.map((p, k) => `${k ? "L" : "M"}${x(p.i).toFixed(1)},${y(p.errors).toFixed(1)}`).join(" ");
  const desc = series.map((p) => (p.asked ? String(p.errors) : "–")).join(", ");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${label} errors by session: ${desc}`}>
      <line x1={pad} x2={w - pad} y1={h - pad} y2={h - pad} stroke="#E6ECF7" strokeWidth={2} />
      <path d={path} fill="none" stroke="#0E1F45" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
      {series.map((p, i) =>
        p.asked > 0 ? (
          <circle key={i} cx={x(i)} cy={y(p.errors)} r={3.5} fill={i === series.length - 1 ? "#F2A541" : "#0E1F45"} stroke="#0E1F45" strokeWidth={1.5} />
        ) : (
          <circle key={i} cx={x(i)} cy={h - pad} r={3} fill="#fff" stroke="#3D5A99" strokeWidth={1.5} />
        ),
      )}
    </svg>
  );
}
