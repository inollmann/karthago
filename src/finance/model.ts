import type { TaxProfile } from "./tax.ts";

/*
 * Data of the finance planner (collection "finance") and its calculations.
 * Amounts are euros. Imports only types, so `node --test` can run the tests.
 */

export type Interval = "weekly" | "monthly" | "quarterly" | "yearly";
export const INTERVALS: Record<Interval, string> = { weekly: "Wöchentlich", monthly: "Monatlich", quarterly: "Vierteljährlich", yearly: "Jährlich" };
const PER_MONTH: Record<Interval, number> = { weekly: 52 / 12, monthly: 1, quarterly: 1 / 3, yearly: 1 / 12 };

export type Recurring = { id: string; name: string; amount: number; interval: Interval; category: string; /** percent that lowers the taxable income */ deductible?: number };
/** Money that goes into an investment each period: not spent, but gone from the budget */
export type SavingsPlan = { id: string; name: string; amount: number; interval: Interval; /** id of the asset it goes into, "" for none */ asset: string };
export type Income = { id: string; name: string; amount: number; interval: Interval };
export type AssetKind = "konto" | "wertpapiere" | "krypto" | "immobilie" | "sonstiges";
export const ASSET_KINDS: Record<AssetKind, string> = { konto: "Konto", wertpapiere: "Wertpapiere", krypto: "Krypto", immobilie: "Immobilie", sonstiges: "Sonstiges" };
/** A confirmed value on a day (YYYY-MM-DD) */
export type ValuePoint = { date: string; value: number };
/** Values change only when confirmed: `updated` is the day of the last one, `history` keeps one per day */
type Valued = { value: number; updated?: string; history?: ValuePoint[] };
export type Asset = Valued & { id: string; name: string; kind: AssetKind; /** percent per year */ rate: number };
export type Possession = Valued & { id: string; name: string };
export type Purchase = { id: string; date: string; title: string; amount: number; category: string; note?: string; deductible?: number };
export type Budget = { id: string; name: string; /** per month */ limit: number; categories: string[] };
export type Snapshot = { month: string; total: number };

export type FinanceData = {
  categories: string[];
  recurring: Recurring[];
  /** Missing in data saved before savings plans existed */
  savings?: SavingsPlan[];
  income: Income[];
  assets: Asset[];
  possessions: Possession[];
  purchases: Purchase[];
  budgets: Budget[];
  tax?: TaxProfile;
  /** Net worth at the end of each month in which the data changed */
  history: Snapshot[];
};

export const EMPTY: FinanceData = {
  categories: ["Wohnen", "Essen", "Versicherungen", "Mobilität", "Abos", "Freizeit", "Gesundheit", "Sonstiges"],
  recurring: [],
  savings: [],
  income: [],
  assets: [],
  possessions: [],
  purchases: [],
  budgets: [],
  history: [],
};

const PALETTE = ["#4f8cff", "#f5b942", "#ff6b6b", "#b48cff", "#5fd068", "#ff9f5a", "#8c8c8c", "#e86bd1", "#5ad1e8"];
export const categoryColor = (d: FinanceData, category: string) => PALETTE[Math.max(0, d.categories.indexOf(category)) % PALETTE.length];

export const newId = () => Math.random().toString(36).slice(2, 10);
export const monthly = (amount: number, interval: Interval) => amount * PER_MONTH[interval];
export const round2 = (n: number) => Math.round(n * 100) / 100;

export const incomePerMonth = (d: FinanceData) => d.income.reduce((s, i) => s + monthly(i.amount, i.interval), 0);
export const fixedPerMonth = (d: FinanceData) => d.recurring.reduce((s, r) => s + monthly(r.amount, r.interval), 0);
export const savingsPerMonth = (d: FinanceData) => (d.savings ?? []).reduce((s, p) => s + monthly(p.amount, p.interval), 0);
export const purchasesIn = (d: FinanceData, month: string) => d.purchases.filter((p) => p.date.startsWith(month)).reduce((s, p) => s + p.amount, 0);
/** What is left of the income in a month after fixed costs, purchases and savings plans */
export const leftIn = (d: FinanceData, month: string) => incomePerMonth(d) - fixedPerMonth(d) - purchasesIn(d, month) - savingsPerMonth(d);
export const netWorth = (d: FinanceData) => d.assets.reduce((s, a) => s + a.value, 0) + d.possessions.reduce((s, p) => s + p.value, 0);

/** Spending per category in one month (YYYY-MM): fixed costs plus purchases. */
export function spendingByCategory(d: FinanceData, month: string) {
  const out = new Map<string, number>();
  const add = (c: string, v: number) => out.set(c, (out.get(c) ?? 0) + v);
  for (const r of d.recurring) add(r.category, monthly(r.amount, r.interval));
  for (const p of d.purchases) if (p.date.startsWith(month)) add(p.category, p.amount);
  return out;
}

/** The same as parts of a ring chart, largest first */
export const spendingParts = (d: FinanceData, month: string) =>
  [...spendingByCategory(d, month)]
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([name, value]) => ({ name, value, color: categoryColor(d, name) }));

/** How much of each budget is used in a month. */
export function budgetUse(d: FinanceData, month: string) {
  const spent = spendingByCategory(d, month);
  return d.budgets.map((b) => {
    const used = b.categories.reduce((s, c) => s + (spent.get(c) ?? 0), 0);
    return { budget: b, used, share: b.limit > 0 ? used / b.limit : 0 };
  });
}

