import assert from "node:assert/strict";
import { test } from "node:test";
import { EMPTY, budgetUse, confirmValue, fixedPerMonth, forecast, incomePerMonth, leftIn, moneyFlow, monthly, parseAmount, projection, savingsPerMonth, spendingByCategory, withSnapshot, worthHistory, type FinanceData } from "./model.ts";

const data: FinanceData = {
  ...EMPTY,
  income: [{ id: "i", name: "Gehalt", amount: 3000, interval: "monthly" }],
  recurring: [
    { id: "a", name: "Miete", amount: 900, interval: "monthly", category: "Wohnen" },
    { id: "b", name: "Haftpflicht", amount: 60, interval: "yearly", category: "Versicherungen" },
    { id: "c", name: "Einkauf", amount: 75, interval: "weekly", category: "Essen" },
  ],
  purchases: [
    { id: "p", date: "2026-12-03", title: "Jacke", amount: 120, category: "Sonstiges" },
    { id: "q", date: "2026-11-03", title: "Alt", amount: 50, category: "Essen" },
  ],
  assets: [{ id: "k", name: "Depot", kind: "wertpapiere", value: 10000, rate: 5 }],
  possessions: [{ id: "x", name: "Auto", value: 8000 }],
  budgets: [{ id: "b", name: "Alltag", limit: 500, categories: ["Essen", "Sonstiges"] }],
};

test("intervals become monthly amounts", () => {
  assert.equal(monthly(120, "yearly"), 10);
  assert.equal(monthly(30, "quarterly"), 10);
  assert.equal(Math.round(monthly(75, "weekly") * 100) / 100, 325);
  assert.equal(incomePerMonth(data), 3000);
  assert.equal(Math.round(fixedPerMonth(data)), 1230);
});

test("spending of a month and budgets", () => {
  const s = spendingByCategory(data, "2026-12");
  assert.equal(s.get("Sonstiges"), 120);
  assert.equal(Math.round(s.get("Essen")!), 325, "the purchase of November does not count");
  const [use] = budgetUse(data, "2026-12");
  assert.equal(Math.round(use.used), 445);
  assert.equal(Math.round(use.share * 100), 89);
});

test("projection with compound interest", () => {
  const p = projection(data, 2);
  assert.equal(p[0], 18000);
  assert.equal(Math.round(p[2]), 8000 + 11025);
});

test("one snapshot per month", () => {
  let d = withSnapshot(data, "2026-11");
  d = withSnapshot({ ...d, possessions: [] }, "2026-12");
  d = withSnapshot({ ...d, assets: [] }, "2026-12");
  assert.deepEqual(d.history, [{ month: "2026-11", total: 18000 }, { month: "2026-12", total: 0 }]);
});

test("amounts in German and English notation", () => {
  assert.equal(parseAmount("1.299,99 €"), 1299.99);
  assert.equal(parseAmount("-12,5"), -12.5);
  assert.equal(parseAmount("3,5 %"), 3.5);
  assert.equal(parseAmount("x"), undefined);
});

const saving: FinanceData = { ...data, savings: [{ id: "s", name: "ETF", amount: 200, interval: "monthly", asset: "k" }] };

test("savings plans leave the budget but are no spending", () => {
  assert.equal(savingsPerMonth(saving), 200);
  assert.equal(spendingByCategory(saving, "2026-12").get("Sonstiges"), 120);
  assert.equal(Math.round(leftIn(saving, "2026-12")), Math.round(3000 - fixedPerMonth(saving) - 120 - 200));
  assert.equal(savingsPerMonth({ ...data, savings: undefined }), 0);
});

test("savings plans grow at the rate of their asset", () => {
  const [now, oneYear] = projection(saving, 1);
  assert.equal(now, 18000);
  // 10000 at 5 %, plus 12 × 200 with a little interest
  assert.ok(oneYear > 18000 + 500 + 2400 && oneYear < 18000 + 500 + 2460);
});

test("money flow from sources to single items", () => {
  const f = moneyFlow(saving, "2026-12");
  assert.deepEqual(f.sources, [{ name: "Gehalt", value: 3000 }]);
  assert.deepEqual(f.categories.find((c) => c.name === "Sonstiges")?.items, [{ name: "Jacke", value: 120 }]);
  assert.equal(f.savings.value, 200);
  assert.equal(Math.round(f.rest), Math.round(leftIn(saving, "2026-12")));
  assert.equal(f.deficit, 0);
  assert.ok(moneyFlow({ ...saving, income: [] }, "2026-12").deficit > 0);
});

test("confirmed values keep one entry per day", () => {
  let a = data.assets[0];
  a = confirmValue(a, 10500, "2026-10-05");
  a = confirmValue(a, 11000, "2026-12-01");
  a = confirmValue(a, 11200, "2026-12-01");
  assert.equal(a.value, 11200);
  assert.equal(a.updated, "2026-12-01");
  assert.deepEqual(a.history, [
    { date: "2026-10-05", value: 10500 },
    { date: "2026-12-01", value: 11200 },
  ]);
});

test("net worth history from confirmed values", () => {
  const d: FinanceData = {
    ...data,
    assets: [confirmValue(confirmValue(data.assets[0], 10000, "2026-10-05"), 12000, "2026-12-01")],
    possessions: [{ id: "x", name: "Auto", value: 8000 }],
  };
  assert.deepEqual(worthHistory(d, "2026-12"), [
    { month: "2026-10", total: 10000 },
    { month: "2026-11", total: 10000 },
    { month: "2026-12", total: 20000 },
  ]);
  // Without confirmed values the old snapshots stay
  assert.equal(worthHistory({ ...data, history: [{ month: "2026-01", total: 1 }] }, "2026-12").length, 1);
});

test("forecast continues the past growth without assuming interest", () => {
  const d: FinanceData = { ...data, possessions: [], history: [] };
  // Too little history: estimate from the rates
  assert.equal(forecast(d, "2026-12", 1).basis, "rates");
  const a = [["2026-10-01", 10000], ["2026-11-01", 10500], ["2026-12-01", 11000]].reduce((x, [date, v]) => confirmValue(x, v as number, date as string), d.assets[0]);
  const f = forecast({ ...d, assets: [a] }, "2026-12", 2);
  assert.equal(f.basis, "trend");
  assert.deepEqual(f.values, [11000, 17000, 23000]);
});
