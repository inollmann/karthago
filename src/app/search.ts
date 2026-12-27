/*
 * Search over the stored data of the modules. Imports only the models, with
 * their file names, so `node --test` can run the tests directly.
 */
import { addDays, nextBirthday, occurrences, type CalendarData } from "../calendar/model.ts";
import type { FinanceData } from "../finance/model.ts";
import type { WishData } from "../wishlist/model.ts";

export type HitKind = "event" | "birthday" | "purchase" | "recurring" | "wish";
export type Hit = {
  kind: HitKind;
  id: string;
  title: string;
  /** Day to show: of an event the next one, or the first if none follows */
  date?: string;
  amount?: number;
  /** Second line, e.g. the category */
  detail?: string;
};
export type Searchable = { calendar: CalendarData; finance: FinanceData; wishes: WishData };

export const PER_KIND = 4;

/** Case, accents and the spelling of ß do not matter */
const plain = (text: string) => text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/ß/g, "ss");

/** Hits that contain every typed word, best ones first within a kind; `more` counts those left out. */
export function search(data: Searchable, query: string, today: string): { hits: Hit[]; more: number } {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (!words.length) return { hits: [], more: 0 };
  const found = new Map<HitKind, { hit: Hit; rank: number }[]>();
  const add = (hit: Hit, ...texts: (string | undefined)[]) => {
    const title = plain(hit.title);
    const all = `${title} ${texts.map((t) => plain(t ?? "")).join(" ")}`;
    if (!words.every((w) => all.includes(w))) return;
    const rank = title.startsWith(words[0]) ? 0 : words.every((w) => title.includes(w)) ? 1 : 2;
    found.set(hit.kind, [...(found.get(hit.kind) ?? []), { hit: { ...hit, title: hit.title.trim() || "Ohne Namen" }, rank }]);
  };

  const { calendar, finance, wishes } = data;
  for (const e of calendar.events) {
    const category = calendar.categories.find((c) => c.id === e.category)?.name;
    const date = occurrences(e, today, addDays(today, 366))[0]?.date ?? e.date;
    add({ kind: "event", id: e.id, title: e.title, date, detail: category }, category, e.note, ...e.people);
  }
  for (const b of calendar.birthdays) add({ kind: "birthday", id: b.id, title: b.name, date: nextBirthday(b, today).date, detail: "Geburtstag" }, "Geburtstag");
  for (const p of finance.purchases) add({ kind: "purchase", id: p.id, title: p.title, date: p.date, amount: p.amount, detail: p.category }, p.category, p.note);
  for (const r of finance.recurring) add({ kind: "recurring", id: r.id, title: r.name, amount: r.amount, detail: r.category }, r.category);
  for (const w of wishes.wishes) {
    const list = wishes.lists.find((l) => l.id === w.list)?.name;
    add({ kind: "wish", id: w.id, title: w.title, detail: w.status === "gekauft" ? "Gekauft" : list }, list, w.note, ...w.options.flatMap((o) => [o.name, o.note]));
  }

  // Events that are still to come first, the nearest on top; then the latest past ones
  const byDate = (a: Hit, b: Hit) => {
    const x = a.date ?? "", y = b.date ?? "";
    if (x >= today !== y >= today) return x >= today ? -1 : 1;
    return x >= today ? x.localeCompare(y) : y.localeCompare(x);
  };
  let more = 0;
  const hits = (["event", "birthday", "purchase", "recurring", "wish"] as const).flatMap((kind) => {
    const list = (found.get(kind) ?? []).sort((a, b) => a.rank - b.rank || byDate(a.hit, b.hit));
    more += Math.max(0, list.length - PER_KIND);
    return list.slice(0, PER_KIND).map((f) => f.hit);
  });
  return { hits, more };
}
