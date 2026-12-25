import { test } from "node:test";
import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import * as orbs from "../ro-survivors-frontend-2026-12-02/extensions/content/items/orbs.js";
import * as legends from "../ro-survivors-frontend-2026-12-02/extensions/content/items/legends.js";
import { reforge } from "../ro-survivors-frontend-2026-12-02/extensions/content/items/enhance.js";

const LINES = [0, 1, 2, 4, 5, 5], STATS = ["str", "agi", "vit", "int", "crit", "cd", "hp", "spd", "flee", "armor"];
const roll = q => [...STATS].sort(() => Math.random() - .5).slice(0, LINES[q]).map(stat => ({ stat, value: 1 }));
const sockets = (_, q) => [0, 1, 2, 3, 4, 4][q], natural = q => LINES[q], def = { slot: "weapon", wtype: "검" };
const piece = (quality, more = {}) => ({ uid: "a", itemId: 1, quality, refine: 7, star: 2, holes: 1, affixes: roll(quality), cards: [4001, ...Array(sockets(1, quality)).fill(null)], ...more });

test("orb drops follow the run: none for a quick loss, rare ones only from later maps", () => {
  assert.equal(orbs.runShare({ win: false, time: 59 }), 0);
  assert.equal(orbs.runShare({ win: true, time: 900 }), 1);
  assert.equal(orbs.runShare({ win: false, time: 600 }), .5);
  assert.deepEqual(orbs.rollOrbs({ share: 0, tier: 8 }, () => 0), {});
  assert.deepEqual(orbs.rollOrbs({ share: 1, tier: 1 }, () => 0), { orb_alchemy: 1, orb_chaos: 2 });
  assert.deepEqual(Object.keys(orbs.rollOrbs({ share: 1, tier: 4 }, () => 0)), Object.keys(orbs.ORBS));
  assert.equal(orbs.legendChance({ share: 1, tier: 2 }), 0);
  assert.equal(orbs.legendChance({ share: 1, tier: 3 }), .02);
  assert.equal(orbs.legendChance({ share: 9, tier: 8, loot: 9 }), .15);
});

test("orbs live with the medals and the last one leaves no empty entry", () => {
  const stash = { materials: { medal: 5 } };
  orbs.add(stash, { orb_chaos: 1 });
  assert.deepEqual(stash.materials, { medal: 5, orb_chaos: 1 });
  assert.equal(orbs.spend(stash, "orb_chaos"), true);
  assert.deepEqual(stash.materials, { medal: 5 });
  assert.equal(orbs.spend(stash, "orb_chaos"), false);
});

test("each orb changes only what it says; upgrades and cards stay", () => {
  const item = piece(1);
  assert.ok(orbs.usable("orb_alchemy", item, def, natural) && !orbs.usable("orb_exalt", item, def, natural));
  assert.ok(orbs.apply("orb_alchemy", item, { roll, sockets }));
  assert.deepEqual([item.quality, item.affixes.length, item.cards, item.refine, item.star, item.holes], [3, 4, [4001, null, null, null], 7, 2, 1]);
  assert.equal(orbs.usable("orb_alchemy", item, def, natural), false);

  const old = item.affixes;
  assert.ok(orbs.apply("orb_exalt", item, { roll, sockets }));
  assert.deepEqual(item.affixes.slice(0, 4), old);
  assert.equal(new Set(item.affixes.map(a => a.stat)).size, 5);
  assert.equal(orbs.usable("orb_exalt", item, def, natural), false, "once per piece");

  const before = JSON.stringify(item.affixes);
  assert.ok(orbs.apply("orb_chaos", item, { roll, sockets }));
  assert.equal(item.affixes.length, 5, "the extra bonus is rerolled, not lost");
  assert.notEqual(JSON.stringify(item.affixes), before);
  assert.ok(reforge(item, 4, () => roll(3)), "the extra bonus can be reforged too");
});

test("a fate orb makes a unique that orbs can no longer change", () => {
  const item = piece(3), legend = legends.LEGENDS[0];
  assert.equal(orbs.usable("orb_fate", item, def, natural, 0), false);
  assert.ok(orbs.usable("orb_fate", item, def, natural, 1));
  assert.ok(orbs.apply("orb_fate", item, { roll, sockets, legend, tier: 5 }));
  assert.deepEqual([item.itemId, item.quality, item.tier, item.uid, item.refine], [legend.itemId, 5, 5, "a", 7]);
  assert.equal(legends.legendOf(item), legend);
  for (const id of Object.keys(orbs.ORBS)) assert.equal(orbs.usable(id, item, def, natural, 1), false, id);
  assert.equal(legends.legendOf({ ...item, itemId: 1 }), undefined);
});

test("uniques are distinct, exist in the game data and stay within what trading accepts", async () => {
  const gear = JSON.parse(await readFile(new URL("../ro-survivors-frontend-2026-12-02/extensions/content/data/items-gear.json", import.meta.url), "utf8"));
  const known = Object.fromEntries(gear.map(item => [item.id, item])), signs = new Set();
  for (const legend of legends.LEGENDS) {
    assert.ok(known[legend.itemId], legend.name[1]);
    assert.equal(legend.stats[0][0], "dmg");
    signs.add(legend.stats.map(([stat]) => stat).join());
    for (const { value } of legends.legendAffixes(legend, 8)) assert.ok(value > 0);
    for (const [, times] of legend.stats) assert.ok(times <= 3);
  }
  assert.equal(signs.size, legends.LEGENDS.length);
  const slots = new Set(legends.LEGENDS.map(({ itemId }) => known[itemId].slot));
  assert.deepEqual([...slots].sort(), ["acc", "armor", "garment", "head_low", "head_mid", "head_top", "shield", "shoes", "weapon"]);
});
