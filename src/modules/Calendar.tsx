import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import { SaveTag, StoreGate } from "@/components/StoreStatus";
import { useStore } from "@/data/store";
import {
  EMPTY,
  addDays,
  key,
  newId,
  nextBirthday,
  occurrences,
  parse,
  today,
  upcoming,
  type Birthday,
  type CalEvent,
  type CalendarData,
  type Repeat,
} from "@/calendar/model";

const WEEKDAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const REPEAT: Record<Repeat, string> = { none: "Nie", daily: "Täglich", weekly: "Wöchentlich", monthly: "Monatlich", yearly: "Jährlich" };
const monthTitle = (d: Date) => d.toLocaleDateString("de-DE", { month: "long", year: "numeric" });
const shortDate = (k: string) => parse(k).toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short" });

type Draft = CalEvent & { allDay: boolean; peopleText: string };
const toDraft = (e: CalEvent): Draft => ({ ...e, allDay: !e.start, peopleText: e.people.join(", ") });

export function Calendar() {
  const store = useStore<CalendarData>("calendar", EMPTY);
  const { value: data, update } = store;
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [draft, setDraft] = useState<Draft | null>(null);
  const now = today();
  const color = (id?: string) => data.categories.find((c) => c.id === id)?.color ?? "#8c8c8c";

  // Six weeks from the Monday before the first of the month
  const first = key(month);
  const gridStart = addDays(first, -((month.getDay() + 6) % 7));
  const gridDays = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const gridEnd = gridDays[41];

  const byDay = useMemo(() => {
    const map = new Map<string, { title: string; color: string; time?: string; id?: string }[]>();
    const add = (k: string, item: { title: string; color: string; time?: string; id?: string }) => map.set(k, [...(map.get(k) ?? []), item]);
    for (const e of data.events)
      for (const o of occurrences(e, gridStart, gridEnd))
        for (let k = o.date; k <= o.endDate; k = addDays(k, 1)) add(k, { title: e.title, color: color(e.category), time: k === o.date ? e.start : undefined, id: e.id });
    for (const b of data.birthdays) {
      const n = nextBirthday(b, gridStart);
      if (n.date <= gridEnd) add(n.date, { title: `${b.name} (Geb.)`, color: "#f5b942" });
    }
    for (const list of map.values()) list.sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""));
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, gridStart, gridEnd]);

  const soon = useMemo(() => upcoming(data, now, 30), [data, now]);

  const startNew = (date: string) =>
    setDraft(toDraft({ id: "", title: "", date, repeat: "none", people: [], category: data.categories[0]?.id }));
  const edit = (id?: string) => {
    const e = data.events.find((x) => x.id === id);
    if (e) setDraft(toDraft(e));
  };
  const saveDraft = () => {
    if (!draft || !draft.title.trim()) return;
    const { allDay, peopleText, ...rest } = draft;
    const event: CalEvent = {
      ...rest,
      id: draft.id || newId(),
      title: draft.title.trim(),
      endDate: draft.endDate && draft.endDate > draft.date ? draft.endDate : undefined,
      start: allDay ? undefined : draft.start || "09:00",
      end: allDay ? undefined : draft.end || undefined,
      until: draft.repeat !== "none" && draft.until ? draft.until : undefined,
      people: peopleText.split(",").map((p) => p.trim()).filter(Boolean),
      note: draft.note?.trim() || undefined,
    };
    update((d) => ({ ...d, events: [...d.events.filter((e) => e.id !== event.id), event] }));
    setDraft(null);
  };
  const remove = () => {
    if (!draft) return;
    update((d) => ({ ...d, events: d.events.filter((e) => e.id !== draft.id) }));
    setDraft(null);
  };
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));

  return (
    <div className="canvas calendar">
      <div className="console-head">
        <div>
          <h1>Kalender</h1>
          <p className="sub">Termine, Wiederholungen und Geburtstage.</p>
        </div>
        <SaveTag state={store.state} />
      </div>

      <StoreGate store={store}>
        <div className="grid">
          <section className="panel span-8">
            <div className="panel-head">
              <span className="cal-nav">
                <button className="icon-btn" type="button" aria-label="Vormonat" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>
                  <ChevronLeft size={16} />
                </button>
                <strong>{monthTitle(month)}</strong>
                <button className="icon-btn" type="button" aria-label="Folgemonat" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>
                  <ChevronRight size={16} />
                </button>
              </span>
              <span className="cal-actions">
                <button className="btn btn--quiet" type="button" onClick={() => setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}>
                  Heute
                </button>
                <button className="btn btn--primary" type="button" onClick={() => startNew(now)}>
                  <Plus size={16} /> Termin
                </button>
              </span>
            </div>
            <div className="cal-grid">
              {WEEKDAYS.map((d) => (
                <span key={d} className="cal-wd">{d}</span>
              ))}
              {gridDays.map((k) => (
                <div
                  key={k}
                  className={`cal-day${k.slice(0, 7) !== first.slice(0, 7) ? " out" : ""}${k === now ? " now" : ""}`}
                  onDoubleClick={() => store.state !== "laden" && startNew(k)}
                >
                  <button type="button" className="cal-num" aria-label={`Neuer Termin am ${shortDate(k)}`} onClick={() => startNew(k)}>
                    {Number(k.slice(8))}
                  </button>
                  {(byDay.get(k) ?? []).slice(0, 3).map((item, i) => (
                    <button key={i} type="button" className="cal-item" style={{ "--c": item.color } as React.CSSProperties} onClick={() => edit(item.id)} disabled={!item.id}>
                      {item.time && <b>{item.time}</b>} {item.title}
                    </button>
                  ))}
                  {(byDay.get(k)?.length ?? 0) > 3 && <span className="cal-more">+{byDay.get(k)!.length - 3} weitere</span>}
                </div>
              ))}
            </div>
          </section>

          <section className="panel span-4">
            {draft ? (
              <form
                className="cal-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  saveDraft();
                }}
              >
                <div className="panel-head">
                  <span className="label">{draft.id ? "Termin bearbeiten" : "Neuer Termin"}</span>
                </div>
                <label>
                  Titel
                  <input value={draft.title} onChange={(e) => set("title", e.target.value)} required autoFocus />
                </label>
                <div className="cal-two">
                  <label>
                    Datum
                    <input type="date" value={draft.date} onChange={(e) => e.target.value && set("date", e.target.value)} required />
                  </label>
                  <label>
                    Bis (mehrtägig)
                    <input type="date" value={draft.endDate ?? ""} min={draft.date} onChange={(e) => set("endDate", e.target.value || undefined)} />
                  </label>
                </div>
                <label className="cal-check">
                  <input type="checkbox" checked={draft.allDay} onChange={(e) => set("allDay", e.target.checked)} /> Ganztägig
                </label>
                {!draft.allDay && (
                  <div className="cal-two">
                    <label>
                      Beginn
                      <input type="time" value={draft.start ?? "09:00"} onChange={(e) => set("start", e.target.value)} />
                    </label>
                    <label>
                      Ende
                      <input type="time" value={draft.end ?? ""} onChange={(e) => set("end", e.target.value)} />
                    </label>
                  </div>
                )}
                <div className="cal-two">
                  <label>
                    Kategorie
                    <select value={draft.category ?? ""} onChange={(e) => set("category", e.target.value)}>
                      {data.categories.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Wiederholen
                    <select value={draft.repeat} onChange={(e) => set("repeat", e.target.value as Repeat)}>
                      {Object.entries(REPEAT).map(([v, l]) => (
                        <option key={v} value={v}>{l}</option>
                      ))}
                    </select>
                  </label>
                </div>
                {draft.repeat !== "none" && (
                  <label>
                    Wiederholen bis (optional)
                    <input type="date" value={draft.until ?? ""} min={draft.date} onChange={(e) => set("until", e.target.value || undefined)} />
                  </label>
                )}
                <label>
                  Personen (mit Komma getrennt)
                  <input value={draft.peopleText} onChange={(e) => set("peopleText", e.target.value)} />
                </label>
                <label>
                  Notiz
                  <textarea rows={2} value={draft.note ?? ""} onChange={(e) => set("note", e.target.value)} />
                </label>
                <div className="cal-buttons">
                  <button className="btn btn--primary" type="submit">Speichern</button>
                  <button className="btn btn--quiet" type="button" onClick={() => setDraft(null)}>Abbrechen</button>
                  {draft.id && (
                    <button className="btn btn--quiet cal-delete" type="button" onClick={remove}>
                      <Trash2 size={15} /> Löschen
                    </button>
                  )}
                </div>
              </form>
            ) : (
              <>
                <div className="panel-head">
                  <span className="label">Nächste 30 Tage</span>
                </div>
                {soon.length === 0 && <p className="cal-empty">Nichts geplant. Ein Klick auf einen Tag legt einen Termin an.</p>}
                <ul className="cal-list">
                  {soon.map((i, n) => (
                    <li key={n} style={{ "--c": i.color } as React.CSSProperties}>
                      <button type="button" onClick={() => i.kind === "event" && edit(i.ref)} disabled={i.kind !== "event"}>
                        <span className="when">{i.date === now ? "Heute" : shortDate(i.date)}{i.time ? ` · ${i.time}` : ""}</span>
                        <span className={`what ${i.kind}`}>{i.title}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>

          <Categories data={data} update={update} />
          <Birthdays data={data} update={update} />
        </div>
      </StoreGate>
    </div>
  );
}

type Update = (change: (old: CalendarData) => CalendarData) => void;

function Categories({ data, update }: { data: CalendarData; update: Update }) {
  const change = (id: string, field: "name" | "color", v: string) =>
    update((d) => ({ ...d, categories: d.categories.map((c) => (c.id === id ? { ...c, [field]: v } : c)) }));
  return (
    <section className="panel span-6">
      <div className="panel-head">
        <span className="label">Kategorien</span>
        <button className="btn btn--quiet" type="button" onClick={() => update((d) => ({ ...d, categories: [...d.categories, { id: newId(), name: "Neue Kategorie", color: "#b48cff" }] }))}>
          <Plus size={15} /> Kategorie
        </button>
      </div>
      <ul className="cal-rows">
        {data.categories.map((c) => (
          <li key={c.id}>
            <input type="color" value={c.color} onChange={(e) => change(c.id, "color", e.target.value)} aria-label={`Farbe von ${c.name}`} />
            <input value={c.name} onChange={(e) => change(c.id, "name", e.target.value)} aria-label="Name" />
            <span className="cal-count">{data.events.filter((e) => e.category === c.id).length} Termine</span>
            <button
              className="icon-btn"
              type="button"
              aria-label={`${c.name} löschen`}
              disabled={data.categories.length < 2}
              onClick={() =>
                update((d) => {
                  const rest = d.categories.filter((x) => x.id !== c.id);
                  return { ...d, categories: rest, events: d.events.map((e) => (e.category === c.id ? { ...e, category: rest[0].id } : e)) };
                })
              }
            >
              <Trash2 size={15} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Birthdays({ data, update }: { data: CalendarData; update: Update }) {
  const now = today();
  const change = (id: string, patch: Partial<Birthday>) => update((d) => ({ ...d, birthdays: d.birthdays.map((b) => (b.id === id ? { ...b, ...patch } : b)) }));
  const sorted = [...data.birthdays].sort((a, b) => nextBirthday(a, now).inDays - nextBirthday(b, now).inDays);
  return (
    <section className="panel span-6">
      <div className="panel-head">
        <span className="label">Geburtstage</span>
        <button className="btn btn--quiet" type="button" onClick={() => update((d) => ({ ...d, birthdays: [...d.birthdays, { id: newId(), name: "", date: now, yearKnown: true, remind: 7 }] }))}>
          <Plus size={15} /> Geburtstag
        </button>
      </div>
      {sorted.length === 0 && <p className="cal-empty">Noch keine Geburtstage.</p>}
      <ul className="cal-rows">
        {sorted.map((b) => {
          const n = nextBirthday(b, now);
          return (
            <li key={b.id} className="cal-bday">
              <input value={b.name} placeholder="Name" onChange={(e) => change(b.id, { name: e.target.value })} aria-label="Name" />
              <input type="date" value={b.date} onChange={(e) => e.target.value && change(b.id, { date: e.target.value })} aria-label="Geburtsdatum" />
              <label className="cal-check" title="Jahr bekannt, Alter anzeigen">
                <input type="checkbox" checked={b.yearKnown} onChange={(e) => change(b.id, { yearKnown: e.target.checked })} /> Jahr
              </label>
              <label className="cal-remind">
                <input type="number" min={0} max={60} value={b.remind} onChange={(e) => change(b.id, { remind: Math.max(0, Math.min(60, Number(e.target.value) || 0)) })} aria-label="Tage vorher erinnern" />
                Tage vorher
              </label>
              <span className="cal-count">{n.inDays === 0 ? "heute" : `in ${n.inDays} T.`}{n.age !== null ? ` · ${n.age}` : ""}</span>
              <button className="icon-btn" type="button" aria-label={`Geburtstag ${b.name} löschen`} onClick={() => update((d) => ({ ...d, birthdays: d.birthdays.filter((x) => x.id !== b.id) }))}>
                <Trash2 size={15} />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
