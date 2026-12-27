import assert from "node:assert/strict";
import { test } from "node:test";
import { isoWeek, itemsByDay, mondayOf, nextBirthday, occurrences, upcoming, EMPTY, type CalEvent } from "./model.ts";

const ev = (p: Partial<CalEvent>): CalEvent => ({ id: "e", title: "T", date: "2026-01-31", repeat: "none", people: [], ...p });
const dates = (e: CalEvent, from: string, to: string) => occurrences(e, from, to).map((o) => o.date);

test("one-off events, also over several days", () => {
  assert.deepEqual(dates(ev({}), "2026-01-01", "2026-01-31"), ["2026-01-31"]);
  assert.deepEqual(dates(ev({}), "2026-02-01", "2026-02-28"), []);
  assert.deepEqual(dates(ev({ endDate: "2026-02-02" }), "2026-02-01", "2026-02-28"), ["2026-01-31"]);
});

test("daily and weekly", () => {
  assert.deepEqual(dates(ev({ date: "2026-01-01", repeat: "weekly" }), "2026-01-10", "2026-01-31"), ["2026-01-15", "2026-01-22", "2026-01-29"]);
  assert.equal(dates(ev({ date: "2026-01-01", repeat: "daily", until: "2026-01-05" }), "2026-01-01", "2026-12-31").length, 5);
  assert.deepEqual(dates(ev({ date: "2026-01-01", repeat: "daily" }), "2025-12-01", "2026-01-02"), ["2026-01-01", "2026-01-02"]);
});

test("monthly on the 31st skips short months", () => {
  assert.deepEqual(dates(ev({ repeat: "monthly" }), "2026-01-01", "2026-05-31"), ["2026-01-31", "2026-03-31", "2026-05-31"]);
  assert.deepEqual(dates(ev({ repeat: "monthly" }), "2027-07-01", "2027-08-31"), ["2027-07-31", "2027-08-31"]);
});

test("yearly, also on 29 February", () => {
  assert.deepEqual(dates(ev({ date: "2024-02-29", repeat: "yearly" }), "2025-01-01", "2028-12-31"), ["2028-02-29"]);
  assert.deepEqual(dates(ev({ date: "2020-05-03", repeat: "yearly" }), "2026-05-01", "2026-05-31"), ["2026-05-03"]);
});

test("birthdays: next date, age and 29 February", () => {
  assert.deepEqual(nextBirthday({ id: "b", name: "A", date: "1990-12-24", yearKnown: true, remind: 7 }, "2026-12-20"), { date: "2026-12-24", inDays: 4, age: 36 });
  assert.equal(nextBirthday({ id: "b", name: "A", date: "1990-01-05", yearKnown: false, remind: 7 }, "2026-12-20").date, "2027-01-05");
  assert.equal(nextBirthday({ id: "b", name: "A", date: "2000-02-29", yearKnown: true, remind: 7 }, "2027-01-01").date, "2027-02-28");
});

test("upcoming lists events, birthdays and reminders", () => {
  const data = { ...EMPTY, events: [ev({ date: "2026-12-21", start: "18:00", title: "Zahnarzt" })], birthdays: [{ id: "b", name: "Mama", date: "1960-12-24", yearKnown: true, remind: 5 }] };
  assert.deepEqual(upcoming(data, "2026-12-20", 14).map((i) => i.title), ["Erinnerung: Mama in 4 Tagen", "Zahnarzt", "Mama wird 66"]);
});

test("items per day: every day of a long event, only within the range, sorted by time", () => {
  const data = {
    ...EMPTY,
    events: [ev({ id: "late", title: "Spät", date: "2026-02-02", start: "18:30" }), ev({ id: "trip", title: "Reise", date: "2026-01-31", endDate: "2026-02-10", start: "08:00" })],
    birthdays: [{ id: "b", name: "Ada", date: "1990-02-03", yearKnown: true, remind: 3 }],
  };
  const items = itemsByDay(data, "2026-02-01", "2026-02-03");
  assert.deepEqual([...items.keys()].sort(), ["2026-02-01", "2026-02-02", "2026-02-03"]);
  assert.deepEqual(items.get("2026-02-02")!.map((i) => [i.title, i.time]), [["Reise", undefined], ["Spät", "18:30"]]);
  assert.deepEqual(items.get("2026-02-03")!.map((i) => i.title), ["Reise", "Ada (Geb.)"]);
});

test("weeks start on Monday and are numbered after ISO 8601", () => {
  assert.equal(mondayOf("2026-12-27"), "2026-12-21");
  assert.equal(mondayOf("2026-12-28"), "2026-12-28");
  assert.equal(isoWeek("2026-12-27"), 52);
  assert.equal(isoWeek("2027-01-03"), 53);
  assert.equal(isoWeek("2027-01-04"), 1);
  assert.equal(isoWeek("2024-12-30"), 1);
});
