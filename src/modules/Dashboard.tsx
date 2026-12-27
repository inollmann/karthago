import { useEffect, useState, type ReactNode } from "react";
import { useHousehold, type Household } from "@/app/household";
import { useToday } from "@/app/useToday";
import { addDays, isoWeek, itemsByDay, mondayOf, parse, upcoming } from "@/calendar/model";
import { TrendCurve, Ring, Meter, MoodStrip } from "@/components/Charts";
import { StoreGate } from "@/components/StoreStatus";
import { ArrowUpRight, ArrowDownRight, Minus } from "@/components/icons";
import { leftIn, netWorth, spendingParts, worthHistory } from "@/finance/model";
import { avg, daysIn, formatRating, moveDay, recentAverage } from "@/mood/model";
import { openWishes, priceOf, type Wish } from "@/wishlist/model";

const ROWS = 5;
const eur = (n: number) => n.toLocaleString("de-DE", { style: "currency", currency: "EUR" });
const eur0 = (n: number) => n.toLocaleString("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const weekday = (k: string) => parse(k).toLocaleDateString("de-DE", { weekday: "short" });
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

type Props = { data: Household; today: string };

export function Dashboard() {
  const data = useHousehold();
  const today = useToday();

  return (
    <div className="canvas">
      <div className="console-head">
        <div>
          <h1>Konsole</h1>
          <p className="sub">
            Ein Ort für alle Haushalts-Loops — Finanzen, Termine, Wünsche und Stimmung.
          </p>
          <div className="statusline" role="status">
            <span className="dot" style={data.problem ? { background: "var(--danger)" } : undefined} /> {data.status}
          </div>
        </div>
        <Clock today={today} />
      </div>

      <StoreGate store={data}>
        {data.ready && (
          <div className="grid">
            <FinancePanel data={data} today={today} />
            <MoodPanel data={data} today={today} />
            <WishPanel data={data} />
            <WeekPanel data={data} today={today} />
            <PurchasePanel data={data} today={today} />
            <UpcomingPanel data={data} today={today} />
          </div>
        )}
      </StoreGate>
    </div>
  );
}

function Clock({ today }: { today: string }) {
  const time = () => new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
  const [now, setNow] = useState(time);
  useEffect(() => {
    const timer = setInterval(() => setNow(time()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="clock">
      <div className="t">{now}</div>
      <div className="d">{weekday(today)} · KW {isoWeek(today)}</div>
    </div>
  );
}

const Empty = ({ children }: { children: ReactNode }) => <p className="panel-empty">{children}</p>;

function FinancePanel({ data: { finance }, today }: Props) {
  const month = today.slice(0, 7);
  const before = moveDay(today, 0, -1, today).slice(0, 7);
  const history = worthHistory(finance, month).slice(-12);
  const worth = netWorth(finance);
  const last = history.find((h) => h.month === before)?.total;
  const delta = last ? ((worth - last) / Math.abs(last)) * 100 : null;
  const parts = spendingParts(finance, month);
  const Arrow = !delta ? Minus : delta > 0 ? ArrowUpRight : ArrowDownRight;

  return (
    <section className="panel panel--focus span-7 row-2 readout">
      <div className="panel-head">
        <span className="label">Nettovermögen</span>
        <span className="tag">Übrig diesen Monat {eur0(leftIn(finance, month))}</span>
      </div>
      <div>
        <span className="value">{worth.toLocaleString("de-DE", { maximumFractionDigits: 0 })}</span>
        <span className="unit"> €</span>
        {delta !== null && (
          <div className={`delta ${delta > 0 ? "up" : delta < 0 ? "down" : "flat"}`}>
            <Arrow size={14} />
            {delta.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: "exceptZero" })} % zum Vormonat
          </div>
        )}
      </div>
      {history.length > 1 ? <TrendCurve data={history.map((h) => h.total)} /> : <Empty>Der Verlauf erscheint ab dem zweiten Monat mit Werten.</Empty>}
      <div className="panel-head">
        <span className="label">Ausgaben diesen Monat</span>
      </div>
      {parts.length ? (
        <div className="ring-wrap">
          <Ring data={parts} />
          <div className="ring-legend">
            {parts.map((c) => (
              <div className="legend-row" key={c.name}>
                <span className="sw" style={{ background: c.color }} />
                <span>{c.name}</span>
                <span className="v">{eur0(c.value)}</span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <Empty>Noch keine Ausgaben in diesem Monat.</Empty>
      )}
    </section>
  );
}

function MoodPanel({ data: { mood }, today }: Props) {
  const [year, month] = today.split("-").map(Number);
  const values = Array.from({ length: daysIn(year, month - 1) }, (_, i) => mood.days[`${today.slice(0, 8)}${String(i + 1).padStart(2, "0")}`] ?? null);
  const average = recentAverage(mood.days, today);
  return (
    <section className="panel span-5">
      <div className="panel-head">
        <span className="label">Mood · letzte 7 Tage</span>
        <span className="tag">Ø Monat {formatRating(avg(values.filter((v) => v !== null)))}</span>
      </div>
      {average === null ? <Empty>Keine Bewertung in den letzten 7 Tagen.</Empty> : <Meter value={average} label={`Ø ${formatRating(average)}`} />}
      <MoodStrip values={values} />
    </section>
  );
}

/** The option the price belongs to: the chosen one or the only one */
function optionName(w: Wish) {
  const option = w.options.find((o) => o.id === w.chosen) ?? (w.options.length === 1 ? w.options[0] : undefined);
  return option?.name.trim();
}

function wishPrice(w: Wish) {
  const price = priceOf(w);
  if (price === null) return "—";
  const fixed = w.options.length === 1 || w.options.find((o) => o.id === w.chosen)?.price !== undefined;
  return `${fixed ? "" : "ab "}${eur0(price)}`;
}

function WishPanel({ data: { wishes } }: Pick<Props, "data">) {
  const open = openWishes(wishes);
  return (
    <section className="panel span-5">
      <div className="panel-head">
        <span className="label">Offene Wünsche</span>
        <span className="tag">{open.length}</span>
      </div>
      {open.length === 0 && <Empty>Keine offenen Wünsche.</Empty>}
      <div className="list-rows">
        {open.slice(0, ROWS).map((w) => {
          const option = optionName(w);
          return (
            <div className="row-item" key={w.id}>
              <span className="chip">{w.options.length ? plural(w.options.length, "Option", "Optionen") : "Idee"}</span>
              <span>
                <span className="title">{w.title}</span>
                {option && <span className="sub"> · {option}</span>}
              </span>
              <span className="amount">{wishPrice(w)}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function WeekPanel({ data: { calendar }, today }: Props) {
  const monday = mondayOf(today);
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const items = itemsByDay(calendar, monday, week[6]);
  // An event over several days counts once
  const all = [...items.values()].flat();
  const count = new Set(all.flatMap((i) => i.id ?? [])).size + all.filter((i) => !i.id).length;
  return (
    <section className="panel span-8">
      <div className="panel-head">
        <span className="label">Kalender · diese Woche</span>
        <span className="tag">{plural(count, "Termin", "Termine")}</span>
      </div>
      <div className="week">
        {week.map((k) => {
          const list = items.get(k) ?? [];
          return (
            <div className={`day ${k === today ? "today" : ""}`} key={k}>
              <div className="dn">{weekday(k)}</div>
              <div className="dt">{Number(k.slice(8))}</div>
              {list.slice(0, 3).map((e, i) => {
                const text = e.time ? `${e.time} ${e.title}` : e.title;
                return (
                  <div className="ev" key={i} title={text}>
                    {text}
                  </div>
                );
              })}
              {list.length > 3 && <div className="ev alt">+{list.length - 3} weitere</div>}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function PurchasePanel({ data: { finance }, today }: Props) {
  const purchases = finance.purchases
    .filter((p) => p.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, ROWS);
  return (
    <section className="panel span-4">
      <div className="panel-head">
        <span className="label">Letzte Käufe</span>
      </div>
      {purchases.length === 0 && <Empty>Noch keine Käufe eingetragen.</Empty>}
      <div className="list-rows">
        {purchases.map((p) => (
          <div className="row-item" key={p.id}>
            <span className="when">{`${p.date.slice(8)}.${p.date.slice(5, 7)}.`}</span>
            <span>
              <span className="title">{p.title.trim() || "Ohne Namen"}</span>
              <span className="sub"> · {p.category}</span>
            </span>
            <span className={`amount ${p.amount > 0 ? "neg" : ""}`}>{eur(-p.amount)}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

const KIND = { event: null, birthday: "Geburtstag", reminder: "Erinnerung" } as const;

function UpcomingPanel({ data: { calendar }, today }: Props) {
  // Of a repeated event only the next time, so that a daily one does not fill the list
  const seen = new Set<string>();
  const next = upcoming(calendar, today, 30)
    .filter((i) => !seen.has(i.kind + i.ref) && seen.add(i.kind + i.ref))
    .slice(0, ROWS);
  const date = (k: string) => parse(k).toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short" });
  return (
    <section className="panel span-12">
      <div className="panel-head">
        <span className="label">Nächste Termine & Erinnerungen</span>
        <span className="tag">30 Tage</span>
      </div>
      {next.length === 0 && <Empty>Nichts geplant.</Empty>}
      <div className="list-rows">
        {next.map((i) => {
          const tag = KIND[i.kind] ?? (i.date === today ? "Heute" : null);
          return (
            <div className="row-item" key={i.kind + i.ref}>
              <span className="when when--long">{date(i.date)}</span>
              <span>
                <span className="title">{i.title}</span>
                {i.time && <span className="sub"> · {i.time}</span>}
              </span>
              {tag ? <span className="chip accent">{tag}</span> : <span />}
            </div>
          );
        })}
      </div>
    </section>
  );
}
