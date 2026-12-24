import { strict as assert } from "node:assert";
import test from "node:test";
import { averageTries, attempt, chance, fails, RATES, triesLeft } from "../ro-survivors-frontend-2026-12-02/extensions/content/items/refine.js";

const piece = more => ({ uid: "a", itemId: 1101, cards: [4001, null], jewels: ["x"], quality: 3, ...more });

test("up to +4 never fails, even with the worst roll", () => {
  const item = piece();
  for (let level = 1; level <= 4; level++) { assert.equal(attempt(item, () => 0.999999), true); assert.equal(item.refine, level); }
  assert.equal(item.refineFails, undefined);
});

test("with the worst rolls every level succeeds exactly when the pity reaches 100%", () => {
  for (let level = 5; level <= 10; level++) {
    const item = piece({ refine: level - 1 }), most = triesLeft(level);
    for (let k = 1; k < most; k++) {
      assert.equal(attempt(item, () => 0.999999), false);
      assert.deepEqual(item, piece({ refine: level - 1, refineFails: k }), "失敗只能增加累積次數");
      assert.equal(chance(level, fails(item)), Math.min(100, RATES[level - 1] + 10 * k));
      assert.equal(triesLeft(level, k), most - k);
    }
    assert.equal(attempt(item, () => 0.999999), true);
    assert.deepEqual(item, piece({ refine: level }), "成功後累積歸零");
  }
});

test("average tries match a simulation and never pass the guarantee", () => {
  let n = 7; const random = () => (n = n * 48271 % 2147483647) / 2147483647;
  for (const level of [5, 8, 10]) {
    let tries = 0;
    for (let k = 0; k < 20000; k++) { const item = { refine: level - 1 }; do tries++; while (!attempt(item, random)); }
    assert.ok(Math.abs(tries / 20000 - averageTries(level)) < 0.05, `+${level} ${tries / 20000} ${averageTries(level)}`);
    assert.ok(averageTries(level) <= triesLeft(level));
  }
});

test("old saves and broken values count as no failures", () => {
  for (const refineFails of [undefined, null, -3, 1.5, "2", NaN]) assert.equal(fails(piece({ refineFails })), 0);
  assert.equal(chance(10, fails(piece({ refineFails: 99 }))), 100);
});
