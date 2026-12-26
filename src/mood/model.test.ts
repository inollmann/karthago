import assert from "node:assert/strict";
import { test } from "node:test";
import { moveDay, typedRating } from "./model.ts";

test("moving by days and months stays on real days and out of the future", () => {
  const last = "2026-12-26";
  assert.equal(moveDay("2026-01-01", -1, 0, last), "2025-12-31");
  assert.equal(moveDay("2024-02-28", 1, 0, last), "2024-02-29");
  assert.equal(moveDay("2026-03-31", 0, -1, last), "2026-02-28");
  assert.equal(moveDay("2025-12-15", 0, 1, last), "2026-01-15");
  assert.equal(moveDay("2026-11-30", 0, 1, last), last);
  assert.equal(moveDay(last, 1, 0, last), last);
});

test("1 and 0 in a row make a 10, but only on the same day and quickly", () => {
  const one = { key: "2026-12-24", digit: 1, at: 1000 };
  assert.equal(typedRating(one, null), 1);
  assert.equal(typedRating({ key: "2026-12-24", digit: 0, at: 1500 }, one), 10);
  assert.equal(typedRating({ key: "2026-12-24", digit: 0, at: 2500 }, one), 0);
  assert.equal(typedRating({ key: "2026-12-25", digit: 0, at: 1500 }, one), 0);
  assert.equal(typedRating({ key: "2026-12-24", digit: 7, at: 1500 }, one), 7);
});
