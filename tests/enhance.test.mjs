// 強化：refine 與 star 合成一個等級；舊裝備能力不變、失敗掉級與上限。
import { strict as assert } from "node:assert";
import test from "node:test";
import * as enhance from "../ro-survivors-frontend-2026-12-02/extensions/content/items/enhance.js";
import * as upgrade from "../ro-survivors-frontend-2026-12-02/extensions/content/items/upgrade.js";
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
    list.forEach((step, i) => { assert.equal(step.level, refine + star + i + 1); assert.ok(step.medals > 0 && step.chance > 0); });
  }
  assert.deepEqual([upgrade.top(true), upgrade.top(false), upgrade.next(piece({ refine: 10, star: 10 }), true), upgrade.next(piece({ star: 10 }), false)], [20, 10, null, null]);
  assert.deepEqual([upgrade.safeLevel(piece(), true), upgrade.safeLevel(piece(), false), upgrade.safeLevel(piece({ refine: 10 }), true), upgrade.safeLevel(piece({ refine: 5, star: 5 }), true)], [8, 4, 10, 10]);
});

test("there is no guarantee: the worst rolls never pass +8, and the piece never breaks", () => {
  const item = piece();
  for (let k = 0; k < 200; k++) upgrade.attempt(item, true, worst);
  assert.equal(upgrade.level(item), 8);
  assert.deepEqual(item, piece({ refine: 4, star: 4, safe: true }));
});

test("a failure past +10 takes one level, a held level stays, and the next success gives the same one back", () => {
  for (const full of [true, false]) for (let refine = 0; refine <= (full ? 10 : 0); refine++) for (let star = 0; star <= 10; star++) {
    const start = piece({ refine, star, refineFails: 3, starFails: 2 }), now = refine + star, step = upgrade.next(start, full); if (!step || step.chance === 100) continue;
    const item = structuredClone(start); assert.equal(upgrade.attempt(item, full, worst), false);
    assert.equal(upgrade.level(item), step.fallen); assert.ok(step.fallen === now || step.fallen === now - 1);
    const { refine: r, star: s, ...rest } = item; assert.deepEqual(rest, piece(), "卡片、寶石不變，舊的累積次數拿掉");
    if (full && refine && star && step.fallen < now) assert.deepEqual([upgrade.raised(item, full).refine, upgrade.raised(item, full).star], [refine, star], `${refine}/${star}`);
  }
  const top = piece({ refine: 10, star: 10 }); assert.equal(upgrade.attempt(top, true, () => 0), false); assert.equal(upgrade.level(top), 20);
  assert.ok(Math.abs(starPower(top) - 1.05 ** 10) < 1e-12);
});

test("the average cost matches a simulation; +10 takes a few runs, +15 many and +20 far more", () => {
  let n = 7; const random = () => (n = n * 48271 % 2147483647) / 2147483647, runs = 4000;
  const cost = goal => upgrade.averageCost(piece(), true, goal);
  for (const goal of [10, 15]) {
    let spent = 0;
    for (let k = 0; k < runs; k++) { const item = piece(); while (upgrade.level(item) < goal) { spent += upgrade.next(item, true).medals; upgrade.attempt(item, true, random); } }
    assert.ok(Math.abs(spent / runs / cost(goal) - 1) < .06, `+${goal} ${spent / runs} ${cost(goal)}`);
  }
  const mid = runMedals({ win: true, time: 900, tier: 6 }), need = goal => cost(goal) / mid;
  assert.ok(need(10) > 2 && need(10) < 8, `${need(10)} runs`); assert.ok(need(15) > 12 && need(15) < 40, `${need(15)}`); assert.ok(need(20) > 60 && need(20) < 160, `${need(20)}`);
  console.log("runs per piece", [10, 15, 18, 20].map(goal => `+${goal} ${need(goal).toFixed(1)}`).join(" "));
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
