import { strict as assert } from "node:assert";
import { progress, canChangeJob, fullyOpen, STAGED_SINCE } from "../ro-survivors-frontend-2026-12-02/extensions/content/progress.js";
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

test("a job can scale its shared offensive talents without touching survival or skill talents", () => {
  const def = jobs.thirdDefs.get("kagerou"), raw = data.jobs.kagerou.branches[0].nodes;
  const value = key => def.nodes.find(n => n.id === `kagerou.0.${key}`).value, base = key => raw.find(n => n[0] === key)[5];
  assert.ok(Math.abs(value("p2") - base("p2") * 0.4) < 1e-9); // haste
  assert.equal(value("p8"), base("p8")); // hp
  assert.equal(value("s1a1"), base("s1a1"));
  assert.equal(node(0, "p0").value, data.jobs.rune_knight.branches[0].nodes.find(n => n[0] === "p0")[5]);
});

test("no story or stage is needed for the third job, and test mode also ignores the level", () => {
  const { openAll } = progress, fresh = change => ({ ...knight(), jobLevel: 1, stagesCleared: [], ...change });
  try {
    progress.openAll = true;
    assert.equal(jobs.changeToThird(fresh(), rune, adapter), true);
    assert.equal(jobs.changeToThird(fresh({ advancedJob: undefined }), rune, adapter), false, "the advanced second job still comes first");
    assert.equal(canChangeJob({ jobLevel: 1 }), true);
    progress.openAll = false;
    assert.equal(jobs.changeToThird(fresh(), rune, adapter), false);
    assert.equal(jobs.changeToThird(fresh({ jobLevel: 100 }), rune, adapter), true);
    assert.deepEqual([canChangeJob({ jobLevel: 49 }), canChangeJob({ jobLevel: 50 })], [false, true]);
  } finally { progress.openAll = openAll; }
});

test("live rules stage the jobs by level; heroes from before that keep everything open", () => {
  assert.deepEqual([progress.openAll, progress.gates, progress.openStages, progress.skipStory], [false, false, false, true]);
  assert.deepEqual([canChangeJob({ jobLevel: 49 }), canChangeJob({ jobLevel: 50 })], [false, true]);
  const born = createdAt => fullyOpen({ createdAt });
  assert.deepEqual([born(STAGED_SINCE), born(STAGED_SINCE - 1), born(0), born(undefined)], [false, true, true, true]);
});

test("changing job needs the capped second job and the stage when stories are played", t => {
  const saved = { ...progress };
  t.after(() => Object.assign(progress, saved));
  Object.assign(progress, { skipStory: false, openAll: false });
  for (const change of [{ jobLevel: 99 }, { stagesCleared: [] }, { advancedJob: undefined }, { job: "wizard" }]) {
    const c = { ...knight(), ...change };
    assert.equal(jobs.changeToThird(c, rune, adapter), false);
    assert.equal(c.thirdJob, undefined);
  }
  const c = knight();
  assert.equal(jobs.changeToThird(c, rune, adapter), true);
  assert.equal(jobs.thirdState(c).level, 1);
  assert.equal(c.job, "knight");
  assert.equal(jobs.changeToThird(c, rune, adapter), false);
});

test("characters that were already raised to full level keep it, and older specialization saves keep their points", () => {
  const full = { ...knight(), board: false, thirdJob: { id: "rune_knight", level: 70, talents: { "rune_knight.0.p0": 1 } } };
  assert.deepEqual([jobs.thirdState(full).level, jobs.thirdState(full).points], [70, 69]);
  const older = { ...knight(), board: false, thirdJob: { id: "rune_knight", level: 12, exp: 34, spec: 1, talents: { "rune_knight.1.p0": 2 } } };
  assert.deepEqual([jobs.thirdState(older).level, jobs.thirdState(older).exp, jobs.thirdState(older).spent], [12, 34, 2]);
  jobs.addTalent(older, node(0, "p0"), 1);
  assert.deepEqual([older.thirdJob.level, older.thirdJob.exp], [12, 34], "spending a point keeps level and progress");
});

test("talents mix across the trees, follow rows, requirements and exclusive paths, and can be reset", () => {
  const c = knight();
  jobs.changeToThird(c, rune, adapter);
  assert.equal(jobs.switchTree(c, false), true); // 新轉職預設用職業星盤，這裡測的是換回去的天賦
  c.thirdJob.level = jobs.LEVEL_CAP;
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
  const c = { ...knight(), board: false, thirdJob: { id: "rune_knight", level: 9999, exp: -4, spec: 0,
    talents: { "rune_knight.0.s1bf": 1, "rune_knight.0.p0": 99, "rune_knight.1.p0": 5, "rune_knight.1.s2bf": 1, "x": 3 } } };
  const state = jobs.thirdState(c);
  assert.equal(state.level, jobs.LEVEL_CAP);
  assert.deepEqual(state.talents, { "rune_knight.0.p0": node(0, "p0").maxRank, "rune_knight.1.p0": Math.min(5, node(1, "p0").maxRank) });
  assert.equal(jobs.thirdState(knight()), null);
  assert.equal(jobs.thirdState({ ...knight(), thirdJob: { id: "nope" } }), null);
  assert.equal(jobs.thirdState({ ...c, job: "wizard" }), null);
});

test("base experience grows with the monster level so levels follow the stages", () => {
  assert.equal(jobs.basePace(1), 1);
  assert.equal(jobs.basePace(10), 1, "the first stages are unchanged");
  for (let level = 20; level < 99; level++) assert.ok(jobs.basePace(level + 1) > jobs.basePace(level));
  // 一場約給「怪物等級 × 1200」的原始經驗：同級打一場升不到 3 級，也不會低於 0.5 級。
  const need = level => 30 * level * level * 1.07 ** level;
  for (let level = 20; level < 99; level++) { const gained = 1200 * level * jobs.basePace(level) / need(level); assert.ok(gained > 0.5 && gained < 3, `${level}: ${gained}`); }
});

test("job experience raises the third job up to its cap", () => {
  const c = knight();
  jobs.changeToThird(c, rune, adapter);
  assert.equal(jobs.gainThirdExp(c, 250, () => 100), 2);
  assert.equal(c.thirdJob.exp, 50);
  const slow = structuredClone(c), from = slow.thirdJob.level; jobs.gainThirdExp(slow, 1e4, () => 100, n => n < 6 ? 1 : .6 ** (n - 5)); assert.ok(slow.thirdJob.level - from >= 7 && slow.thirdJob.level - from <= 16, `${slow.thirdJob.level - from}`);
  jobs.gainThirdExp(c, 1e6, () => 100);
  assert.deepEqual([c.thirdJob.level, c.thirdJob.exp], [jobs.LEVEL_CAP, 0]);
});
