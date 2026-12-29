import { test } from "node:test";
import { strict as assert } from "node:assert";
import * as prime from "../ro-survivors-frontend-2026-12-02/extensions/content/items/prime.js";
import * as orbs from "../ro-survivors-frontend-2026-12-02/extensions/content/items/orbs.js";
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

test("no orb changes a prime bonus", () => {
  const kept = best().affixes[1];
  const use = (id, item, more) => { assert.ok(orbs.usable(id, item, def, natural)); assert.ok(orbs.apply(id, item, { roll, sockets, tier: TIER, ...more })); };
  for (let n = 0; n < 200; n++) {
    for (const [id, more] of [["orb_chaos"], ["orb_divine"], ["orb_annul"], ["orb_exalt"], ["orb_essence", { want: "luk:" }], ["orb_chaos", { keep: [2] }], ["orb_chaos", { keep: [0, 2] }]]) {
      if (id === "orb_essence") more.roll = q => [...roll(q).slice(1), line("luk")];
      const item = best(), old = item.affixes;
      use(id, item, more);
      assert.deepEqual(item.affixes.filter(affix => affix.stat === "crit"), [kept], id);
      assert.equal(new Set(item.affixes.map(affix => affix.stat)).size, item.affixes.length, id);
      for (const i of more?.keep ?? []) assert.deepEqual(item.affixes[i], old[i]);
      if (more?.want) assert.ok(item.affixes.some(affix => affix.stat === "luk"));
      assert.equal(item.affixes.length, id === "orb_annul" ? 3 : id === "orb_exalt" ? 5 : 4);
    }
  }
  // 其他條全鎖住時沒有東西可以重抽。
  assert.equal(orbs.apply("orb_chaos", best(), { roll, sockets, tier: TIER, keep: [0, 2, 3] }), false);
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

test("double primes only appear when asked for, and every orb keeps both", () => {
  const plain = [line("str"), line("agi"), line("hp"), line("vit")];
  assert.equal(prime.primeLines(prime.rollPrime(plain, 4, TIER, () => 0), TIER).length, 1);
  const two = prime.rollPrime(plain, 4, TIER, () => 0, { chance: .15, twice: 1 });
  assert.deepEqual([prime.primeLines(two, TIER), prime.marks(two, TIER), prime.marks(plain, TIER)], [[0, 1], "✦✦", ""]);
  assert.equal(prime.primeLines(prime.rollPrime([line("str")], 4, TIER, () => 0, { chance: 1, twice: 1 }), TIER).length, 1, "只有一條就只有一條");
  for (let n = 0; n < 200; n++) for (const [id, more] of [["orb_chaos"], ["orb_divine"], ["orb_annul"], ["orb_exalt"], ["orb_essence", { want: "luk:" }], ["orb_chaos", { keep: [2] }]]) {
    const item = best({ affixes: two }), use = more?.want ? q => [...roll(q).slice(1), line("luk")] : roll;
    assert.ok(orbs.apply(id, item, { roll: use, sockets, tier: TIER, ...more }), id);
    for (const affix of two.slice(0, 2)) assert.deepEqual(item.affixes.filter(row => row.stat === affix.stat), [affix], id);
  }
  assert.equal(orbs.apply("orb_annul", best({ affixes: two.slice(0, 2) }), { roll, sockets, tier: TIER }), false, "只剩極品時不扣剝離石");
});
