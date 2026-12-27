import assert from "node:assert/strict";
import { test } from "node:test";
import { EMPTY, type FinanceData } from "./model.ts";
import { NO_PROFILE, deductionsIn, effectiveRate, taxSaved, unusedAllowance, workExpenses, type TaxProfile } from "./tax.ts";

const employee: TaxProfile = { ...NO_PROFILE, rate: 30, allowance: 1000 };
const self: TaxProfile = { ...employee, employment: "self" };
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

test("the self-employed save from the first euro", () => near(taxSaved(self, 0, 100), 30));

test("employees save only above the allowance", () => {
  near(taxSaved(employee, 0, 100), 0);
  near(taxSaved(employee, 950, 100), 15);
  near(taxSaved(employee, 1000, 100), 30);
  assert.equal(unusedAllowance(employee, 400), 600);
});

test("working from home counts for 210 days, the way to work by full kilometres", () => {
  near(workExpenses({ ...employee, homeDays: 100, officeDays: 120, distance: 15.9, other: 50 }), 600 + 684 + 50);
  near(workExpenses({ ...employee, homeDays: 230 }), 1260);
  near(workExpenses({ ...self, homeDays: 100, other: 50 }), 0);
});

test("the church tax raises the rate, but is deductible itself", () => {
  near(effectiveRate({ ...self, church: 9 }), 0.327 / 1.027);
  near(effectiveRate({ ...self, rate: 0, church: 9 }), 0);
});

test("deductions of a year: fixed costs for 12 months, purchases of that year only", () => {
  const purchase = (id: string, date: string, deductible?: number) => ({ id, date, title: id, amount: 50, category: "", deductible });
  const d: FinanceData = {
    ...EMPTY,
    recurring: [
      { id: "r", name: "Abo", amount: 20, interval: "monthly", category: "", deductible: 80 },
      { id: "x", name: "Miete", amount: 900, interval: "monthly", category: "" },
    ],
    purchases: [purchase("a", "2026-05-01", 150), purchase("b", "2025-05-01", 100), purchase("c", "2026-05-01")],
  };
  assert.deepEqual(deductionsIn(d, "2026").map((e) => [e.name, e.amount]), [["Abo", 192], ["a", 50]]);
});
