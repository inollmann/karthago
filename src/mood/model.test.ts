import assert from "node:assert/strict";
import { test } from "node:test";
import { moveDay, recentAverage, typedRating } from "./model.ts";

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

test("the average of the last 7 days counts today only once it is rated", () => {
  const days = { "2026-12-19": 0, "2026-12-20": 4, "2026-12-26": 8, "2026-12-28": 10 };
  assert.equal(recentAverage(days, "2026-12-27"), 6); // the 20th to the 26th
  assert.equal(recentAverage({ ...days, "2026-12-27": 2 }, "2026-12-27"), 5); // the 21st to the 27th
  assert.equal(recentAverage(days, "2026-12-10"), null);
  assert.equal(recentAverage({ "2026-12-31": 0 }, "2027-01-02"), 0);
});
