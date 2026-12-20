/* Charts of the finance planner: Sankey of the month and the net worth over time. */
const eur0 = (n: number) => n.toLocaleString("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

/** Income on the left, flowing into the spending categories and what is left. */
export function Sankey({ income, parts: all }: { income: number; parts: { name: string; value: number; color: string }[] }) {
  const W = 640, H = 260, NODE = 14, GAP = 6;
  // Small items would overlap; they are shown together
  const big = Math.max(income, all.reduce((s, p) => s + p.value, 0)) * 0.05;
  const small = all.filter((p) => p.value < big);
  const parts = small.length > 1 ? [...all.filter((p) => p.value >= big), { name: `Weitere (${small.length})`, value: small.reduce((s, p) => s + p.value, 0), color: "#6e6e6e" }] : all;
  const spent = parts.reduce((s, p) => s + p.value, 0);
  const rest = income - spent;
  const right = [...parts, ...(rest > 0 ? [{ name: "Übrig", value: rest, color: "#19f7c7" }] : [])].filter((p) => p.value > 0);
  const total = Math.max(income, spent);
  if (total <= 0 || right.length === 0) return <p className="fin-empty">Noch keine Einnahmen oder Ausgaben für diesen Monat.</p>;
  const usable = H - GAP * (right.length - 1);
  const scale = usable / total;
  const leftH = income * scale;
  const top = (H - leftH) / 2;
  let ly = top;
  let ry = 0;
  return (
    <svg className="fin-sankey" viewBox={`0 -22 ${W} ${H + 22}`} role="img" aria-label="Geldfluss des Monats">
      <rect x={0} y={ly} width={NODE} height={Math.max(leftH, 1)} fill="var(--text)" rx="2" />
      <text x={NODE + 6} y={ly - 6} className="strong">Einnahmen {eur0(income)}</text>
      {right.map((p) => {
        const h = p.value * scale;
        // The part of the band that income can cover
        const covered = Math.min(h, Math.max(0, top + leftH - ly));
        const y0 = ly, y1 = ry;
        const x0 = NODE, x1 = W - 200 - NODE;
        const path = `M${x0},${y0} C${(x0 + x1) / 2},${y0} ${(x0 + x1) / 2},${y1} ${x1},${y1} L${x1},${y1 + h} C${(x0 + x1) / 2},${y1 + h} ${(x0 + x1) / 2},${y0 + covered} ${x0},${y0 + covered} Z`;
        ly += covered;
        ry += h + GAP;
        return (
          <g key={p.name}>
            <path d={path} fill={p.color} opacity="0.35" />
            <rect x={x1} y={y1} width={NODE} height={Math.max(h, 1)} fill={p.color} rx="2" />
            <text x={x1 + NODE + 8} y={y1 + h / 2 + 4}>{p.name} · {eur0(p.value)}</text>
          </g>
        );
      })}
      {rest < 0 && <text x={NODE + 6} y={H - 4} className="warn">Ausgaben über den Einnahmen: {eur0(-rest)}</text>}
    </svg>
  );
}

/** Recorded months, then the projection in dashes. */
export function WorthChart({ history, projection }: { history: { month: string; total: number }[]; projection: number[] }) {
  const W = 1000, H = 260, L = 96, B = 24;
  const now = new Date().getFullYear();
  const pts: { x: number; v: number; label?: string; future?: boolean }[] = [];
  for (const h of history) pts.push({ x: Number(h.month.slice(0, 4)) + (Number(h.month.slice(5)) - 1) / 12, v: h.total });
  const start = pts.length ? pts[pts.length - 1].x : now + new Date().getMonth() / 12;
  projection.forEach((v, i) => pts.push({ x: start + i, v, future: i > 0 }));
  const xs = pts.map((p) => p.x), vs = pts.map((p) => p.v);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), v0 = Math.min(...vs) * 0.9, v1 = Math.max(...vs) * 1.02 || 1;
  const X = (x: number) => L + ((x - x0) / (x1 - x0 || 1)) * (W - L - 10);
  const Y = (v: number) => 8 + (1 - (v - v0) / (v1 - v0 || 1)) * (H - B - 8);
  const line = (ps: typeof pts) => ps.map((p, i) => `${i ? "L" : "M"}${X(p.x).toFixed(1)},${Y(p.v).toFixed(1)}`).join("");
  const past = pts.filter((p) => !p.future);
  const future = pts.filter((p, i) => p.future || i === past.length - 1);
  const ticks = [v0, (v0 + v1) / 2, v1];
  return (
    <svg className="fin-worth" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Nettovermögen und Prognose">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={L} x2={W - 10} y1={Y(t)} y2={Y(t)} className="grid-line" />
          <text x={L - 8} y={Y(t) + 4} textAnchor="end">{eur0(t)}</text>
        </g>
      ))}
      {Array.from({ length: Math.floor(x1) - Math.ceil(x0) + 1 }, (_, i) => Math.ceil(x0) + i)
        .filter((_, i, all) => all.length < 12 || i % 2 === 0)
        .map((y) => (
          <text key={y} x={X(y)} y={H - 6} textAnchor="middle">{y}</text>
        ))}
      <path d={line(past)} className="past" />
      <path d={line(future)} className="future" />
      {past.map((p, i) => <circle key={i} cx={X(p.x)} cy={Y(p.v)} r="3" />)}
    </svg>
  );
}
