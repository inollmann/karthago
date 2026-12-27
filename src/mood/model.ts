/* Days as keys (YYYY-MM-DD), averages and the input with the keyboard */

/** Stored in the collection "mood": one rating from 0 to 10 per day (YYYY-MM-DD). */
export type MoodData = { days: Record<string, number> };
export const EMPTY: MoodData = { days: {} };

export const avg = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);
export const formatRating = (v: number | null) => (v === null ? "–" : v.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 }));

export const pad = (n: number) => String(n).padStart(2, "0");
export const dayKey = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
export const daysIn = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
export const todayKey = (now = new Date()) => dayKey(now.getFullYear(), now.getMonth(), now.getDate());

/** The day that lies some days or months away, but never after the last one */
export function moveDay(key: string, days: number, months: number, last: string): string {
  const [y, m, d] = key.split("-").map(Number);
  const first = new Date(y, m - 1 + months, 1);
  // From the 31st to a shorter month: its last day
  const day = Math.min(d, daysIn(first.getFullYear(), first.getMonth()));
  const to = new Date(first.getFullYear(), first.getMonth(), day + days);
  const next = todayKey(to);
  return next > last ? last : next;
}

/**
 * Average rating of the last days, null without any rating. Today counts only once it is
 * rated, which is usually in the evening; until then the days up to yesterday count.
 */
export function recentAverage(days: Record<string, number>, today: string, count = 7): number | null {
  const last = days[today] === undefined ? 1 : 0;
  const keys = Array.from({ length: count }, (_, i) => moveDay(today, -(i + last), 0, today));
  return avg(keys.map((k) => days[k]).filter((v) => v !== undefined));
}

/** How soon the 0 has to follow the 1 to make a 10 */
export const TEN_WITHIN = 1000;
export type Typed = { key: string; digit: number; at: number };

/** The rating for a typed digit. A 1 counts at once and becomes a 10 when a 0 follows on the same day. */
export function typedRating(typed: Typed, before: Typed | null): number {
  const ten = typed.digit === 0 && before?.digit === 1 && before.key === typed.key && typed.at - before.at <= TEN_WITHIN;
  return ten ? 10 : typed.digit;
}
