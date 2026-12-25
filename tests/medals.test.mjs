import { strict as assert } from "node:assert";
import test from "node:test";
import { add, floorMedals, held, REFINE_COST, runMedals, SOCKET_COST, spend } from "../ro-survivors-frontend-2026-12-02/extensions/content/items/medals.js";
import { averageTries } from "../ro-survivors-frontend-2026-12-02/extensions/content/items/refine.js";

test("every played run pays; later stages, harder settings and wins pay more", () => {
  const run = more => runMedals({ win: true, time: 900, tier: 5, loot: 1, ...more });
  assert.equal(run(), 15);
  assert.ok(run({ tier: 11 }) > run() && run({ loot: 2.5 }) > run() && run() > run({ win: false }));
  assert.equal(run({ win: false, time: 60 }), 1);
  assert.equal(run({ win: false, time: 59 }), 0, "leaving at once pays nothing");
  assert.ok(run({ time: 120 }) * 5 <= run() * 2, "short runs do not beat a full one");
  assert.equal(run({ time: 600 }), run({ time: 6000 }));
  assert.equal(floorMedals(4), 12); assert.equal(floorMedals(undefined), 0);
});

test("medals are never overspent and leave other materials alone", () => {
  const stash = { materials: { 984: 3 } };
  add(stash, 5);
  assert.equal(spend(stash, 6), false); assert.equal(held(stash), 5);
  assert.equal(spend(stash, 5), true); assert.deepEqual(stash.materials, { 984: 3 });
  assert.equal(held({}), 0);
});

test("a socket takes several runs, a full refine a handful", () => {
  const mid = runMedals({ win: true, time: 900, tier: 6 }), full = REFINE_COST.reduce((sum, cost, i) => sum + cost * averageTries(i + 1), 0);
  assert.ok(SOCKET_COST / mid >= 5 && SOCKET_COST / mid <= 10, `${SOCKET_COST / mid} runs`);
  assert.ok(full / mid > 3 && full / mid < 8, `${full / mid} runs`);
});
