import { strict as assert } from "node:assert";
import test from "node:test";
import { planEquipment, planChanges, applyPlan } from "../ro-survivors-frontend-2026-12-02/extensions/content/auto-equip.js";

const defs = {
  1: { slot: "weapon", wtype: "sword", gs: 10 }, 2: { slot: "weapon", wtype: "sword", gs: 30 }, 3: { slot: "weapon", wtype: "spear", gs: 90, two: true },
  4: { slot: "shield", gs: 20 }, 5: { slot: "armor", gs: 10 }, 6: { slot: "armor", gs: 25 }, 7: { slot: "acc", gs: 5 }, 8: { slot: "acc", gs: 8 },
};
// 卡片：分數、部位、是否同角色只有一張有效。
const cards = { 101: [50, "weapon"], 102: [5, "weapon"], 103: [9, "armor"], 104: [7, "acc", true], 105: [0, "armor"] };
const kit = (blocked = []) => ({
  slots: ["armor", "weapon", "shield", "acc1", "acc2"], define: id => defs[id], usable: item => !blocked.includes(item.uid),
  fits: (slot, def) => slot.replace(/\d/, "") === def.slot, twoHanded: def => !!def.two,
  score: item => defs[item.itemId].gs + item.cards.reduce((sum, id) => sum + (id ? cards[id][0] : 0), 0),
  cardFits: (id, def) => cards[id][1] === def.slot, cardScore: id => cards[id][0], unique: id => !!cards[id][2],
});
const gear = (uid, itemId, ...slots) => ({ uid, itemId, cards: slots });
const count = c => { const n = {}; for (const [id, v] of Object.entries(c.cards)) n[id] = v; for (const i of c.inventory) for (const id of i.cards) if (id) n[id] = (n[id] ?? 0) + 1; return n; };
const run = (c, k = kit()) => { const before = count(c), plan = planEquipment(c, k); applyPlan(c, plan); assert.deepEqual(count(c), before, "no card is created or lost"); return plan; };

test("the best gear is worn and the best cards are inserted", () => {
  const c = { equipped: { weapon: "a" }, cards: { 101: 1, 102: 3, 103: 1 }, inventory: [gear("a", 1, null), gear("b", 2, null, null), gear("s", 4), gear("x", 5, null), gear("y", 6)] };
  const plan = planEquipment(c, kit());
  assert.deepEqual(planChanges(c, plan), { gear: 3, cards: 1 });
  run(c);
  assert.deepEqual(c.equipped, { weapon: "b", armor: "y", shield: "s" });
  assert.deepEqual(c.inventory[1].cards, [101, 102]);
  assert.deepEqual(planChanges(c, planEquipment(c, kit())), { gear: 0, cards: 0 }, "a second press changes nothing");
});

test("the weapon type in hand is kept, and an empty hand takes the best one", () => {
  const items = () => [gear("a", 1), gear("spear", 3), gear("s", 4)];
  const held = { equipped: { weapon: "a" }, cards: {}, inventory: items() }, empty = { equipped: {}, cards: {}, inventory: items() };
  run(held); run(empty);
  assert.deepEqual(held.equipped, { weapon: "a", shield: "s" });
  assert.deepEqual(empty.equipped, { weapon: "spear" }, "no shield next to a two-handed weapon");
});

test("gear worn by other characters is left alone, with its cards", () => {
  const c = { equipped: {}, cards: {}, inventory: [gear("mine", 5, null), gear("theirs", 6, 103)] };
  run(c, kit(["theirs"]));
  assert.deepEqual(c.equipped, { armor: "mine" });
  assert.deepEqual(c.inventory.map(i => i.cards), [[null], [103]]);
});

test("two accessories are different items and a unique card is used once", () => {
  const c = { equipped: {}, cards: { 104: 2 }, inventory: [gear("p", 7, null), gear("q", 8, null)] };
  run(c);
  assert.deepEqual(new Set(Object.values(c.equipped)), new Set(["p", "q"]));
  assert.equal(c.inventory.flatMap(i => i.cards).filter(Boolean).length, 1);
  assert.equal(c.cards[104], 1);
});

test("cards on unworn gear stay there, and a worn card without a score is not thrown out", () => {
  const c = { equipped: { armor: "y" }, cards: {}, inventory: [gear("y", 6, 105), gear("x", 5, 103)] };
  run(c);
  assert.deepEqual(c.equipped, { armor: "y" });
  assert.deepEqual(c.inventory.map(i => i.cards), [[105], [103]]);
});
