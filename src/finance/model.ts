/*
 * Data of the finance planner (collection "finance") and its calculations.
 * Amounts are euros. No imports, so `node --test` can run the tests.
 */

export type Interval = "weekly" | "monthly" | "quarterly" | "yearly";
export const INTERVALS: Record<Interval, string> = { weekly: "Wöchentlich", monthly: "Monatlich", quarterly: "Vierteljährlich", yearly: "Jährlich" };
const PER_MONTH: Record<Interval, number> = { weekly: 52 / 12, monthly: 1, quarterly: 1 / 3, yearly: 1 / 12 };

export type Recurring = { id: string; name: string; amount: number; interval: Interval; category: string };
export type Income = { id: string; name: string; amount: number; interval: Interval };
export type AssetKind = "konto" | "wertpapiere" | "immobilie" | "sonstiges";
export const ASSET_KINDS: Record<AssetKind, string> = { konto: "Konto", wertpapiere: "Wertpapiere", immobilie: "Immobilie", sonstiges: "Sonstiges" };
export type Asset = { id: string; name: string; kind: AssetKind; value: number; /** percent per year */ rate: number };
export type Possession = { id: string; name: string; value: number };
export type Purchase = { id: string; date: string; title: string; amount: number; category: string; note?: string };
export type Budget = { id: string; name: string; /** per month */ limit: number; categories: string[] };
export type Snapshot = { month: string; total: number };

export type FinanceData = {
  categories: string[];
  recurring: Recurring[];
  income: Income[];
  assets: Asset[];
  possessions: Possession[];
  purchases: Purchase[];
  budgets: Budget[];
  /** Net worth at the end of each month in which the data changed */
  history: Snapshot[];
};

export const EMPTY: FinanceData = {
  categories: ["Wohnen", "Essen", "Versicherungen", "Mobilität", "Abos", "Freizeit", "Gesundheit", "Sonstiges"],
  recurring: [],
  income: [],
  assets: [],
  possessions: [],
  purchases: [],
  budgets: [],
  history: [],
};

export const newId = () => Math.random().toString(36).slice(2, 10);
export const monthly = (amount: number, interval: Interval) => amount * PER_MONTH[interval];
export const round2 = (n: number) => Math.round(n * 100) / 100;

export const incomePerMonth = (d: FinanceData) => d.income.reduce((s, i) => s + monthly(i.amount, i.interval), 0);
export const fixedPerMonth = (d: FinanceData) => d.recurring.reduce((s, r) => s + monthly(r.amount, r.interval), 0);
export const netWorth = (d: FinanceData) => d.assets.reduce((s, a) => s + a.value, 0) + d.possessions.reduce((s, p) => s + p.value, 0);

/** Spending per category in one month (YYYY-MM): fixed costs plus purchases. */
export function spendingByCategory(d: FinanceData, month: string) {
  const out = new Map<string, number>();
  const add = (c: string, v: number) => out.set(c, (out.get(c) ?? 0) + v);
  for (const r of d.recurring) add(r.category, monthly(r.amount, r.interval));
  for (const p of d.purchases) if (p.date.startsWith(month)) add(p.category, p.amount);
  return out;
}

/** How much of each budget is used in a month. */
export function budgetUse(d: FinanceData, month: string) {
  const spent = spendingByCategory(d, month);
  return d.budgets.map((b) => {
    const used = b.categories.reduce((s, c) => s + (spent.get(c) ?? 0), 0);
    return { budget: b, used, share: b.limit > 0 ? used / b.limit : 0 };
  });
}

/** Expected value of assets after each of the next years, with compound interest, plus possessions unchanged. */
export function projection(d: FinanceData, years: number) {
  const fixed = d.possessions.reduce((s, p) => s + p.value, 0);
  return Array.from({ length: years + 1 }, (_, y) => fixed + d.assets.reduce((s, a) => s + a.value * (1 + a.rate / 100) ** y, 0));
}

/** Writes the current net worth into the history entry of this month. */
export function withSnapshot(d: FinanceData, month: string): FinanceData {
  const total = round2(netWorth(d));
  const rest = d.history.filter((h) => h.month !== month);
  return { ...d, history: [...rest, { month, total }].sort((a, b) => a.month.localeCompare(b.month)) };
}

/** "1.299,99" or "1299.99" to a number. */
export function parseAmount(text: string): number | undefined {
  const t = text.trim().replace(/[€%\s]/g, "");
  if (!t) return undefined;
  const n = Number(/,\d{1,2}$/.test(t) || /\.\d{3}(,|$)/.test(t) ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, ""));
  return Number.isFinite(n) ? round2(n) : undefined;
}
