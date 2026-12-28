import { strict as assert } from "node:assert";
import test from "node:test";
import { afterFail, chance, HOLDS, RATES } from "../ro-survivors-frontend-2026-12-02/extensions/content/items/refine.js";

test("up to +8 never fails, then every level is as hard as the last or harder", () => {
  assert.equal(RATES.length, 20);
  for (let level = 1; level <= 8; level++) assert.equal(chance(level), 100);
  for (let level = 9; level <= 20; level++) assert.ok(chance(level) < 100 && chance(level) <= chance(level - 1), `+${level}`);
  assert.equal(chance(20), 20); assert.equal(chance(21), 0);
});

test("a failure keeps the level up to +10, then costs one, and never goes below a level that holds", () => {
  for (let level = 0; level <= 10; level++) assert.equal(afterFail(level), level);
  for (let level = 11; level < 20; level++) assert.equal(afterFail(level), HOLDS.includes(level) ? level : level - 1);
  assert.deepEqual(HOLDS, [10, 15, 18]);
});

test("accessories stop at +10 and each of their levels counts as two", () => {
  for (let level = 1; level <= 10; level++) assert.equal(chance(level, false), RATES[level * 2 - 1]);
  assert.deepEqual([4, 5, 6, 7, 8, 9].map(level => afterFail(level, false)), [4, 5, 5, 6, 8, 9]);
});
