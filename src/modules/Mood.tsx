import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import { StoreGate, StoreTag } from "@/components/StoreStatus";
import { useStore } from "@/data/store";
import { dayKey, daysIn, moveDay, pad, todayKey, typedRating, type Typed } from "@/mood/model";

/** Stored in the collection "mood": one rating from 0 to 10 per day (YYYY-MM-DD). */
type MoodData = { days: Record<string, number> };

const MONTHS = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
const RATINGS = Array.from({ length: 11 }, (_, v) => v);

/** 0 = dark red, 5 = dark yellow, 10 = dark green. */
export const moodColor = (v: number) => `hsl(${v * 13} 70% ${34 + 8 * Math.sin((v / 10) * Math.PI)}%)`;

const avg = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);
const fmt = (v: number | null) => (v === null ? "–" : v.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
const dateText = (key: string, options: Intl.DateTimeFormatOptions) => new Date(`${key}T12:00:00`).toLocaleDateString("de-DE", options);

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
  const days = value.days;
  const today = todayKey();
  const [selected, setSelected] = useState(today);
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

  const select = (key: string) => {
    setSelected(key);
    setYear(Number(key.slice(0, 4)));
  };

  // Keyboard, for a PC: works anywhere on the page, except while typing into a field
  const grid = useRef<HTMLDivElement>(null);
  const typed = useRef<Typed | null>(null);
  const follow = useRef(false);
  const onKey = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    const target = e.target as HTMLElement;
    if (target.closest("input, select, textarea, [contenteditable]")) return;
    const inGrid = Boolean(grid.current?.contains(target));
    // Up and down scroll the page, unless a day has the focus
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ...(inGrid && { ArrowUp: [0, -1], ArrowDown: [0, 1] }) }[e.key];
    if (/^\d$/.test(e.key)) {
      if (e.repeat) return;
      const now = { key: selected, digit: Number(e.key), at: Date.now() };
      rate(typedRating(now, typed.current));
      typed.current = now;
    } else if (e.key === "Delete" || e.key === "Backspace") {
      if (current !== undefined) rate(null);
    } else if (step) {
      follow.current = inGrid;
      select(moveDay(selected, step[0], step[1], today));
    } else return;
    e.preventDefault();
  };
  // With the arrow keys, the focus moves along with the day
  useEffect(() => {
    if (follow.current) grid.current?.querySelector<HTMLElement>(`[data-day="${selected}"]`)?.focus();
    follow.current = false;
  }, [selected]);
  const latestOnKey = useRef(onKey);
  useEffect(() => void (latestOnKey.current = onKey));
  useEffect(() => {
    const listen = (e: KeyboardEvent) => latestOnKey.current(e);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);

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
          <label className="btn btn--quiet" title="JSON-Datei mit Bewertungen pro Tag; vorhandene Tage werden überschrieben">
            Importieren
            <input type="file" accept="application/json,.json" hidden disabled={store.state === "laden" || store.state === "ungeladen"} onChange={(e) => (importFile(e.target.files?.[0]), (e.target.value = ""))} />
          </label>
          <StoreTag store={store} />
        </div>
      </div>

      <StoreGate store={store}>
        <div className="grid">
          <section className="panel span-12 mood-tracker">
            <div className="mood-main">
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
              <div className="mood-year-grid" role="group" aria-label={`Stimmung ${year}`} ref={grid}>
                {MONTHS.map((name, m) => (
                  <div className="mood-row" key={name}>
                    <span className="mood-month">{name}</span>
                    {Array.from({ length: 31 }, (_, i) => {
                      const d = i + 1;
                      if (d > daysIn(year, m)) return <span key={d} className="mood-cell none" aria-hidden="true" />;
                      const key = dayKey(year, m, d);
                      const v = days[key];
                      const text = `${d}. ${name}: ${v ?? "keine Bewertung"}`;
                      return (
                        <button
                          key={d}
                          type="button"
                          data-day={key}
                          className={`mood-cell${v === undefined ? "" : " rated"}${key === today ? " today" : ""}${key === selected ? " sel" : ""}`}
                          style={v === undefined ? undefined : { background: moodColor(v) }}
                          title={text}
                          aria-label={text}
                          aria-pressed={key === selected}
                          // One stop for the tab key; the arrow keys lead to the other days
                          tabIndex={key === selected || (d === 1 && m === 0 && !selected.startsWith(`${year}-`)) ? 0 : -1}
                          onClick={() => select(key)}
                          disabled={key > today}
                        >
                          {d}
                        </button>
                      );
                    })}
                    <span className="mood-avg" title={`Durchschnitt ${name}`} style={months[m] === null ? undefined : { color: moodColor(Math.round(months[m]!)) }}>
                      {fmt(months[m])}
                    </span>
                  </div>
                ))}
              </div>
              <p className="mood-hint">
                Tastatur: <kbd>0</kbd>–<kbd>9</kbd> bewerten, <kbd>1</kbd> <kbd>0</kbd> schnell nacheinander für 10, <kbd>←</kbd> <kbd>→</kbd> Tag wechseln, <kbd>Entf</kbd> löschen
              </p>
            </div>

            {/* Beside the year on wide screens, at the lower edge of the screen on phones */}
            <div className="mood-picker" role="group" aria-label="Bewertung">
              <div className="mood-day">
                <button className="icon-btn" type="button" aria-label="Vorheriger Tag" onClick={() => select(moveDay(selected, -1, 0, today))}>
                  <ChevronLeft size={16} />
                </button>
                <label title="Datum wählen">
                  <span aria-live="polite">
                    <small>{selected === today ? "Heute" : dateText(selected, { weekday: "long" })}</small>
                    <strong>{dateText(selected, { day: "numeric", month: "short", year: "numeric" })}</strong>
                  </span>
                  <input
                    type="date"
                    value={selected}
                    max={today}
                    onChange={(e) => e.target.value && e.target.value <= today && select(e.target.value)}
                    onClick={(e) => e.currentTarget.showPicker?.()}
                    aria-label="Datum wählen"
                  />
                </label>
                <button className="icon-btn" type="button" aria-label="Nächster Tag" disabled={selected >= today} onClick={() => select(moveDay(selected, 1, 0, today))}>
                  <ChevronRight size={16} />
                </button>
              </div>
              <div className="mood-scale">
                {RATINGS.map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={current === v}
                    aria-label={`${v}${v === 0 ? ", sehr schlecht" : v === 10 ? ", sehr gut" : ""}`}
                    className={current === v ? "on" : ""}
                    style={{ "--c": moodColor(v) } as React.CSSProperties}
                    onClick={() => rate(v)}
                  >
                    {v}
                    {v === 0 && <small>sehr schlecht</small>}
                    {v === 10 && <small>sehr gut</small>}
                  </button>
                ))}
                <button className="mood-clear" type="button" aria-label="Bewertung entfernen" title="Bewertung entfernen" disabled={current === undefined} onClick={() => rate(null)}>
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          </section>

          <section className="panel span-4">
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
          <section className="panel span-8">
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
