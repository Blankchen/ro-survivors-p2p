import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { convert, merge, readForeign } from "../ro-survivors-frontend-2026-12-02/extensions/content/import/foreign.js";
import { defineJob, registerJob, thirdState } from "../ro-survivors-frontend-2026-12-02/extensions/content/jobs/state.js";

const data = JSON.parse(readFileSync(new URL("../ro-survivors-frontend-2026-12-02/extensions/content/data/jobs.json", import.meta.url), "utf8"));
for (const id of ["rune_knight", "kagerou"]) {
  registerJob(Object.assign(defineJob(id, data.jobs[id], data.layout), { ready: true }));
}
const ranks = { swordsman: 1, ninja: 1, knight: 2, mage: 1 };
const rules = {
  gear: { 1101: {}, 1110: {}, 2301: {} }, cards: { 4001: {}, 4002: {} }, aliases: { 1111: 1110 }, monsterAliases: { hatii: "garm" },
  sockets: (id, quality) => id === 2301 ? 0 : quality, maxQuality: 5, maxLevel: 99, maxTier: 9, maxCharacters: 3,
  isJob: id => id in ranks, rank: id => ranks[id], base: id => id === "knight" ? "swordsman" : undefined, jobCap: () => 50,
  talent: id => /^(swordsman|knight)\./.test(id), fits: (_, id, slot) => slot === (id === 2301 ? "armor" : "weapon"),
  isPet: id => id === "poring", isMaterial: id => id === "984", isStage: id => id === "prt_fild", fixLook: (_, look) => look,
};
const root = "rune_knight.0.s1";
const hero = (id, more) => ({ id, name: "測試" + id, job: "swordsman", slot: 0, level: 99, jobLevel: 40, levelRules: 5, look: { gender: "m", hair: 1, hairColor: 0, cloth: 0 }, record: { totalKills: 9 }, stats: { str: 50 }, talents: {}, equipped: {}, ...more });
const doc = {
  "characters.v1": JSON.stringify([
    hero("a", { promotion: "rune_knight", jobLvOf: "rune_knight", specs: { knight: 1 }, talents: { "swordsman.0.x": 2, "knight.1.y": 3, [root]: 1 }, equipped: { weapon: "w1", armor: "gone" }, mvpsDefeated: ["hatii"], stagesCleared: ["prt_fild", "bd9"] }),
    hero("b", { promotion: "knight", spec: 2 }),
    hero("c", { job: "ninja", promotion: "kagerou_rank3" }),
    hero("d", { job: "unknown" }),
  ]),
  "account.v1": JSON.stringify({
    inventory: [
      { uid: "w1", itemId: 1111, cards: [1004001, 4999, 4002], quality: 1, refine: 12, star: 4, affixes: [{ stat: "str", value: 3 }] },
      { uid: "u", itemId: 999999, cards: [] }, { uid: "s", itemId: 2301, cards: [], owner: "b" },
    ],
    cards: { 4001: 2, 1004001: 1, 4999: 5 }, kafra: 100, materials: { 984: 7, 77777: 1 }, unlocks: ["perk"],
  }),
  "pets.v1": JSON.stringify({ pets: { poring: { intimacy: 900, at: 1 }, alien: { intimacy: 1 } } }),
};
const text = JSON.stringify({ rev: 8, doc });

test("reads server responses, exported files and copied storage alike", () => {
  const expected = readForeign(text);
  const prefixed = Object.fromEntries(Object.entries(doc).map(([k, v]) => ["ro-survivors." + k, JSON.parse(v)]));
  assert.deepEqual(readForeign(JSON.stringify({ format: "ro-survivors-save", version: 1, data: prefixed })), expected);
  assert.deepEqual(readForeign(JSON.stringify(doc)), expected);
  for (const bad of ["", "[]", "{}", '{"doc":{"characters.v1":"5"}}', '{"doc":{"characters.v1":"[{\\"__proto__\\":{}}]"}}']) assert.throws(() => readForeign(bad));
});

test("converts jobs, gear, lap cards and reports what is missing", () => {
  const out = convert(readForeign(text), rules), [a, b, c] = out.characters;
  assert.equal(out.characters.length, 3);
  assert.deepEqual([a.job, a.promotion, a.advancedJob, a.jobLevel, a.spec], ["knight", "knight", "lord_knight", 50, 1]);
  assert.equal(thirdState(a).level, 40);
  assert.equal(thirdState(a).talents[root], 1);
  assert.deepEqual(a.talents, { "swordsman.0.x": 2, "knight.1.y": 3 });
  assert.deepEqual([a.equipped, a.mvpsDefeated, a.stagesCleared], [{ weapon: "x_w1" }, ["garm"], ["prt_fild"]]);
  assert.deepEqual([b.job, b.jobLevel, b.spec, b.thirdJob], ["knight", 40, 2, undefined]);
  assert.deepEqual([c.job, c.thirdJob.id], ["ninja", "kagerou"]);
  assert.deepEqual(out.inventory[0], { uid: "x_w1", itemId: 1110, cards: [4001, null, 4002], quality: 1, holes: 2, refine: 10, star: 4, affixes: [{ stat: "str", value: 3 }] });
  assert.equal(out.inventory[1].owner, "x_b");
  assert.deepEqual([out.cards, out.materials, Object.keys(out.pets)], [{ 4001: 3 }, { 984: 7 }, ["poring"]]);
  assert.deepEqual(out.skipped, { characters: 1, gear: 1, cards: 5 });
});

test("merging keeps current progress and a second import adds only the difference", () => {
  const C = "ro-survivors.characters.v1", A = "ro-survivors.account.v1", P = "ro-survivors.pets.v1";
  const current = { [C]: [{ ...hero("mine"), name: "測試a", slot: 1 }], [A]: { inventory: [{ uid: "m", itemId: 1101, cards: [] }], cards: { 4001: 1 }, kafra: 5, materials: { medal: 3 }, unlocks: ["trial:x"], dust: 4 }, [P]: { pets: { poring: { intimacy: 1000 } } }, "ro-survivors.run.v1.mine": { v: 1 } };
  const before = structuredClone(current), incoming = convert(readForeign(text), rules);
  const once = merge(current, incoming, new Set(["x_a"]), 3);
  assert.deepEqual(current, before);
  assert.deepEqual(once[C].map(c => [c.id, c.name, c.slot]), [["mine", "測試a", 1], ["x_a", "測試a_2", 0]]);
  assert.deepEqual(once[A].inventory.map(i => i.uid), ["m", "x_w1"], "gear bound to a character left behind stays out");
  assert.deepEqual([once[A].cards, once[A].kafra, once[A].materials, once[A].dust], [{ 4001: 4 }, 105, { medal: 3, 984: 7 }, 4]);
  assert.equal(once[P].pets.poring.intimacy, 1000);
  assert.ok(once["ro-survivors.run.v1.mine"] && once[A].unlocks.includes("trial:x"));
  once[A].cards[4001] = 0;
  incoming.cards[4001] = 5;
  const twice = merge(once, incoming, new Set(["x_a"]), 3);
  assert.deepEqual([twice[A].cards[4001], twice[A].kafra, twice[A].inventory.length, twice[C].length], [2, 105, 2, 2]);
  assert.equal(twice[A].unlocks.filter(id => id.startsWith("import:")).length, 1);
  assert.throws(() => merge(once, incoming, new Set(["x_b", "x_c"]), 3));
});
