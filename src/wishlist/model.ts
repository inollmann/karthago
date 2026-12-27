/*
 * Data of the wish lists (collection "wishlist"). No imports, so
 * `node --test` can run the tests directly.
 */

export type Option = { id: string; name: string; price?: number; url?: string; note?: string };

export type Wish = {
  id: string;
  list: string;
  title: string;
  note?: string;
  priority: 1 | 2 | 3;
  status: "offen" | "gekauft";
  options: Option[];
  /** The option the decision fell on */
  chosen?: string;
  created: string;
};

export type WishList = { id: string; name: string };
export type WishData = { lists: WishList[]; wishes: Wish[] };

export const EMPTY: WishData = { lists: [{ id: "ich", name: "Für mich" }, { id: "geschenke", name: "Geschenkideen" }], wishes: [] };

export const newId = () => Math.random().toString(36).slice(2, 10);

/** The price a wish counts with: the chosen option, else the cheapest one with a price. */
export function priceOf(w: Wish): number | null {
  const chosen = w.options.find((o) => o.id === w.chosen);
  if (chosen?.price !== undefined) return chosen.price;
  const prices = w.options.map((o) => o.price).filter((p): p is number => p !== undefined);
  return prices.length ? Math.min(...prices) : null;
}

/** Open wishes of all lists, the most important first */
export const openWishes = (d: WishData) =>
  d.wishes.filter((w) => w.status === "offen").sort((a, b) => a.priority - b.priority || a.title.localeCompare(b.title, "de"));

/** Sum of the open wishes of a list, and how many of them have no price yet. */
export function totalOf(wishes: Wish[], list: string) {
  let sum = 0,
    unpriced = 0;
  for (const w of wishes)
    if (w.list === list && w.status === "offen") {
      const p = priceOf(w);
      if (p === null) unpriced++;
      else sum += p;
    }
  return { sum, unpriced };
}

/** Opens the price comparison of idealo.de in the browser; nothing is fetched by Karthago. */
export const idealoUrl = (query: string) => `https://www.idealo.de/preisvergleich/MainSearchProductCategory.html?q=${encodeURIComponent(query)}`;

/** Only web links are shown as links. */
export const safeUrl = (url?: string) => (url && /^https?:\/\//i.test(url.trim()) ? url.trim() : undefined);

/** "1.299,99" or "1299.99" to a number. */
export function parsePrice(text: string): number | undefined {
  const t = text.trim().replace(/[€\s]/g, "");
  if (!t) return undefined;
  const n = Number(/,\d{1,2}$/.test(t) || /\.\d{3}(,|$)/.test(t) ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, ""));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : undefined;
}
