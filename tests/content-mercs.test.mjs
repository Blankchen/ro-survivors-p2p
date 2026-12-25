import { test } from "node:test";
import assert from "node:assert/strict";
import * as rules from "../ro-survivors-frontend-2026-12-02/extensions/content/mercs/rules.js";
import { AIDS, aidSkill, mercenaryAid, addMercenaryGear, mercenaryAllowed } from "../ro-survivors-frontend-2026-12-02/extensions/content/mercs/hooks.js";
import { gearRules } from "../ro-survivors-frontend-2026-12-02/extensions/content/mercs/look.js";
import { buffKey, effectiveBuff, visibleBuffs } from "../ro-survivors-frontend-2026-12-02/standalone-stealth.js";

const defs = {
  1: { slot: "weapon", wtype: "검" }, 2: { slot: "weapon", wtype: "활" }, 3: { slot: "armor" }, 4: { slot: "acc" }, 5: { slot: "weapon", wtype: "검", starter: true },
};
const bag = [["sword", 1], ["bow", 2], ["mail", 3], ["ring", 4], ["novice", 5]].map(([uid, itemId]) => ({ uid, itemId, cards: [] }));
const heroes = mercs => mercs.map((mercenary, i) => ({ id: `h${i}`, name: `Hero${i}`, inventory: bag, equipped: {}, mercenary }));
const kit = characters => ({ defs, canWear: () => true, wornBy: (hero, uid) => characters.find(other => Object.values(other.equipped).includes(uid) ||
  other.id !== hero.id && Object.values(other.mercenary?.equipped ?? {}).includes(uid))?.name ?? null });
const merc = (kind, equipped = {}) => ({ v: 1, kind, stance: "guard", active: true, equipped });

test("five kinds with the converted prices and the four slots", () => {
  assert.deepEqual(Object.keys(rules.KINDS), ["warrior", "mage", "archer", "thief", "priest"]);
  assert.deepEqual([rules.HIRE_COST, rules.SWAP_COST, rules.SLOTS], [300, 50, ["weapon", "armor", "acc1", "head_top"]]);
  assert.equal(rules.priceOf({}, "mage"), 300);
  assert.equal(rules.priceOf({ mercenary: merc("mage") }, "mage"), 0);
  assert.equal(rules.priceOf({ mercenary: merc("mage") }, "thief"), 50);
});

test("old and damaged saves read as no mercenary or as a repaired one", () => {
  for (const mercenary of [undefined, null, 3, "x", {}, { kind: "dragon" }, { kind: "constructor" }, { kind: ["mage"] }]) assert.equal(rules.mercenaryOf({ mercenary }), null);
  assert.deepEqual(rules.mercenaryOf({ mercenary: { kind: "mage", stance: "?", equipped: { weapon: 5, armor: "a", shoes: "b" } } }),
    { v: 1, kind: "mage", stance: "guard", active: true, equipped: { armor: "a" } });
  assert.deepEqual(rules.restoreState(undefined), { aidIn: 1, power: 1, x: null, y: null });
  assert.deepEqual(rules.restoreState({ hp: 0, down: 30, falls: 3, aidIn: -4, power: NaN, x: "1" }), { aidIn: 0, power: 1, x: null, y: null });
});

test("a piece is worn by one person only", () => {
  const characters = heroes([merc("warrior", { weapon: "sword", armor: "mail" }), merc("warrior", { weapon: "sword", acc1: "ring" })]);
  characters[1].equipped.armor = "mail";
  // The character keeps the armour; the first mercenary keeps the sword.
  assert.deepEqual([...addMercenaryGear(new Map(), characters)], [["sword", "Hero0的傭兵"], ["ring", "Hero1的傭兵"]]);
  const wearing = i => rules.gearOf(characters[i], rules.mercenaryOf(characters[i]), gearRules(characters[i], {}, kit(characters)));
  assert.deepEqual(wearing(0), {}, "both lost claims are ignored rather than doubled");
  assert.deepEqual(wearing(1), { acc1: "ring" });
});

