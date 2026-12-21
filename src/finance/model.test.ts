import assert from "node:assert/strict";
import { test } from "node:test";
import { EMPTY, budgetUse, fixedPerMonth, incomePerMonth, leftIn, moneyFlow, monthly, parseAmount, projection, savingsPerMonth, spendingByCategory, withSnapshot, type FinanceData } from "./model.ts";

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
