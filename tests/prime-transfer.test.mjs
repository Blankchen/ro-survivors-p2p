import { test } from "node:test";
import { strict as assert } from "node:assert";
import * as prime from "../ro-survivors-frontend-2026-12-02/extensions/content/items/prime.js";
import * as transfer from "../ro-survivors-frontend-2026-12-02/extensions/content/items/transfer.js";
import * as orbs from "../ro-survivors-frontend-2026-12-02/extensions/content/items/orbs.js";
import { reforge } from "../ro-survivors-frontend-2026-12-02/extensions/content/items/enhance.js";
import { UNIT, LEGENDS, legendAffixes } from "../ro-survivors-frontend-2026-12-02/extensions/content/items/legends.js";
import { canSimplifyBattleDrop } from "../ro-survivors-frontend-2026-12-02/standalone-battle-controls.js";

const TIER = 6, LINES = [0, 1, 2, 4, 4, 4], STATS = ["str", "agi", "vit", "int", "crit", "cd", "hp", "spd", "flee", "armor"];
const line = stat => ({ stat, value: Number((UNIT[stat] * TIER).toFixed(3)) });
const roll = q => [...STATS].sort(() => Math.random() - .5).slice(0, LINES[q]).map(line);
const sockets = () => 1, natural = q => LINES[q], def = { slot: "weapon", wtype: "검" };
const best = (more = {}) => ({ uid: "a", itemId: 1, quality: 4, tier: TIER, affixes: [line("agi"), { stat: "crit", value: .09 }, line("hp"), line("vit")], cards: [null], ...more });

test("a prime bonus is 1.5 times the normal value, only on epic or better drops", () => {
  const plain = roll(4);
  assert.equal(prime.rollPrime(plain, 2, TIER, () => 0), plain);
  assert.equal(prime.rollPrime(plain, 4, TIER, () => prime.PRIME_CHANCE), plain);
  for (const stat of STATS) for (let tier = 1; tier <= 8; tier++) {
    const [made] = prime.rollPrime([{ stat, value: Number((UNIT[stat] * tier).toFixed(3)) }], 3, tier, () => 0);
    assert.equal(orbs.lineRate(made, tier), 150);
    assert.equal(prime.primeIndex([made], tier), 0);
  }
  // 技能與普攻以外的詞條才可能中；只有技能時原樣傳回。
  const skill = [{ stat: "skill", skill: "bash", value: .2 }];
  assert.equal(prime.rollPrime(skill, 4, TIER, () => 0), skill);
  let hits = 0;
  for (let n = 0; n < 20000; n++) if (prime.primeIndex(prime.rollPrime(plain, 3, TIER), TIER) >= 0) hits++;
  assert.ok(Math.abs(hits / 20000 - .05) < .01, `${hits}`);
});

test("uniques, normal rolls and the best divine rolls are not prime", () => {
  for (const legend of LEGENDS) for (let tier = 1; tier <= 8; tier++) assert.equal(prime.primeIndex(legendAffixes(legend, tier), tier), -1);
  assert.equal(prime.primeIndex(roll(5), TIER), -1);
  const item = { ...best(), affixes: STATS.map(line) };
  assert.ok(orbs.apply("orb_divine", item, { roll, sockets, tier: TIER, random: () => .999999 }));
  assert.equal(prime.primeIndex(item.affixes, TIER), -1);
  assert.equal(prime.primeIndex(undefined, 1), -1);
});

test("no orb and no reforge changes a prime bonus", () => {
  const kept = best().affixes[1];
  const use = (id, item, more) => { assert.ok(orbs.usable(id, item, def, natural)); assert.ok(orbs.apply(id, item, { roll, sockets, tier: TIER, ...more })); };
  for (let n = 0; n < 200; n++) {
    for (const [id, more] of [["orb_chaos"], ["orb_divine"], ["orb_annul"], ["orb_exalt"], ["orb_essence", { want: "luk:" }], ["orb_chaos", { keep: 2 }]]) {
      if (id === "orb_essence") more.roll = q => [...roll(q).slice(1), line("luk")];
      const item = best(), old = item.affixes;
      use(id, item, more);
      assert.deepEqual(item.affixes.filter(affix => affix.stat === "crit"), [kept], id);
      assert.equal(new Set(item.affixes.map(affix => affix.stat)).size, item.affixes.length, id);
      if (more?.keep) assert.deepEqual(item.affixes[2], old[2]);
      if (more?.want) assert.ok(item.affixes.some(affix => affix.stat === "luk"));
      assert.equal(item.affixes.length, id === "orb_annul" ? 3 : id === "orb_exalt" ? 5 : 4);
    }
  }
  const item = best();
  assert.equal(reforge(item, 1, () => roll(4)), null);
  assert.ok(reforge(item, 0, () => roll(4)));
  assert.deepEqual(item.affixes[1], kept);
  // 剝離到只剩極品詞條後，混沌石會補回其他條。
  const lone = best({ affixes: [kept] });
  use("orb_chaos", lone);
  assert.deepEqual([lone.affixes.length, lone.affixes[0]], [4, kept]);
  // 精髓石不能指定已經是極品的那一種，不扣石頭。
  assert.equal(orbs.apply("orb_essence", best(), { roll, sockets, tier: TIER, want: "crit:" }), false);
});

test("a prime drop is always shown in full", () => {
  assert.equal(canSimplifyBattleDrop({ kind: "gear" }), true);
  assert.equal(canSimplifyBattleDrop({ kind: "gear", prime: true }), false);
});

test("moving upgrades costs one refine level from +5 and never lowers the new gear", () => {
  assert.deepEqual([undefined, 0, 4, 5, 6, 10].map(transfer.movedRefine), [0, 0, 4, 4, 5, 9]);
  const move = (from, to, canRefine = true) => { const ok = transfer.moveUpgrades(from, to, canRefine); return [ok, to]; };
  assert.deepEqual(move({ refine: 8, star: 6 }, { uid: "n", refine: 2, refineFails: 3, starFails: 1 }), [true, { uid: "n", refine: 7, star: 6, safe: true }]);
  assert.deepEqual(move({ refine: 8, star: 1 }, { refine: 3, star: 4, starFails: 2 }), [true, { refine: 7, star: 4, starFails: 2, safe: true }]);
  assert.deepEqual(move({ refine: 8, star: 2 }, {}, false), [true, { star: 2, safe: true }], "不能精煉的部位只搬星星");
  assert.deepEqual(move({ refine: 5 }, { refine: 4 }), [false, { refine: 4 }], "沒有變好就不搬");
  assert.equal(transfer.outcome({ refine: 9 }, {}, false), null);
});
