import { strict as assert } from "node:assert";
import test from "node:test";
import { buy, GAMBLE, gamble, gamblePrice, GOODS, rollQuality } from "../ro-survivors-frontend-2026-12-02/extensions/content/items/point-shop.js";
import { ORBS } from "../ro-survivors-frontend-2026-12-02/extensions/content/items/orbs.js";

const bag = (kafra = 1e6) => ({ kafra, materials: { 984: 3 }, inventory: [] });

test("orbs are never sold: they only drop from stages", () => {
  assert.deepEqual(Object.keys(GOODS), ["medal"]);
  for (const id of Object.keys(ORBS)) {
    const stash = bag(), before = structuredClone(stash);
    assert.equal(buy(stash, id), false);
    assert.deepEqual(stash, before);
  }
});

test("the price stays the same however much you buy", () => {
  const stash = { ...bag(), shopDay: { day: "2026-12-25", bought: { medal: 9, gamble: 9 } } };
  for (let n = 1; n <= 5; n++) { assert.ok(buy(stash, "medal")); assert.equal(stash.kafra, 1e6 - n * GOODS.medal.price); }
  assert.deepEqual(stash.materials, { 984: 3, medal: 50 });
  const left = stash.kafra;
  for (let n = 1; n <= 3; n++) { gamble(stash, [1], 3, itemId => ({ itemId })); assert.equal(stash.kafra, left - n * gamblePrice(3)); }
});

test("too few points or an unknown item changes nothing", () => {
  for (const id of ["medal", "toString", "nope"]) {
    const stash = bag(100), before = structuredClone(stash);
    assert.equal(buy(stash, id), false);
    assert.deepEqual(stash, before);
  }
  const stash = bag(100), before = structuredClone(stash);
  assert.equal(gamble(stash, [1], 1, () => assert.fail()), null);
  assert.equal(gamble(bag(), [], 1, () => assert.fail()), null);
  assert.deepEqual(stash, before);
});

test("gambling adds one piece of the chosen pool at the printed odds", () => {
  const stash = bag(), item = gamble(stash, [11, 22], 3, (itemId, quality) => ({ itemId, quality }), () => .99);
  assert.deepEqual(item, { itemId: 22, quality: 4 });
  assert.deepEqual(stash.inventory, [item]);
  assert.ok(gamblePrice(8) > gamblePrice(7));
  assert.ok(Math.abs(GAMBLE.odds.reduce((a, b) => a + b) - 1) < 1e-9);
  assert.equal(rollQuality(() => 0), 1); assert.equal(rollQuality(() => .5), 2); assert.equal(rollQuality(() => .9), 3);
});
