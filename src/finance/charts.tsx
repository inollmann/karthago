/* Charts of the finance planner: Sankey of the month and the net worth over time. */
import type { FlowItem, MoneyFlow } from "@/finance/model";

const eur0 = (n: number) => n.toLocaleString("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

type FlowNode = { id: string; name: string; value: number; color: string; col: number };
type FlowLink = { from: string; to: string; value: number; color: string };

const REST = "#19f7c7";
const SAVINGS = "#5ad1e8";
const DEFICIT = "#ff6b6b";
const OTHER = "#6e6e6e";

/** Items under a share of the total are shown together, so that labels do not overlap */
function grouped(items: FlowItem[], min: number, count = 2): FlowItem[] {
  const small = items.filter((i) => i.value < min);
  if (small.length < count) return items;
  return [...items.filter((i) => i.value >= min), { name: `Weitere (${small.length})`, value: small.reduce((s, i) => s + i.value, 0) }];
}

/**
 * Where the money of the month goes. Simple: income into categories, savings and what is
 * left. Detailed: income sources, income, categories, then the single items.
 */
export function Sankey({ flow, color, detail }: { flow: MoneyFlow; color: (category: string) => string; detail: boolean }) {
  const income = flow.sources.reduce((s, i) => s + i.value, 0);
  const total = income + flow.deficit;
  const nodes: FlowNode[] = [];
  const links: FlowLink[] = [];
  const hubCol = detail ? 1 : 0;
  const outCol = hubCol + 1;
  if (total <= 0) return <p className="fin-empty">Noch keine Einnahmen oder Ausgaben für diesen Monat.</p>;

  nodes.push({ id: "hub", name: "Einnahmen", value: total, color: "var(--text)", col: hubCol });
  if (detail) {
    flow.sources.forEach((src, i) => {
      nodes.push({ id: `src${i}`, name: src.name, value: src.value, color: "var(--text-dim)", col: 0 });
      links.push({ from: `src${i}`, to: "hub", value: src.value, color: "var(--text-dim)" });
    });
  }
  if (flow.deficit > 0) {
    nodes.push({ id: "deficit", name: "Fehlbetrag", value: flow.deficit, color: DEFICIT, col: hubCol - (detail ? 1 : 0) });
    if (detail) links.push({ from: "deficit", to: "hub", value: flow.deficit, color: DEFICIT });
  }
  const categories = detail
    ? flow.categories
    : grouped(flow.categories, total * 0.05).map((c) => ({ items: [] as FlowItem[], ...c }));
  const shown = [
    ...categories.map((c) => ({ ...c, color: flow.categories.some((x) => x.name === c.name) ? color(c.name) : OTHER })),
    ...(flow.savings.value > 0 ? [{ ...flow.savings, color: SAVINGS }] : []),
    ...(flow.rest > 0 ? [{ name: "Übrig", value: flow.rest, items: [] as FlowItem[], color: REST }] : []),
  ];
  shown.forEach((t, i) => {
    nodes.push({ id: `out${i}`, name: t.name, value: t.value, color: t.color, col: outCol });
    links.push({ from: "hub", to: `out${i}`, value: t.value, color: t.color });
    if (!detail) return;
    grouped(t.items, total * 0.02, 3).forEach((item, j) => {
      nodes.push({ id: `item${i}-${j}`, name: item.name, value: item.value, color: t.color, col: outCol + 1 });
      links.push({ from: `out${i}`, to: `item${i}-${j}`, value: item.value, color: t.color });
    });
  });
  // Without detail the deficit sits on the left of the income, as a red part of it
  if (!detail && flow.deficit > 0) nodes.splice(nodes.findIndex((n) => n.id === "deficit"), 1);

  const cols = Math.max(...nodes.map((n) => n.col)) + 1;
  const columns = Array.from({ length: cols }, (_, c) => nodes.filter((n) => n.col === c));
  const NODE = 12, GAP = 8;
  const W = detail ? 1100 : 760;
  const BASE = 260;
  const L = detail ? 170 : 8, R = 210;
  const scale = Math.min(...columns.map((c) => (BASE - GAP * (c.length - 1)) / c.reduce((s, n) => s + n.value, 0)));
  // Each node takes at least the height of its label
  const SLOT = 15;
  const slot = (n: FlowNode) => Math.max(n.value * scale, SLOT);
  const heights = columns.map((list) => list.reduce((s, n) => s + slot(n), 0) + GAP * (list.length - 1));
  const H = Math.max(BASE, ...heights);
  const at = new Map<string, { x: number; y: number; h: number; out: number; in: number }>();
  columns.forEach((list, c) => {
    let y = (H - heights[c]) / 2;
    const x = cols === 1 ? L : L + (c * (W - L - R - NODE)) / (cols - 1);
    for (const n of list) {
      const h = n.value * scale;
      const top = y + (slot(n) - h) / 2;
      at.set(n.id, { x, y: top, h, out: top, in: top });
      y += slot(n) + GAP;
    }
  });
  const bands = links.map((l) => {
    const a = at.get(l.from)!, b = at.get(l.to)!;
    const h = l.value * scale;
    const y0 = a.out, y1 = b.in;
    a.out += h;
    b.in += h;
    const x0 = a.x + NODE, x1 = b.x, mid = (x0 + x1) / 2;
    return { key: `${l.from}-${l.to}`, color: l.color, d: `M${x0},${y0} C${mid},${y0} ${mid},${y1} ${x1},${y1} L${x1},${y1 + h} C${mid},${y1 + h} ${mid},${y0 + h} ${x0},${y0 + h} Z` };
  });
  const hub = at.get("hub")!;
  return (
    <svg className="fin-sankey" viewBox={`0 -24 ${W} ${H + 30}`} role="img" aria-label="Geldfluss des Monats">
      {bands.map((b) => <path key={b.key} d={b.d} fill={b.color} opacity="0.3" />)}
      {nodes.map((n) => {
        const p = at.get(n.id)!;
        const last = n.col === cols - 1, first = n.col === 0 && detail;
        if (n.id === "hub")
          return (
            <g key={n.id}>
              <rect x={p.x} y={p.y} width={NODE} height={Math.max(p.h, 1)} fill={n.color} rx="2" />
              <text x={p.x} y={p.y - 8} className="strong">Einnahmen {eur0(income)}</text>
            </g>
          );
        return (
          <g key={n.id}>
            <rect x={p.x} y={p.y} width={NODE} height={Math.max(p.h, 1)} fill={n.color} rx="2" />
            <text x={first ? p.x - 6 : p.x + NODE + 6} y={p.y + p.h / 2 + 4} textAnchor={first ? "end" : "start"} className={last || first ? "" : "over"}>
              {n.name} · {eur0(n.value)}
            </text>
          </g>
        );
      })}
      {flow.deficit > 0 && <text x={hub.x} y={H + 4} className="warn">Ausgaben über den Einnahmen: {eur0(flow.deficit)}</text>}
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
