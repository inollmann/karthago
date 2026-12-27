/*
 * Data of the calendar (collection "calendar") and the expansion of
 * recurring events. Dates are local calendar days as "YYYY-MM-DD".
 * No imports, so `node --test` can run the tests directly.
 */

export type Repeat = "none" | "daily" | "weekly" | "monthly" | "yearly";

export type Category = { id: string; name: string; color: string };

export type CalEvent = {
  id: string;
  title: string;
  /** First day */
  date: string;
  /** Last day of an event over several days */
  endDate?: string;
  /** "HH:MM"; without one the event lasts all day */
  start?: string;
  end?: string;
  category?: string;
  repeat: Repeat;
  /** Last day a repetition may start */
  until?: string;
  people: string[];
  note?: string;
};

export type Birthday = {
  id: string;
  name: string;
  /** "YYYY-MM-DD"; the year is used for the age when known */
  date: string;
  yearKnown: boolean;
  /** Reminder this many days before */
  remind: number;
};

export type CalendarData = { categories: Category[]; events: CalEvent[]; birthdays: Birthday[] };

export const EMPTY: CalendarData = {
  categories: [
    { id: "allgemein", name: "Allgemein", color: "#8c8c8c" },
    { id: "arbeit", name: "Arbeit", color: "#4f8cff" },
    { id: "privat", name: "Privat", color: "#19f7c7" },
    { id: "gesundheit", name: "Gesundheit", color: "#ff6b6b" },
  ],
  events: [],
  birthdays: [],
};

const pad = (n: number) => String(n).padStart(2, "0");
export const key = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = (k: string) => new Date(Number(k.slice(0, 4)), Number(k.slice(5, 7)) - 1, Number(k.slice(8, 10)));
export const addDays = (k: string, n: number) => {
  const d = parse(k);
  d.setDate(d.getDate() + n);
  return key(d);
};
export const daysBetween = (a: string, b: string) => Math.round((parse(b).getTime() - parse(a).getTime()) / 86_400_000);
export const today = () => key(new Date());
export const newId = () => Math.random().toString(36).slice(2, 10);

/** The day in month m (0-11) of year y, or null if the month is too short (31st, 29 Feb). */
function dayIn(y: number, m: number, day: number) {
  const d = new Date(y, m, day);
  return d.getMonth() === ((m % 12) + 12) % 12 ? key(d) : null;
}

export type Occurrence = { event: CalEvent; date: string; endDate: string };

/** All occurrences of an event that touch the days from..to (inclusive). */
export function occurrences(event: CalEvent, from: string, to: string): Occurrence[] {
  const length = event.endDate && event.endDate > event.date ? daysBetween(event.date, event.endDate) : 0;
  const last = event.until && event.until < to ? event.until : to;
  const out: Occurrence[] = [];
  const push = (date: string) => {
    const endDate = addDays(date, length);
    if (endDate >= from && date <= to) out.push({ event, date, endDate });
  };
  if (event.repeat === "none") {
    push(event.date);
    return out;
  }
  const first = parse(event.date);
  const day = first.getDate();
  // Start late enough to skip what ends before "from"
  const begin = addDays(from, -length);
  if (event.repeat === "daily" || event.repeat === "weekly") {
    const step = event.repeat === "daily" ? 1 : 7;
    let k = event.date;
    if (begin > k) k = addDays(k, Math.ceil(daysBetween(k, begin) / step) * step);
    for (; k <= last; k = addDays(k, step)) push(k);
    return out;
  }
  const yearly = event.repeat === "yearly";
  const startYear = Math.max(first.getFullYear(), parse(begin).getFullYear() - 1);
  for (let i = 0; ; i++) {
    let k: string | null;
    if (yearly) k = dayIn(startYear + i, first.getMonth(), day);
    else {
      const months = Math.max(0, (parse(begin).getFullYear() - first.getFullYear()) * 12 + parse(begin).getMonth() - first.getMonth() - 1);
      const d = new Date(first.getFullYear(), first.getMonth() + months + i, 1);
      k = dayIn(d.getFullYear(), d.getMonth(), day);
      if (!k && key(d) > last) break;
    }
    if (k && k > last) break;
    if (k && k >= event.date) push(k);
    if (yearly && startYear + i > Number(last.slice(0, 4))) break;
  }
  return out;
}

/** The next birthday on or after a day: its date and the age reached then. */
export function nextBirthday(b: Birthday, from: string) {
  const born = parse(b.date);
  let year = parse(from).getFullYear();
  // 29 February is celebrated on 28 February in other years
  const on = (y: number) => dayIn(y, born.getMonth(), born.getDate()) ?? key(new Date(y, 1, 28));
  if (on(year) < from) year += 1;
  const date = on(year);
  return { date, inDays: daysBetween(from, date), age: b.yearKnown ? year - born.getFullYear() : null };
}

export type DayItem = { title: string; color: string; time?: string; /** id of the event, none for birthdays */ id?: string };

/** What happens on each of the days from..to (at most a year), sorted by time. Events over several days are on each of them. */
export function itemsByDay(data: CalendarData, from: string, to: string): Map<string, DayItem[]> {
  const map = new Map<string, DayItem[]>();
  const add = (k: string, item: DayItem) => k >= from && k <= to && map.set(k, [...(map.get(k) ?? []), item]);
  const color = (id?: string) => data.categories.find((c) => c.id === id)?.color ?? "#8c8c8c";
  for (const e of data.events)
    for (const o of occurrences(e, from, to))
      for (let k = o.date; k <= o.endDate; k = addDays(k, 1)) add(k, { title: e.title, color: color(e.category), time: k === o.date ? e.start : undefined, id: e.id });
  for (const b of data.birthdays) add(nextBirthday(b, from).date, { title: `${b.name} (Geb.)`, color: "#f5b942" });
  for (const list of map.values()) list.sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""));
  return map;
}

export const mondayOf = (k: string) => addDays(k, -((parse(k).getDay() + 6) % 7));

/** Calendar week after ISO 8601: week 1 is the one with the first Thursday of the year */
export function isoWeek(k: string) {
  const thursday = addDays(mondayOf(k), 3);
  return Math.floor(daysBetween(`${thursday.slice(0, 4)}-01-01`, thursday) / 7) + 1;
}

/** Everything in the next days: occurrences and birthdays, sorted. */
export function upcoming(data: CalendarData, from: string, days: number) {
  const to = addDays(from, days);
  const items: { date: string; time?: string; title: string; color: string; kind: "event" | "birthday" | "reminder"; ref: string }[] = [];
  const color = (id?: string) => data.categories.find((c) => c.id === id)?.color ?? "#8c8c8c";
  for (const e of data.events)
    for (const o of occurrences(e, from, to))
      items.push({ date: o.date < from ? from : o.date, time: e.start, title: e.title, color: color(e.category), kind: "event", ref: e.id });
  for (const b of data.birthdays) {
    const n = nextBirthday(b, from);
    if (n.inDays <= days)
      items.push({ date: n.date, title: n.age === null ? `Geburtstag ${b.name}` : `${b.name} wird ${n.age}`, color: "#f5b942", kind: "birthday", ref: b.id });
    if (n.inDays > 0 && n.inDays <= b.remind)
      items.push({ date: from, title: `Erinnerung: ${b.name} in ${n.inDays} ${n.inDays === 1 ? "Tag" : "Tagen"}`, color: "#f5b942", kind: "reminder", ref: b.id });
  }
  return items.sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? "")));
}
