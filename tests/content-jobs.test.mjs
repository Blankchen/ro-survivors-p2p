import { strict as assert } from "node:assert";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import * as jobs from "../ro-survivors-frontend-2026-12-02/extensions/content/jobs/state.js";
import { describeNode, EFFECT_KINDS } from "../ro-survivors-frontend-2026-12-02/extensions/content/jobs/effects.js";

const content = new URL("../ro-survivors-frontend-2026-12-02/extensions/content/", import.meta.url);
const data = JSON.parse(await readFile(new URL("data/jobs.json", content), "utf8"));
const kinds = new Set(["learn", ...Object.values(EFFECT_KINDS).flatMap(Object.keys)]);
const ready = [];
for (const [id, job] of Object.entries(data.jobs)) {
  const module = (await import(new URL(`jobs/${id}.js`, content))).default;
  if (!module.skills) continue;
  const def = jobs.defineJob(id, job, data.layout, module);
  jobs.registerJob(def);
  ready.push(def);
}
const adapter = { cap: c => c.advancedJob ? 100 : 50, stageName: id => id };
const knight = () => ({ job: "knight", advancedJob: "lord_knight", look: { gender: "m" }, jobLevel: 100, stagesCleared: ["geffen_dungeon"] });
const rune = jobs.thirdDefs.get("rune_knight");
const node = (branch, key) => jobs.thirdNode(`rune_knight.${branch}.${key}`);

test("every third job in the data has a file and known talent kinds", async () => {
  const files = await readdir(new URL("jobs/", content));
  for (const [id, job] of Object.entries(data.jobs)) {
    assert.ok(files.includes(`${id}.js`), id);
    assert.equal(job.branches.length, id === "super_novice" ? 1 : 3);
    for (const branch of job.branches) for (const [key, , , rank, kind] of branch.nodes) {
      assert.ok(kinds.has(kind), `${id} ${key} ${kind}`);
      assert.ok(data.layout[key] && rank > 0);
    }
  }
});

test("finished jobs: every talent works, is named in Chinese and has a description", () => {
  for (const def of ready) {
    assert.deepEqual(jobs.idleNodes(def), []);
    for (const n of def.nodes) {
      assert.match(n.zh, /[一-鿿]/, n.id);
      for (const text of [(en, zh) => zh, en => en]) assert.doesNotMatch(describeNode(n, n.maxRank, text), /undefined|NaN/);
    }
    for (const s of def.skills.values()) for (const key of ["type", "tags", "cooldown", "sound", "color", "text", "cast", "range"]) assert.notEqual(s[key], undefined, `${s.id} ${key}`);
  }
});

const rules = { level: 99, cap: c => c.advancedJob ? 100 : 50, promotions: job => job === "swordsman" ? ["knight", "crusader"] : [] };

test("a third job starts at full level and only fits its own second job", () => {
  assert.equal(jobs.changeToThird({ ...knight(), job: "wizard" }, rune), false);
  const c = knight();
  assert.equal(jobs.changeToThird(c, rune), true);
  assert.deepEqual([jobs.thirdState(c).level, jobs.thirdState(c).points], [jobs.LEVEL_CAP, jobs.LEVEL_CAP]);
  assert.equal(jobs.changeToThird(c, rune), false);
});

test("old characters are raised to full level and lose nothing", () => {
  const old = { job: "knight", look: { gender: "m" }, level: 34, exp: 500, jobLevel: 21, jobExp: 9, talents: { a: 3 }, stagesCleared: ["prt_castle"], cards: { 4001: 2 }, equipped: { weapon: "w" } };
  const c = jobs.maxOut(structuredClone(old), rules);
  assert.deepEqual([c.level, c.exp, c.jobLevel, c.jobExp, c.advancedJob, c.thirdJob.id], [99, 0, 100, 0, "lord_knight", "rune_knight"]);
  for (const key of ["job", "talents", "stagesCleared", "cards", "equipped"]) assert.deepEqual(c[key], old[key], key);
  assert.deepEqual(jobs.maxOut(structuredClone(c), rules), c, "again changes nothing");
  // 還沒選二轉的角色只補等級，職業留給玩家選。
  const novice = jobs.maxOut({ job: "swordsman", level: 3 }, rules);
  assert.deepEqual([novice.level, novice.jobLevel, novice.thirdJob], [99, 50, undefined]);
  assert.deepEqual(jobs.thirdChoices(novice, rules.promotions).map(d => d.id), ["rune_knight", "royal_guard", "super_novice"]);
});

test("talents mix across the trees, follow rows, requirements and exclusive paths, and can be reset", () => {
  const c = knight();
  jobs.changeToThird(c, rune);
  assert.equal(jobs.addTalent(c, node(0, "s1a1"), 1), false, "row closed");
  jobs.addTalent(c, node(0, "s1"), 1);
  for (let i = 0; i < 5; i++) jobs.addTalent(c, node(0, "p0"), 1);
  assert.equal(jobs.addTalent(c, node(0, "s1a1"), 1), true);
  assert.equal(jobs.addTalent(c, node(0, "s1b1"), 1), false, "other path");
  assert.equal(jobs.addTalent(c, node(0, "s1"), -1), false, "still needed");
  assert.equal(jobs.addTalent(c, node(1, "s1a1"), 1), false, "points in one tree do not open rows of another");
  assert.equal(jobs.addTalent(c, node(1, "s1"), 1), true, "another tree");
  assert.equal(jobs.addTalent(c, node(2, "s1"), 1), true, "and the third one");
  const { talents } = c.thirdJob;
  assert.deepEqual(jobs.thirdState(JSON.parse(JSON.stringify(c))).talents, talents);
  assert.equal(jobs.addTalent(c, node(1, "s1"), -1), true);
  for (const branch of [0, 1, 2]) jobs.recommend(c, branch);
  assert.equal(jobs.thirdState(c).spent, jobs.LEVEL_CAP, "the total never exceeds the cap");
  assert.equal(jobs.thirdState(c).points, 0);
  jobs.resetTalents(c);
  assert.equal(jobs.thirdState(c).points, jobs.LEVEL_CAP);
});

test("edited saves keep only legal points and old saves are untouched", () => {
  const c = { ...knight(), thirdJob: { id: "rune_knight", level: 9999, exp: -4, spec: 0,
    talents: { "rune_knight.0.s1bf": 1, "rune_knight.0.p0": 99, "rune_knight.1.p0": 5, "rune_knight.1.s2bf": 1, "x": 3 } } };
  const state = jobs.thirdState(c);
  assert.equal(state.level, jobs.LEVEL_CAP);
  assert.deepEqual(state.talents, { "rune_knight.0.p0": node(0, "p0").maxRank, "rune_knight.1.p0": Math.min(5, node(1, "p0").maxRank) });
  assert.equal(jobs.thirdState(knight()), null);
  assert.equal(jobs.thirdState({ ...knight(), thirdJob: { id: "nope" } }), null);
  assert.equal(jobs.thirdState({ ...c, job: "wizard" }), null);
});
