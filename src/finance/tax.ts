/*
 * What something costs after tax when a part of it is deductible. An estimate with a
 * fixed marginal rate, after German rules: employees save only from the point where all
 * their work expenses exceed the flat allowance, the self-employed from the first euro.
 */
import { monthly, type FinanceData } from "./model.ts";

export type TaxProfile = {
  employment: "employee" | "self";
  /** Marginal rate of the income tax in percent, 0 = not set */
  rate: number;
  /** Church tax in percent of the income tax */
  church: 0 | 8 | 9;
  /** Flat allowance per year that employees get without any receipts */
  allowance: number;
  /** Work expenses per year that are not in the planner, e.g. commuting and working from home */
  other: number;
};
export const NO_PROFILE: TaxProfile = { employment: "employee", rate: 0, church: 0, allowance: 1230, other: 0 };

const clamp = (n: number, max: number) => Math.min(max, Math.max(0, n));

/** Share of a deduction that comes back. The church tax is itself deductible, which lowers its weight. */
export function effectiveRate(p: TaxProfile): number {
  const rate = clamp(p.rate, 100) / 100;
  const church = p.church / 100;
  return (rate * (1 + church)) / (1 + rate * church);
}

export const deductible = (amount: number, percent = 0) => (amount * clamp(percent, 100)) / 100;

export type Deduction = { id: string; name: string; perYear: number; percent: number; amount: number };

/** Everything marked as deductible in a year (YYYY); fixed costs count for the whole year. */
export function deductionsIn(d: FinanceData, year: string): Deduction[] {
  const entry = (id: string, name: string, perYear: number, percent = 0): Deduction => ({ id, name: name.trim() || "Ohne Namen", perYear, percent: clamp(percent, 100), amount: deductible(perYear, percent) });
  return [
    ...d.recurring.map((r) => entry(r.id, r.name, monthly(r.amount, r.interval) * 12, r.deductible)),
    ...d.purchases.filter((p) => p.date.startsWith(`${year}-`)).map((p) => entry(p.id, p.title, p.amount, p.deductible)),
  ].filter((e) => e.percent > 0);
}

/** Part of the allowance that further expenses have to fill before they save anything */
export const unusedAllowance = (p: TaxProfile, expenses: number) => (p.employment === "self" ? 0 : Math.max(0, p.allowance - expenses));

/** Tax saved by an additional deduction on top of the expenses that exist anyway */
export const taxSaved = (p: TaxProfile, expenses: number, additional: number) => Math.max(0, additional - unusedAllowance(p, expenses)) * effectiveRate(p);