test("only fitting, unbound, existing pieces are used", () => {
  const [hero] = heroes([merc("warrior", { weapon: "sword", armor: "gone", acc1: "mail" })]), deps = gearRules(hero, {}, kit([hero]));
  assert.deepEqual(rules.gearOf(hero, rules.mercenaryOf(hero), deps), { weapon: "sword" });
  const why = (uid, slot) => rules.refusal(hero, "warrior", bag.find(i => i.uid === uid), slot, deps);
  assert.deepEqual([why("bow", "weapon"), why("novice", "weapon"), why("ring", "armor"), why("ring", "acc1")], ["weapon", "bound", "slot", null]);
  assert.equal(rules.refusal(hero, "warrior", { ...bag[0], owner: "h1" }, "weapon", deps), "bound");
  // Changing kind drops what the new one can't use.
  assert.deepEqual(rules.gearOf(hero, { ...hero.mercenary, kind: "archer" }, deps), {});
});

test("attributes spend the level's points and nothing more", () => {
  const cost = v => Math.floor((v - 1) / 10) + 2, spent = v => { let n = 0; for (let i = 1; i < v; i++) n += cost(i); return n; };
  const left = (level, stats) => 48 + level * 8 - Object.values(stats).reduce((n, v) => n + spent(v), 0);
  for (const kind of Object.keys(rules.KINDS)) for (const level of [1, 40, 99]) {
    const stats = rules.attributes(kind, level, left);
    assert.ok(left(level, stats) >= 0 && Object.values(stats).every(v => v >= 1 && v <= 99));
    const main = Object.entries(rules.KINDS[kind].attrs).sort((a, b) => b[1] - a[1])[0][0];
    assert.equal(stats[main], Math.max(...Object.values(stats)));
  }
});

test("damage settles between 45 and 60% of the player's, whatever the player's build", () => {
  for (const build of [.2, 1, 6]) for (const kind of ["warrior", "archer"]) {
    const band = rules.bandFor(kind, .5);
    let power = 1;
    for (let i = 0; i < 60; i++) power = rules.adjustPower(power, 1000 * build, 420 * power, band);
    const share = 420 * power / (1000 * build);
    assert.ok(share >= .44 && share <= .61, `${build}: ${share}`);
  }
  assert.ok(rules.bandFor("warrior", .1)[0] < rules.bandFor("warrior", .5)[0] * .75, "bad gear lowers the guarantee");
  assert.equal(rules.adjustPower(1.3, 0, 50, [.3, .5]), 1.3);
  assert.deepEqual([rules.limitHit(100, 900), rules.limitHit(100, 60), rules.limitHit(100, -5)], [100, 60, 15]);
});

test("guard fights around the player, hunt around itself", () => {
  // The hunter leaves what is next to the player to the player.
  const at = (x, y, def = {}) => ({ x, y, def }), player = { x: 0, y: 0 }, self = { x: 200, y: 0 };
  const near = at(-80, 0), beside = at(260, 0);
  assert.equal(rules.chooseTarget("guard", [near, beside], player, self, rules.fieldOf("guard", 1)), near);
  assert.equal(rules.chooseTarget("hunt", [near, beside], player, self, rules.fieldOf("hunt", 1)), beside);
  const outside = at(-300, 0);
  assert.equal(rules.chooseTarget("hunt", [at(60, 0), outside], player, { x: 0, y: 0 }, rules.FIELD.hunt), outside);
  assert.equal(rules.chooseTarget("guard", [at(60, 0), outside], player, { x: 0, y: 0 }, rules.FIELD.guard).x, 60);
  assert.equal(rules.chooseTarget("guard", [at(400, 0)], player, self, rules.fieldOf("guard", 1)), null);
  assert.ok(rules.fieldOf("guard", .3).leash < rules.fieldOf("guard", 1).leash);
  assert.equal(rules.fieldOf("hunt", .3), rules.FIELD.hunt);
});

