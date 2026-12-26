/* Days as keys (YYYY-MM-DD) and the input with the keyboard */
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

/** How soon the 0 has to follow the 1 to make a 10 */
export const TEN_WITHIN = 1000;
export type Typed = { key: string; digit: number; at: number };

/** The rating for a typed digit. A 1 counts at once and becomes a 10 when a 0 follows on the same day. */
export function typedRating(typed: Typed, before: Typed | null): number {
  const ten = typed.digit === 0 && before?.digit === 1 && before.key === typed.key && typed.at - before.at <= TEN_WITHIN;
  return ten ? 10 : typed.digit;
}
