import assert from "node:assert/strict";
import { test } from "node:test";
import { EMPTY as CALENDAR, type CalEvent } from "../calendar/model.ts";
import { EMPTY as FINANCE } from "../finance/model.ts";
import { EMPTY as WISHES } from "../wishlist/model.ts";
import { PER_KIND, search, type Searchable } from "./search.ts";

const TODAY = "2026-12-27";
const event = (id: string, title: string, date: string, more: Partial<CalEvent> = {}): CalEvent => ({ id, title, date, repeat: "none", people: [], ...more });
const data: Searchable = {
  calendar: {
    ...CALENDAR,
    events: [
      event("old", "Zahnarzt", "2026-01-10"),
      event("new", "Zahnarzt", "2027-01-10", { people: ["Zoë"] }),
      event("weekly", "Chor", "2026-12-01", { repeat: "weekly" }),
    ],
    birthdays: [{ id: "b", name: "Ada", date: "1990-01-05", yearKnown: true, remind: 7 }],
  },
  finance: {
    ...FINANCE,
    recurring: [{ id: "r", name: "Miete", amount: 900, interval: "monthly", category: "Wohnen" }],
    purchases: Array.from({ length: 6 }, (_, i) => ({ id: `p${i}`, date: `2026-12-0${i + 1}`, title: "Großer Einkauf", amount: 10, category: "Essen" })),
  },
  wishes: { ...WISHES, wishes: [{ id: "w", list: "ich", title: "Kopfhörer", priority: 1, status: "offen", created: TODAY, options: [{ id: "o", name: "Modell X5" }] }] },
};
const ids = (query: string) => search(data, query, TODAY).hits.map((h) => h.id);

test("finds entries of every module, regardless of case, accents and ß", () => {
  assert.deepEqual(ids("  "), []);
  assert.deepEqual(ids("KOPFHORER"), ["w"]);
  assert.deepEqual(ids("modell x5"), ["w"]);
  assert.deepEqual(ids("zoe"), ["new"]);
  assert.deepEqual(ids("miete"), ["r"]);
  assert.deepEqual(ids("geburtstag ada"), ["b"]);
  assert.deepEqual(ids("zahnarzt miete"), []);
});

test("coming events are first, repeated ones show their next day", () => {
  assert.deepEqual(ids("zahn"), ["new", "old"]);
  assert.equal(search(data, "chor", TODAY).hits[0].date, "2026-12-29");
});

test("shows the latest purchases and counts the others", () => {
  const { hits, more } = search(data, "grosser", TODAY);
  assert.deepEqual(hits.map((h) => h.id), ["p5", "p4", "p3", "p2"]);
  assert.equal(more, 6 - PER_KIND);
});
