import assert from "node:assert/strict";
import { test } from "node:test";
import { parsePrice, priceOf, safeUrl, totalOf, type Wish } from "./model.ts";

const wish = (p: Partial<Wish>): Wish => ({ id: "w", list: "ich", title: "Handy", priority: 2, status: "offen", options: [], created: "2026-12-20", ...p });

test("price: the chosen option, else the cheapest", () => {
  const options = [{ id: "a", name: "A", price: 799 }, { id: "b", name: "B", price: 649 }, { id: "c", name: "C" }];
  assert.equal(priceOf(wish({ options })), 649);
  assert.equal(priceOf(wish({ options, chosen: "a" })), 799);
  assert.equal(priceOf(wish({ options, chosen: "c" })), 649);
  assert.equal(priceOf(wish({})), null);
});

test("total counts open wishes of one list", () => {
  const wishes = [
    wish({ id: "1", options: [{ id: "a", name: "A", price: 100 }] }),
    wish({ id: "2", options: [{ id: "a", name: "A", price: 50 }], status: "gekauft" }),
    wish({ id: "3" }),
    wish({ id: "4", list: "geschenke", options: [{ id: "a", name: "A", price: 30 }] }),
  ];
  assert.deepEqual(totalOf(wishes, "ich"), { sum: 100, unpriced: 1 });
});

test("prices in German and English notation", () => {
  assert.equal(parsePrice("1.299,99 €"), 1299.99);
  assert.equal(parsePrice("1299.99"), 1299.99);
  assert.equal(parsePrice("49,9"), 49.9);
  assert.equal(parsePrice("1.299"), 1299);
  assert.equal(parsePrice(""), undefined);
  assert.equal(parsePrice("abc"), undefined);
});

test("only web links", () => {
  assert.equal(safeUrl("https://example.org/x"), "https://example.org/x");
  assert.equal(safeUrl("javascript:alert(1)"), undefined);
});