/**
 * Expected value after each of the next years: assets with compound interest, plus the
 * savings plans paid in monthly at the rate of their asset; possessions unchanged.
 */
export function projection(d: FinanceData, years: number) {
  const fixed = d.possessions.reduce((s, p) => s + p.value, 0);
  const plans = (d.savings ?? []).map((p) => ({ perMonth: monthly(p.amount, p.interval), rate: d.assets.find((a) => a.id === p.asset)?.rate ?? 0 }));
  return Array.from({ length: years + 1 }, (_, y) => {
    const assets = d.assets.reduce((s, a) => s + a.value * (1 + a.rate / 100) ** y, 0);
    const paid = plans.reduce((s, { perMonth, rate }) => {
      const m = (1 + rate / 100) ** (1 / 12) - 1;
      return s + (m === 0 ? perMonth * 12 * y : (perMonth * ((1 + m) ** (12 * y) - 1)) / m);
    }, 0);
    return fixed + assets + paid;
  });
}

export type FlowItem = { name: string; value: number };
export type MoneyFlow = {
  sources: FlowItem[];
  /** Spending over the income */
  deficit: number;
  categories: (FlowItem & { items: FlowItem[] })[];
  savings: FlowItem & { items: FlowItem[] };
  rest: number;
};

/** Where the money of a month comes from and where it goes, with the single items */
export function moneyFlow(d: FinanceData, month: string): MoneyFlow {
  const named = (n: string) => n.trim() || "Ohne Namen";
  const sum = (items: FlowItem[]) => items.reduce((s, i) => s + i.value, 0);
  const merge = (items: FlowItem[]) => {
    const m = new Map<string, number>();
    for (const i of items) m.set(i.name, (m.get(i.name) ?? 0) + i.value);
    return [...m].map(([name, value]) => ({ name, value })).filter((i) => i.value > 0).sort((a, b) => b.value - a.value);
  };
  const byCategory = new Map<string, FlowItem[]>();
  const add = (c: string, i: FlowItem) => byCategory.set(c, [...(byCategory.get(c) ?? []), i]);
  for (const r of d.recurring) add(r.category, { name: named(r.name), value: monthly(r.amount, r.interval) });
  for (const p of d.purchases) if (p.date.startsWith(month)) add(p.category, { name: named(p.title), value: p.amount });
  const categories = [...byCategory]
    .map(([name, items]) => ({ name, items: merge(items), value: sum(items) }))
    .filter((c) => c.value > 0)
    .sort((a, b) => b.value - a.value);
  const savingsItems = merge((d.savings ?? []).map((p) => ({ name: named(p.name), value: monthly(p.amount, p.interval) })));
  const sources = merge(d.income.map((i) => ({ name: named(i.name), value: monthly(i.amount, i.interval) })));
  const out = sum(categories.map((c) => c)) + sum(savingsItems);
  const income = sum(sources);
  return {
    sources,
    deficit: Math.max(0, out - income),
    categories,
    savings: { name: "Sparpläne", value: sum(savingsItems), items: savingsItems },
    rest: Math.max(0, income - out),
  };
}

/** Sets a confirmed value; a second confirmation on the same day replaces the first */
export function confirmValue<T extends Valued>(item: T, value: number, date: string): T {
  const history = [...(item.history ?? []).filter((p) => p.date !== date), { date, value }].sort((a, b) => a.date.localeCompare(b.date));
  return { ...item, value, updated: date, history };
}

const monthEnd = (month: string) => `${month}-31`;
const nextMonth = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
};

/**
 * Net worth at the end of each month, from the confirmed values: each item counts from
 * its first confirmation on, with its last value up to then. Items never confirmed count
 * with their current value in the current month only. Without any confirmed value, the
 * snapshots of older versions are used.
 */
export function worthHistory(d: FinanceData, month: string): Snapshot[] {
  const items: Valued[] = [...d.assets, ...d.possessions];
  const dates = items.flatMap((i) => (i.history ?? []).map((p) => p.date)).sort();
  if (!dates.length) return d.history;
  const out: Snapshot[] = [];
  for (let m = dates[0].slice(0, 7); m <= month; m = nextMonth(m)) {
    const end = monthEnd(m);
    const total = items.reduce((s, i) => {
      if (!i.history?.length) return s + (m === month ? i.value : 0);
      const known = i.history.filter((p) => p.date <= end);
      return s + (known.length ? known[known.length - 1].value : 0);
    }, 0);
    out.push({ month: m, total: round2(total) });
  }
  return out;
}

/** Months of history the trend needs, so that one value does not decide it */
export const TREND_MONTHS = 3;

/**
 * Net worth in each of the next years. With enough history, the past growth continues in a
 * straight line (least squares over the months): rises from interest and from buying cannot
 * be told apart, so no interest is assumed. Before that, the rates of the assets and the
 * savings plans give an estimate.
 */
export function forecast(d: FinanceData, month: string, years: number): { values: number[]; basis: "trend" | "rates"; months: number } {
  const history = worthHistory(d, month);
  if (history.length < TREND_MONTHS) return { values: projection(d, years), basis: "rates", months: history.length };
  const xs = history.map((_, i) => i);
  const mx = (history.length - 1) / 2;
  const my = history.reduce((s, h) => s + h.total, 0) / history.length;
  const slope = xs.reduce((s, x, i) => s + (x - mx) * (history[i].total - my), 0) / xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  const last = history[history.length - 1].total;
  return { values: Array.from({ length: years + 1 }, (_, y) => last + slope * 12 * y), basis: "trend", months: history.length };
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
