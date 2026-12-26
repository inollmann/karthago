import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { SaveTag, StoreGate } from "@/components/StoreStatus";
import { useStore } from "@/data/store";

/** Stored in the collection "mood": one rating from 0 to 10 per day (YYYY-MM-DD). */
type MoodData = { days: Record<string, number> };

const MONTHS = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
const pad = (n: number) => String(n).padStart(2, "0");
const dayKey = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const todayKey = () => {
  const now = new Date();
  return dayKey(now.getFullYear(), now.getMonth(), now.getDate());
};
const daysIn = (y: number, m: number) => new Date(y, m + 1, 0).getDate();

/** 0 = dark red, 5 = dark yellow, 10 = dark green. */
export const moodColor = (v: number) => `hsl(${v * 13} 70% ${34 + 8 * Math.sin((v / 10) * Math.PI)}%)`;

const avg = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);
const fmt = (v: number | null) => (v === null ? "–" : v.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
const longDate = (key: string) =>
  new Date(`${key}T12:00:00`).toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

function monthAverages(days: Record<string, number>, year: number) {
  return MONTHS.map((_, m) => avg(Object.entries(days).filter(([k]) => k.startsWith(`${year}-${pad(m + 1)}-`)).map(([, v]) => v)));
}

/** Ratings from a JSON file: { "days": { "2025-01-31": 4 } } or the plain object */
export function parseMoodFile(text: string): Record<string, number> {
  const data = JSON.parse(text);
  const days = data?.days ?? data;
  if (typeof days !== "object" || days === null) throw new Error("no days");
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(days))
    if (/^\d{4}-\d{2}-\d{2}$/.test(k) && Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 10) out[k] = v as number;
  return out;
}

