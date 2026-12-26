import { test } from "node:test";
import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import * as orbs from "../ro-survivors-frontend-2026-12-02/extensions/content/items/orbs.js";
import * as legends from "../ro-survivors-frontend-2026-12-02/extensions/content/items/legends.js";

const LINES = [0, 1, 2, 4, 5, 5], STATS = ["str", "agi", "vit", "int", "crit", "cd", "hp", "spd", "flee", "armor"];
const roll = q => [...STATS].sort(() => Math.random() - .5).slice(0, LINES[q]).map(stat => ({ stat, value: 1 }));
const sockets = (_, q) => [0, 1, 2, 3, 4, 4][q], natural = q => LINES[q], def = { slot: "weapon", wtype: "검" };
const piece = (quality, more = {}) => ({ uid: "a", itemId: 1, quality, refine: 7, star: 2, holes: 1, affixes: roll(quality), cards: [4001, ...Array(sockets(1, quality)).fill(null)], ...more });

test("orb drops follow the run: none for a quick loss, rare ones only from later maps", () => {
  assert.equal(orbs.runShare({ win: false, time: 59 }), 0);
  assert.equal(orbs.runShare({ win: true, time: 900 }), 1);
  assert.equal(orbs.runShare({ win: false, time: 600 }), .5);
  assert.deepEqual(orbs.rollOrbs({ share: 0, tier: 8 }, () => 0), {});
  assert.deepEqual(Object.keys(orbs.ORBS), ["orb_alchemy", "orb_chaos", "orb_divine", "orb_essence", "orb_exalt", "orb_annul", "orb_fate"]);
  assert.deepEqual(Object.keys(orbs.rollOrbs({ share: 1, tier: 2 }, () => 0)), ["orb_alchemy", "orb_chaos", "orb_divine", "orb_essence"]);
  assert.deepEqual(orbs.rollOrbs({ share: 1, tier: 1 }, () => 0), { orb_alchemy: 2, orb_chaos: 3 });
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

test("each lock costs one more orb, taken all at once or not at all", () => {
  assert.deepEqual([[], [0], [0, 2], [0, 1, 2, 3]].map(keep => orbs.cost("orb_chaos", keep)), [1, 2, 3, 5]);
  assert.deepEqual([orbs.cost("orb_chaos"), orbs.cost("orb_chaos", null), orbs.cost("orb_divine", [0]), orbs.cost("orb_essence", "str:"), orbs.cost("orb_annul")], [1, 1, 1, 1, 1]);
  const stash = { materials: { medal: 5, orb_chaos: 2 } };
  for (const count of [3, 0, -1, NaN]) assert.equal(orbs.spend(stash, "orb_chaos", count), false);
  assert.deepEqual(stash.materials, { medal: 5, orb_chaos: 2 });
  orbs.add(stash, { orb_chaos: 2 });
  assert.equal(orbs.spend(stash, "orb_chaos", 3), true);
  assert.deepEqual(stash.materials, { medal: 5, orb_chaos: 1 });
  orbs.add(stash, { orb_chaos: 2 });
  assert.equal(orbs.spend(stash, "orb_chaos", 3), true);
  assert.deepEqual(stash.materials, { medal: 5 });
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
  assert.ok(orbs.apply("orb_chaos", item, { roll, sockets, keep: [0, 1, 2, 3] }), "the extra bonus can be rerolled alone");
});

test("orbs cannot make a relic; a fate orb raises one by a tier, up to the best tier cleared", () => {
  const plain = piece(3), before = structuredClone(plain), legend = legends.LEGENDS[0];
  assert.equal(orbs.usable("orb_fate", plain, def, natural, 8), false);
  assert.equal(orbs.apply("orb_fate", plain, { roll, sockets, tier: 5 }), false);
  assert.deepEqual(plain, before);
  const item = { ...piece(5), itemId: legend.itemId, tier: 5, affixes: legends.legendAffixes(legend, 5) }, cards = [...item.cards];
  assert.equal(orbs.usable("orb_fate", item, def, natural, 5), false);
  assert.ok(orbs.usable("orb_fate", item, def, natural, 6));
  assert.ok(orbs.apply("orb_fate", item, { roll, sockets, tier: 5, ilvl: tier => tier * 10 }));
  assert.deepEqual([item.itemId, item.quality, item.tier, item.ilvl, item.uid, item.refine, item.cards], [legend.itemId, 5, 6, 60, "a", 7, cards]);
  assert.deepEqual(item.affixes, legends.legendAffixes(legend, 6));
  assert.equal(legends.legendOf(item), legend);
  for (const id of Object.keys(orbs.ORBS)) assert.equal(orbs.usable(id, item, def, natural, 11), id === "orb_fate", id);
  assert.equal(orbs.usable("orb_fate", { ...item, tier: 8 }, def, natural, 11), false);
  assert.equal(orbs.apply("orb_fate", { ...item, tier: 8 }, { roll, sockets, tier: 8 }), false);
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

// 和遊戲本體一樣分位置抽：能力值、攻擊類、防禦類，史詩以上最後一條是技能或普攻。
const POOLS = [["str", "agi", "vit", "int", "dex", "luk"], ["crit", "cd", "area", "pierce"], ["hp", "armor", "spd", "flee", "discovery"]], SKILLS = ["bash", "bolt", "heal"];
const any = pool => pool[Math.floor(Math.random() * pool.length)];
const slotRoll = (tier = 1) => q => {
  const first = any(POOLS[0]), stats = [first, any(POOLS[1]), any(POOLS[2]), any(POOLS[0].filter(stat => stat !== first))].slice(0, [0, 1, 2, 4, 4, 4][q]);
  const lines = stats.map(stat => ({ stat, value: Number((legends.UNIT[stat] * tier).toFixed(3)) }));
  if (q >= 4) lines.push(Math.random() < .3 ? { stat: "basic", value: Number((.05 * tier).toFixed(3)) } : { stat: "skill", value: .15, skill: any(SKILLS) });
  return lines;
};
const key = a => `${a.stat}:${a.skill ?? ""}`, count = [0, 1, 2, 4, 5, 5];

test("a chaos orb can keep one line in place and reroll the rest", () => {
  const roll = slotRoll();
  for (let n = 0; n < 400; n++) for (const quality of [2, 3, 4, 5]) for (const exalted of [false, true]) {
    const item = piece(quality, { affixes: roll(quality) });
    if (exalted) assert.ok(orbs.apply("orb_exalt", item, { roll, sockets }));
    const size = item.affixes.length, keep = n % size, old = structuredClone(item), others = affixes => affixes.filter((_, i) => i !== keep).map(key).join();
    assert.ok(orbs.apply("orb_chaos", item, { roll, sockets, keep: [keep] }));
    assert.deepEqual(item.affixes[keep], old.affixes[keep]);
    assert.equal(item.affixes.length, size);
    assert.equal(item.affixes.filter(a => key(a) === key(old.affixes[keep])).length, 1);
    assert.equal(new Set(item.affixes.map(key)).size, size);
    assert.notEqual(others(item.affixes), others(old.affixes));
    if (keep < count[quality]) for (let i = 0; i < Math.min(3, count[quality]); i++) assert.ok(POOLS[i].includes(item.affixes[i].stat), "each position keeps its own kind");
    assert.equal(legends.legendOf(item), undefined);
    assert.deepEqual({ ...item, affixes: 0 }, { ...old, affixes: 0 });
  }
});

test("a chaos orb with several locks changes only the open lines, down to a single one", () => {
  const roll = slotRoll();
  for (let n = 0; n < 400; n++) for (const quality of [3, 4, 5]) {
    const item = piece(quality, { affixes: roll(quality) }), size = item.affixes.length, old = structuredClone(item);
    const keep = [...old.affixes.keys()].filter(i => n % 2 ? i !== n % size : i % 2);
    assert.ok(orbs.apply("orb_chaos", item, { roll, sockets, keep }));
    item.affixes.forEach((line, i) => { if (keep.includes(i)) assert.deepEqual(line, old.affixes[i]); });
    assert.notDeepEqual(item.affixes.map(key), old.affixes.map(key));
    assert.deepEqual([item.affixes.length, new Set(item.affixes.map(key)).size], [size, size]);
  }
});

test("a lock that cannot work leaves the item alone", () => {
  const roll = slotRoll();
  const fails = (item, more) => { const old = structuredClone(item); assert.equal(orbs.apply("orb_chaos", item, { roll, sockets, ...more }), false); assert.deepEqual(item, old); };
  for (const keep of [-1, 4, 1.5, "1", NaN]) fails(piece(3, { affixes: roll(3) }), { keep: [keep] });
  fails(piece(1, { affixes: roll(1) }), { keep: [0] });
  fails(piece(3, { affixes: roll(3) }), { keep: [0, 1, 2, 3] });
  const only = q => [{ stat: "str", value: 1 }, { stat: "agi", value: 1 }].slice(0, q);
  fails(piece(2, { affixes: [{ stat: "hp", value: 5 }, { stat: "str", value: 1 }, { stat: "vit", value: 1 }] }), { keep: [1], roll: only });
  // 活動裝的「全部傷害」留著時，也不能湊出聖物的組合。
  const [legend] = legends.LEGENDS, lines = legends.legendAffixes(legend, 1);
  fails(piece(5, { affixes: [lines[0], ...["vit", "int", "dex", "luk"].map(stat => ({ stat, value: 1 }))] }), { keep: [0], roll: () => structuredClone(lines) });
  const item = piece(3, { affixes: roll(3) });
  assert.ok(orbs.apply("orb_chaos", item, { roll, sockets, keep: null }), "no lock is a plain reroll");
});

test("a divine orb rerolls only the numbers, within its range", () => {
  assert.deepEqual({ ...orbs.DIVINE }, { min: .85, max: 1.25 });
  assert.ok(orbs.DIVINE.max < 3, "trading accepts up to three times the standard");
  const stats = Object.keys(legends.UNIT);
  for (let tier = 1; tier <= 8; tier++) {
    const make = () => [...stats.map(stat => ({ stat, value: Number((legends.UNIT[stat] * tier).toFixed(3)) })), { stat: "skill", skill: "bash", value: .2 }];
    for (const affix of make()) assert.equal(orbs.lineRate(affix, tier), 100, affix.stat);
    const at = (value, affixes = make()) => { const item = piece(5, { affixes }); assert.ok(orbs.apply("orb_divine", item, { roll, sockets, tier, random: () => value })); return item.affixes; };
    const low = at(0), high = at(1);
    make().forEach((affix, i) => {
      const [min, max] = affix.stat === "skill" ? [.1, .24] : [.85, 1.25].map(x => Number((legends.UNIT[affix.stat] * tier * x).toFixed(3)));
      assert.deepEqual([low[i].value, high[i].value], [min, max]);
      assert.ok(high[i].value < 3 * affix.value);
    });
    assert.deepEqual(at(0, high), low, "a perfect line can be rolled again");
    for (let n = 0; n < 200; n++) {
      const item = piece(5, { affixes: make() }), old = structuredClone(item);
      assert.ok(orbs.apply("orb_divine", item, { roll, sockets, tier }));
      item.affixes.forEach(({ value }, i) => { assert.ok(value >= low[i].value && value <= high[i].value); assert.equal(value, Number(value.toFixed(3))); });
      assert.deepEqual({ ...item, affixes: item.affixes.map(key) }, { ...old, affixes: old.affixes.map(key) });
    }
  }
});

test("a divine orb leaves unknown and oversized lines alone", () => {
  assert.equal(orbs.lineRate({ stat: "exp", value: 1 }, 1), null);
  assert.equal(orbs.lineRate({ stat: "toString", value: 1 }, 1), null);
  assert.equal(orbs.lineRate({ stat: "skill", skill: "bash", value: .1 }, 8), 50);
  const odd = [{ stat: "exp", value: .1 }, { stat: "str", value: 9 }, { stat: "skill", skill: "bash", value: .5 }];
  const item = piece(3, { affixes: structuredClone(odd) }), old = structuredClone(item), use = () => orbs.apply("orb_divine", item, { roll, sockets, tier: 2, random: () => 0 });
  assert.equal(use(), false);
  assert.deepEqual(item, old);
  item.affixes.push({ stat: "int", value: 2 });
  assert.ok(use());
  assert.deepEqual(item.affixes, [...odd, { stat: "int", value: 1.7 }]);
  for (const id of ["orb_divine", "orb_essence"]) {
    assert.ok(orbs.usable(id, piece(1), def, natural));
    assert.equal(orbs.usable(id, piece(0), def, natural), false);
    assert.equal(orbs.usable(id, piece(3, { affixes: [] }), def, natural), false);
    assert.equal(orbs.usable(id, piece(3), { ...def, starter: true }, natural), false);
  }
});

test("an annul orb removes one random line, and the gap can be filled again", () => {
  assert.equal(orbs.usable("orb_annul", piece(2), def, natural), false);
  assert.equal(orbs.usable("orb_annul", piece(3, { affixes: roll(1) }), def, natural), false);
  assert.equal(orbs.usable("orb_annul", piece(3), { ...def, starter: true }, natural), false);
  const single = piece(3, { affixes: roll(1) });
  assert.equal(orbs.apply("orb_annul", single, { roll, sockets }), false);
  assert.equal(single.affixes.length, 1);
  for (let gone = 0; gone < 4; gone++) {
    const item = piece(3), old = structuredClone(item);
    assert.ok(orbs.usable("orb_annul", item, def, natural));
    assert.ok(orbs.apply("orb_annul", item, { roll, sockets, random: () => (gone + .5) / 4 }));
    assert.deepEqual(item, { ...old, affixes: old.affixes.filter((_, i) => i !== gone) });
  }
  const draw = slotRoll(), use = (id, item, more) => orbs.apply(id, item, { roll: draw, sockets, ...more }), lines = q => count[q];
  for (let n = 0; n < 300; n++) for (const quality of [3, 4, 5]) {
    const item = piece(quality, { affixes: draw(quality) });
    use("orb_annul", item); use("orb_annul", item);
    assert.equal(orbs.extraLines(item, count[quality]), 0);
    const plain = structuredClone(item), locked = structuredClone(item), keep = n % item.affixes.length;
    assert.ok(use("orb_chaos", plain));
    assert.equal(plain.affixes.length, count[quality], "chaos restores the usual number");
    assert.ok(use("orb_chaos", locked, { keep: [keep] }));
    assert.equal(locked.affixes.length, count[quality]);
    assert.deepEqual(locked.affixes[keep], item.affixes[keep]);
    assert.equal(new Set(locked.affixes.map(key)).size, count[quality]);
    for (let size = item.affixes.length + 1; size <= count[quality] + 1; size++) {
      assert.ok(orbs.usable("orb_exalt", item, def, lines) && use("orb_exalt", item));
      assert.equal(item.affixes.length, size);
    }
    assert.equal(orbs.usable("orb_exalt", item, def, lines), false);
  }
});

test("an essence orb rerolls everything and always gives the chosen line", () => {
  const draw = slotRoll(), choices = orbs.essenceChoices(() => draw(4));
  assert.deepEqual(choices.map(key), POOLS.flat().map(stat => `${stat}:`).sort());
  assert.deepEqual(choices.find(a => a.stat === "hp"), { stat: "hp", value: 5 });
  for (let n = 0; n < 30; n++) for (const want of [...choices.map(key), "skill:bash"]) for (const exalted of [false, true]) {
    const item = piece(4, { affixes: draw(4) });
    if (exalted) orbs.apply("orb_exalt", item, { roll: draw, sockets });
    const old = structuredClone(item);
    assert.ok(orbs.apply("orb_essence", item, { roll: draw, sockets, want }));
    assert.ok(item.affixes.some(a => key(a) === want), want);
    assert.equal(item.affixes.length, exalted ? 6 : 5);
    assert.deepEqual({ ...item, affixes: 0 }, { ...old, affixes: 0 });
  }
  const item = piece(4, { affixes: draw(4) }), old = structuredClone(item);
  for (const want of ["dmg:", "str", undefined, null]) assert.equal(orbs.apply("orb_essence", item, { roll: draw, sockets, want }), false);
  assert.deepEqual(item, old);
});
