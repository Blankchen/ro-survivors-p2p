import { strict as assert } from "node:assert";
import test from "node:test";
import { activeBans, savedBans, toggleBan, bring, extraSlots, savedSkills, autoCards, runStart, pickLevelCard, THIRD_SLOTS } from "../ro-survivors-frontend-2026-12-02/extensions/content/run-skills.js";
import { towerSkillSelection } from "../ro-survivors-frontend-2026-12-02/standalone-tower-skills.js";

test("third jobs carry more skills", () => {
  assert.equal(extraSlots("guillotine_cross"), THIRD_SLOTS);
  assert.equal(extraSlots(undefined), 0);
});

test("a run starts with the chosen skills; without a choice it starts as before", () => {
  const plan = manual => towerSkillSelection(["a", "b", "c", "d"], ["d"], manual, 3);
  assert.equal(runStart({}, plan(savedSkills({}))), null);
  assert.deepEqual(runStart({ runSkills: ["b", "gone", "a", "c"] }, plan(["b", "gone", "a", "c"])), { skills: ["d", "b", "a"], auto: true });
  assert.equal(runStart({ runAuto: false }, plan(["b"])).auto, false);
  assert.deepEqual(savedSkills({ runSkills: ["a", 3, null] }), ["a"], "a damaged save is cleaned");
  assert.equal(autoCards({ runAuto: true }), true);
});

test("a skill is either brought or banished, and only reachable ones count", () => {
  const c = { runSkills: ["a", "b"], runBans: ["c", 4, "c", "gone"] }, plan = () => towerSkillSelection(["a", "b", "c", "d"], ["d"], savedSkills(c), 3);
  assert.deepEqual(savedBans(c), ["c", "gone"]);
  assert.deepEqual(activeBans(c, plan()), ["c"]);
  toggleBan(c, "a");
  assert.deepEqual([c.runSkills, activeBans(c, plan())], [["b"], ["c", "a"]]);
  bring(c, ["b", "c"]);
  assert.deepEqual([c.runSkills, activeBans(c, plan())], [["b", "c"], ["a"]]);
  toggleBan(c, "a"); toggleBan(c, "d");
  assert.deepEqual(activeBans(c, plan()), [], "a talent's skill can't be banished");
  assert.deepEqual(savedBans(undefined), []);
});

test("automatic cards: focused first, then empty slots, then the rarest", () => {
  const cards = [{ id: "a", rarity: 1 }, { id: "b", rarity: 3 }, { id: "c", rarity: 0, isNew: true }], none = new Set();
  assert.equal(pickLevelCard(cards, new Set(["a"])).id, "a");
  assert.equal(pickLevelCard(cards, none).id, "c");
  assert.equal(pickLevelCard(cards.slice(0, 2), none).id, "b");
  const same = [{ id: "a", rarity: 2 }, { id: "b", rarity: 2 }];
  assert.deepEqual([0, .99].map(n => pickLevelCard(same, none, () => n).id), ["a", "b"]);
  assert.equal(pickLevelCard([{ id: "potion" }], none).id, "potion");
});
