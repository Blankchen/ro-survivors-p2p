import { strict as assert } from "node:assert";
import test from "node:test";
import { boughtToday, buy, GAMBLE, gamble, gamblePrice, GOODS, goodPrice, rollQuality, today } from "../ro-survivors-frontend-2026-12-02/extensions/content/items/point-shop.js";
import { isOrb, ORBS } from "../ro-survivors-frontend-2026-12-02/extensions/content/items/orbs.js";

const bag = (kafra = 1e6) => ({ kafra, materials: { 984: 3 }, inventory: [] }), DAY = "2026-12-25";

test("every orb is sold, and nothing else but medals", () => {
  assert.deepEqual(Object.keys(GOODS).filter(isOrb).sort(), Object.keys(ORBS).sort());
  assert.deepEqual(Object.keys(GOODS).filter(id => !isOrb(id)), ["medal"]);
});

test("each purchase pays the shown price, and the price rises until tomorrow", () => {
  const stash = bag();
  for (let n = 0; n < 5; n++) {
    const price = goodPrice(stash, "orb_chaos", DAY), before = stash.kafra;
    assert.ok(buy(stash, "orb_chaos", DAY));
    assert.equal(before - stash.kafra, price);
    assert.ok(goodPrice(stash, "orb_chaos", DAY) > price);
  }
  assert.deepEqual(stash.materials, { 984: 3, orb_chaos: 5 });
  assert.equal(goodPrice(stash, "orb_divine", DAY), GOODS.orb_divine.price, "other goods keep their price");
  assert.equal(goodPrice(stash, "orb_chaos", "2026-12-26"), GOODS.orb_chaos.price);
  assert.ok(buy(stash, "medal", "2026-12-26"));
  assert.equal(stash.materials.medal, 10);
  assert.equal(boughtToday(stash, "orb_chaos", "2026-12-26"), 0);
});

test("too few points or an unknown item changes nothing", () => {
  for (const id of ["orb_fate", "toString", "nope"]) {
    const stash = bag(100), before = structuredClone(stash);
    assert.equal(buy(stash, id, DAY), false);
    assert.deepEqual(stash, before);
  }
  const stash = bag(100), before = structuredClone(stash);
  assert.equal(gamble(stash, [1], 1, () => assert.fail(), { day: DAY }), null);
  assert.equal(gamble(bag(), [], 1, () => assert.fail(), { day: DAY }), null);
  assert.deepEqual(stash, before);
});

test("a damaged purchase record counts as nothing bought", () => {
  for (const shopDay of [undefined, {}, { day: DAY }, { day: DAY, bought: { orb_chaos: -5 } }, { day: DAY, bought: { orb_chaos: "9" } }]) assert.equal(boughtToday({ shopDay }, "orb_chaos", DAY), 0);
});

test("gambling adds one piece of the chosen pool at the printed odds", () => {
  const stash = bag(), item = gamble(stash, [11, 22], 3, (itemId, quality) => ({ itemId, quality }), { day: DAY, random: () => .99 });
  assert.deepEqual(item, { itemId: 22, quality: 4 });
  assert.deepEqual(stash.inventory, [item]);
  assert.ok(gamblePrice(stash, 3, DAY) > gamblePrice(bag(), 3, DAY));
  assert.ok(gamblePrice(bag(), 8, DAY) > gamblePrice(bag(), 7, DAY));
  assert.ok(Math.abs(GAMBLE.odds.reduce((a, b) => a + b) - 1) < 1e-9);
  assert.equal(rollQuality(() => 0), 1); assert.equal(rollQuality(() => .5), 2); assert.equal(rollQuality(() => .9), 3);
  assert.match(today(new Date(2026, 0, 5)), /^2026-1-5$/);
});