test("every kind has a support skill that keeps the player's stronger buff", () => {
  assert.deepEqual(Object.keys(AIDS), Object.keys(rules.KINDS));
  for (const [kind, aid] of Object.entries(AIDS)) {
    const skill = aidSkill(kind);
    assert.equal(mercenaryAid(skill), aid);
    assert.ok(aid.secs > rules.AID_EVERY, "no gap between two casts");
    for (const [stat, value] of Object.entries(aid.buffs)) {
      const game = { time: 5, buffs: new Map() }, put = (v, by) => game.buffs.set(buffKey(stat, by), { value: v, until: 9, skill: by });
      put(value, skill);
      assert.equal(effectiveBuff(game, stat).value, value);
      put(value / 2, "own");
      assert.equal(effectiveBuff(game, stat).value, value);
      put(value * 2, "own");
      put(value, skill);
      assert.equal(effectiveBuff(game, stat).value, value * 2);
      assert.deepEqual([...visibleBuffs(game)].map(([, buff]) => buff.skill), ["own"]);
    }
  }
  for (const other of ["blessing", "mercenary_x", undefined]) assert.equal(mercenaryAid(other), undefined);
});

test("solo expeditions only", () => {
  const solo = { standalone: true, stage: {} };
  assert.equal(mercenaryAllowed(solo), true);
  for (const change of [{ standalone: false }, { coop: {} }, { replay: {} }, { endless: {} }, { stage: { story: "x" } }, { stage: { arena: {} } }, { stage: { noMercenary: true } }])
    assert.equal(mercenaryAllowed({ ...solo, ...change }), false);
  // Everybody passes through the castle; other story maps stay without company.
  assert.equal(mercenaryAllowed({ ...solo, stage: { story: {} }, stageId: "prt_castle" }), true);
  assert.equal(mercenaryAllowed({ ...solo, stage: { story: {} }, stageId: "sunken_story" }), false);
});

const { MERGE, createMerge, mergeCrowd } = await import("../ro-survivors-frontend-2026-12-02/extensions/content/mercs/merge.js");
const poring = { id: "poring" };
const monster = (x, extra = {}) => ({ def: poring, x, y: 0, hp: 100, maxHp: 100, damage: 10, view: { visible: true }, stopped: () => false,
  sprite: { scale: { x: 1, y: 1, set(x, y) { this.x = x; this.y = y; } } }, state: "move", get dead() { return this.state === "dead"; }, ...extra });
const crowd = enemies => ({ time: 5, enemies, onScreen: x => x < 0 });

test("merging needs a crowd, and leaves the visible, special and different ones alone", () => {
  const few = crowd([monster(1), monster(2)]);
  assert.equal(mergeCrowd(few, { ...MERGE, above: 2 }), 0);
  const kept = [monster(-5), monster(-6), monster(1, { elite: true }), monster(1, { def: { id: "boss", boss: "mvp" } }), monster(1, { poisonUntil: 9 }), monster(900)];
  const game = crowd([...kept, ...Array.from({ length: 12 }, (_, i) => monster(i + 1))]);
  mergeCrowd(game, { ...MERGE, above: 3 });
  assert.ok(kept.every(e => !e.removed && !e.merged));
  const left = game.enemies.slice(kept.length).filter(e => !e.removed);
  assert.deepEqual(left.map(e => e.merged), [5, 5, 2]);
  assert.deepEqual([left[0].maxHp, left[0].damage], [340, 15]);
  // Never more health than the separate monsters had.
  assert.ok(left[0].maxHp <= 5 * 100);
});

test("merging stops at the threshold, and a merged kill pays for everyone once", () => {
  const game = crowd(Array.from({ length: 10 }, (_, i) => monster(i + 1)));
  assert.equal(mergeCrowd(game, { ...MERGE, above: 8 }), 2);
  const paid = [], merge = createMerge(true), body = game.enemies.find(e => e.merged === 3);
  game.killEnemy = e => { if (e.killed) return; if (e.merged > 1) merge.settle(game, e); e.killed = true; e.setState?.("dead"); paid.push(e); };
  game.killEnemy(body);
  game.killEnemy(body);
  assert.equal(paid.length, 3);
});