export function Mood() {
  const store = useStore<MoodData>("mood", { days: {} });
  const { value, update } = store;
  const locked = store.state === "laden" || store.state === "ladefehler";
  const days = value.days;
  const [selected, setSelected] = useState(todayKey);
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [imported, setImported] = useState<string | null>(null);

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const found = parseMoodFile(await file.text());
      const count = Object.keys(found).length;
      update((old) => ({ days: { ...old.days, ...found } }));
      setImported(count ? `${count} Tage importiert` : "Keine gültigen Einträge gefunden");
    } catch {
      setImported("Die Datei ist kein gültiges JSON");
    }
  };

  const rate = (v: number | null) =>
    update((old) => {
      const next = { ...old.days };
      if (v === null) delete next[selected];
      else next[selected] = v;
      return { days: next };
    });

  const years = useMemo(() => {
    const all = new Set(Object.keys(days).map((k) => Number(k.slice(0, 4))));
    all.add(new Date().getFullYear());
    return [...all].sort((a, b) => a - b);
  }, [days]);
  const ofYear = (y: number) => Object.entries(days).filter(([k]) => k.startsWith(`${y}-`)).map(([, v]) => v);
  const months = useMemo(() => monthAverages(days, year), [days, year]);
  const current = days[selected];
  const now = new Date();
  const thisMonth = monthAverages(days, now.getFullYear())[now.getMonth()];
  const compare = years.slice(-4);

  return (
    <div className="canvas mood">
      <div className="console-head">
        <div>
          <h1>Mood-Tracker</h1>
          <p className="sub">Eine Bewertung pro Tag, von 0 bis 10.</p>
        </div>
        <div className="mood-actions">
          {imported && <span className="sub" role="status">{imported}</span>}
          {!locked && (
            <label className="btn btn--quiet" title="JSON-Datei mit Bewertungen pro Tag; vorhandene Tage werden überschrieben">
              Importieren
              <input type="file" accept="application/json,.json" hidden onChange={(e) => (importFile(e.target.files?.[0]), (e.target.value = ""))} />
            </label>
          )}
          <SaveTag state={store.state} />
        </div>
      </div>

      <StoreGate store={store}>
        <div className="grid">
          <section className="panel span-7">
            <div className="panel-head">
              <span className="label">Bewertung</span>
              <input
                className="mood-date"
                type="date"
                value={selected}
                max={todayKey()}
                onChange={(e) => e.target.value && setSelected(e.target.value)}
                aria-label="Tag"
              />
            </div>
            <p className="mood-day">{longDate(selected)}</p>
            <div className="mood-scale" role="radiogroup" aria-label="Stimmung von 0 bis 10">
              {Array.from({ length: 11 }, (_, v) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={current === v}
                  className={current === v ? "on" : ""}
                  style={{ "--c": moodColor(v) } as React.CSSProperties}
                  onClick={() => rate(v)}
                >
                  {v}
                </button>
              ))}
            </div>
            <div className="mood-scale-ends" aria-hidden="true">
              <span>sehr schlecht</span>
              <span>sehr gut</span>
            </div>
            {current !== undefined && (
              <button className="btn btn--quiet" type="button" onClick={() => rate(null)}>
                Bewertung entfernen
              </button>
            )}
          </section>

          <section className="panel span-5">
            <div className="panel-head">
              <span className="label">Durchschnitt</span>
            </div>
            <dl className="mood-stats">
              <div>
                <dt>{MONTHS[now.getMonth()]} {now.getFullYear()}</dt>
                <dd>{fmt(thisMonth)}</dd>
              </div>
              {years.slice(-2).reverse().map((y) => (
                <div key={y}>
                  <dt>Jahr {y}</dt>
                  <dd>{fmt(avg(ofYear(y)))}</dd>
                </div>
              ))}
              <div>
                <dt>Einträge {year}</dt>
                <dd>{ofYear(year).length}</dd>
              </div>
            </dl>
          </section>

          <section className="panel span-12">
            <div className="panel-head">
              <span className="label">Jahresverlauf</span>
              <span className="mood-year">
                <button className="icon-btn" type="button" aria-label="Vorjahr" onClick={() => setYear(year - 1)}>
                  <ChevronLeft size={16} />
                </button>
                <strong>{year}</strong>
                <button className="icon-btn" type="button" aria-label="Folgejahr" onClick={() => setYear(year + 1)}>
                  <ChevronRight size={16} />
                </button>
              </span>
            </div>
            <div className="mood-year-grid" role="grid" aria-label={`Stimmung ${year}`}>
              {MONTHS.map((name, m) => (
                <div className="mood-row" role="row" key={name}>
                  <span className="mood-month" role="rowheader">{name}</span>
                  {Array.from({ length: 31 }, (_, i) => {
                    const d = i + 1;
                    if (d > daysIn(year, m)) return <span key={d} className="mood-cell none" aria-hidden="true" />;
                    const key = dayKey(year, m, d);
                    const v = days[key];
                    return (
                      <button
                        key={d}
                        type="button"
                        role="gridcell"
                        className={`mood-cell${key === selected ? " sel" : ""}`}
                        style={v === undefined ? undefined : { background: moodColor(v) }}
                        title={`${d}. ${name}: ${v ?? "keine Bewertung"}`}
                        aria-label={`${d}. ${name}: ${v ?? "keine Bewertung"}`}
                        onClick={() => setSelected(key)}
                        disabled={key > todayKey()}
                      />
                    );
                  })}
                  <span className="mood-avg" style={months[m] === null ? undefined : { color: moodColor(Math.round(months[m]!)) }}>
                    {fmt(months[m])}
                  </span>
                </div>
              ))}
            </div>
            <div className="mood-legend" aria-hidden="true">
              <span>0</span>
              {Array.from({ length: 11 }, (_, v) => (
                <i key={v} style={{ background: moodColor(v) }} />
              ))}
              <span>10</span>
            </div>
          </section>

          <section className="panel span-12">
            <div className="panel-head">
              <span className="label">Monatsdurchschnitte im Vergleich</span>
              <span className="mood-keys">
                {compare.map((y, i) => (
                  <span key={y} className={`k${compare.length - 1 - i}`}>
                    {y}
                  </span>
                ))}
              </span>
            </div>
            <Compare series={compare.map((y) => monthAverages(days, y))} />
          </section>
        </div>
      </StoreGate>
    </div>
  );
}

/** One line per year; the newest is the brightest. */
function Compare({ series }: { series: (number | null)[][] }) {
  const W = 720,
    H = 220,
    L = 28,
    B = 22;
  // Room on the right for half of the label "Dez"
  const x = (m: number) => L + (m * (W - L - 22)) / 11;
  const y = (v: number) => 8 + ((10 - v) * (H - B - 8)) / 10;
  return (
    <svg className="mood-compare" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Monatsdurchschnitte je Jahr">
      {[0, 5, 10].map((v) => (
        <g key={v}>
          <line x1={L} x2={W - 8} y1={y(v)} y2={y(v)} className="grid-line" />
          <text x={L - 8} y={y(v) + 4} textAnchor="end">{v}</text>
        </g>
      ))}
      {MONTHS.map((name, m) => (
        <text key={name} x={x(m)} y={H - 4} textAnchor="middle">{name}</text>
      ))}
      {series.map((values, i) => {
        const age = series.length - 1 - i;
        const segments: string[] = [];
        let path = "";
        values.forEach((v, m) => {
          if (v === null) {
            if (path) segments.push(path);
            path = "";
          } else path += `${path ? "L" : "M"}${x(m).toFixed(1)},${y(v).toFixed(1)}`;
        });
        if (path) segments.push(path);
        return (
          <g key={i} className={`k${age}`}>
            {segments.map((d) => <path key={d} d={d} />)}
            {values.map((v, m) => v !== null && <circle key={m} cx={x(m)} cy={y(v)} r={age ? 2.5 : 3.5} />)}
          </g>
        );
      })}
    </svg>
  );
}
