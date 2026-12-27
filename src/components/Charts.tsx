/* Leitwarten-Diagramme: Liniengrafik, Ring, Meter, Mood-Strip. */

function fmtMoney(v: number) {
  return new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 }).format(v);
}

export function TrendCurve({ data }: { data: number[] }) {
  const W = 300;
  const H = 120;
  const pad = 10;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const stepX = (W - pad * 2) / (data.length - 1);
  const pts = data.map((v, i) => {
    const x = pad + i * stepX;
    const y = pad + (1 - (v - min) / span) * (H - pad * 2);
    return [x, y] as const;
  });
  const line = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");
  const area = `${line} L${pts[pts.length - 1][0].toFixed(1)} ${H - pad} L${pts[0][0].toFixed(1)} ${H - pad} Z`;
  const last = pts[pts.length - 1];

  return (
    <svg className="trend" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Vermögensverlauf">
      <defs>
        <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.28" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path className="area" d={area} />
      <path className="line" d={line} />
      <circle className="dot" cx={last[0]} cy={last[1]} r="3" />
    </svg>
  );
}

export function Ring({ data }: { data: { name: string; value: number; color: string }[] }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  const r = 54;
  const C = 2 * Math.PI * r;
  let offset = 0;
  return (
    <svg className="ring" viewBox="0 0 132 132" role="img" aria-label="Ausgaben nach Kategorie">
      <circle cx="66" cy="66" r={r} fill="none" stroke="var(--surface-3)" strokeWidth="12" />
      {data.map((d) => {
        const len = (d.value / total) * C;
        const seg = (
          <circle
            key={d.name}
            cx="66"
            cy="66"
            r={r}
            fill="none"
            stroke={d.color}
            strokeWidth="12"
            strokeDasharray={`${len} ${C - len}`}
            strokeDashoffset={-offset}
            transform="rotate(-90 66 66)"
          />
        );
        offset += len;
        return seg;
      })}
      <text x="66" y="62" textAnchor="middle" fill="var(--text-faint)" fontSize="9" letterSpacing="1.5">
        GESAMT
      </text>
      <text x="66" y="78" textAnchor="middle" fill="var(--text)" fontSize="16" fontWeight="600">
        {fmtMoney(total)} €
      </text>
    </svg>
  );
}

export function Meter({ value, label, max = 10 }: { value: number; label: string; max?: number }) {
  return (
    <div className="meter" role="img" aria-label={`Stimmung: ${label} von ${max}`}>
      <div className="meter-bar" aria-hidden="true">
        {Array.from({ length: max }, (_, i) => (
          <span
            key={i}
            className={`meter-seg ${i < Math.round(value) ? "on" : ""}`}
            style={i < Math.round(value) ? { background: `var(--m${i + 1})` } : undefined}
          />
        ))}
      </div>
      <div className="meter-foot">
        <span>0</span>
        <span>{label}</span>
        <span>{max}</span>
      </div>
    </div>
  );
}

export function MoodStrip({ values }: { values: (number | null)[] }) {
  return (
    <div className="mood-strip" aria-label="Stimmungsverlauf Monat">
      {values.map((v, i) => (
        <span
          key={i}
          className={`cell ${v === null ? "" : "fill"}`}
          style={v !== null ? { background: `var(--m${v})` } : undefined}
          title={v === null ? `Tag ${i + 1}: nicht erfasst` : `Tag ${i + 1}: ${v}/10`}
        />
      ))}
    </div>
  );
}
