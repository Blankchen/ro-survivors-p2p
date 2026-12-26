// 強化：refine 與 star 合成一個等級；舊裝備能力不變、保底、上限與搬家前後的等級。
import { strict as assert } from "node:assert";
import test from "node:test";
import * as enhance from "../ro-survivors-frontend-2026-12-02/extensions/content/items/enhance.js";
import * as upgrade from "../ro-survivors-frontend-2026-12-02/extensions/content/items/upgrade.js";
import { averageTries } from "../ro-survivors-frontend-2026-12-02/extensions/content/items/refine.js";
import { runMedals } from "../ro-survivors-frontend-2026-12-02/extensions/content/items/medals.js";
import { sanitizeInspectProfile } from "../ro-survivors-frontend-2026-12-02/standalone-town-inspect-protocol.js";

const { holes, stars, starPower } = enhance, worst = () => .999999;
const piece = more => ({ uid: "a", itemId: 1101, cards: [4001, null], jewels: ["x"], quality: 3, ...more });

test("the level is the sum of the two old ones, and reading it never changes the piece", () => {
  const old = piece({ refine: 7, star: 5 }), copy = structuredClone(old);
  assert.equal(upgrade.level(old), 12);
  upgrade.next(old, true); upgrade.raised(old, true); upgrade.steps(old, true); upgrade.safeLevel(old, true);
  assert.deepEqual(old, copy);
  for (const bad of [undefined, null, -1, 1.5, "3", NaN]) assert.equal(upgrade.level(piece({ refine: bad, star: bad })), 0);
  assert.equal(upgrade.level(piece({ refine: 99, star: 99 })), 20);
});

test("every old combination reaches the top one level at a time", () => {
  for (const full of [true, false]) for (let refine = 0; refine <= (full ? 10 : 0); refine++) for (let star = 0; star <= 10; star++) {
    const item = piece({ refine, star });
    const list = upgrade.steps(item, full);
    assert.equal(list.length, upgrade.top(full) - refine - star);
    list.forEach((step, i) => { assert.equal(step.level, refine + star + i + 1); assert.ok(step.medals > 0 && step.base > 0); });
  }
  assert.deepEqual([upgrade.top(true), upgrade.top(false), upgrade.next(piece({ refine: 10, star: 10 }), true), upgrade.next(piece({ star: 10 }), false)], [20, 10, null, null]);
  assert.deepEqual([upgrade.safeLevel(piece(), true), upgrade.safeLevel(piece(), false), upgrade.safeLevel(piece({ refine: 10 }), true), upgrade.safeLevel(piece({ refine: 5, star: 5 }), true)], [8, 4, 14, 10]);
});

test("the worst rolls succeed exactly when the counter reaches 100%, and a failure only moves that counter", () => {
  let item = piece();
  while (upgrade.next(item, true)) {
    const start = structuredClone(item), step = upgrade.next(item, true), count = step.kind === "refine" ? "refineFails" : "starFails";
    for (let k = 1; k < step.triesLeft; k++) {
      assert.equal(upgrade.attempt(item, true, worst), false);
      assert.deepEqual(item, { ...start, [count]: k });
      assert.equal(upgrade.next(item, true).triesLeft, step.triesLeft - k);
    }
    assert.equal(upgrade.attempt(item, true, worst), true);
    assert.deepEqual(item, { ...start, [step.kind]: step.at, safe: true });
    assert.equal(upgrade.level(item), step.level);
  }
  assert.deepEqual([item.refine, item.star], [10, 10]);
  assert.equal(upgrade.attempt(item, true, () => 0), false);
  assert.ok(Math.abs(starPower(item) - 1.05 ** 10) < 1e-12);
});

test("an old failure count still helps the level it belongs to", () => {
  assert.equal(upgrade.next(piece({ refine: 7, star: 7, refineFails: 2 }), true).chance, 60);
  assert.equal(upgrade.next(piece({ refine: 8, star: 7, starFails: 3 }), true).chance, 70);
});

test("+10 takes a handful of runs", () => {
  const mid = runMedals({ win: true, time: 900, tier: 6 }), cost = upgrade.steps(piece(), true, 10).reduce((sum, step) => sum + step.medals * averageTries(step.at), 0);
  assert.ok(cost / mid > 2 && cost / mid < 8, `${cost / mid} runs`);
});

test("sockets can no longer be added, and those already opened still count; reforging is gone", () => {
  for (const name of ["punch", "nextHole", "reforge", "REFORGE"]) assert.equal(enhance[name], undefined);
  assert.equal(holes(piece({ holes: 2 })), 2);
  assert.equal(stars(piece({ star: 99 })), 10);
});

test("another player can inspect a six-socket weapon with its stars", () => {
  const gear = { slot: "weapon", itemId: 1101, cards: [4001, null, null, null, null, 4002], star: 10, refine: 10 };
  const shown = gear => sanitizeInspectProfile({ level: 99, jobLevel: 70, stats: {}, talents: {}, gear: [gear] })?.gear?.[0];
  assert.equal(shown(gear).star, 10); assert.equal(shown(gear).cards.length, 6);
  assert.equal(shown({ ...gear, star: 11 })?.star, undefined);
});
