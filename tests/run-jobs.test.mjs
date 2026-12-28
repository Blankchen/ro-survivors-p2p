// 帶進場的招式：場外選的招、進場補滿、改版前的進度續玩。
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { readFileSync } from "node:fs";
const at = path => new URL("../ro-survivors-frontend-2026-12-02/extensions/content/" + path, import.meta.url);
const at2 = path => import(at(path));
const J = await import(at("run-jobs.js")), W = await import(at("tree/wheel.js")), { TREES } = await import(at("tree/data.js")), S = await import(at("jobs/state.js"));
const { battleSkills, endOf } = await import(at("tree/chart.js")), { snapshotBuild, restoreBuild, cleanBuild } = await import(at("build-code.js"));

const data = JSON.parse(readFileSync(at("data/jobs.json"), "utf8"));
S.registerJob(S.defineJob("warlock", data.jobs.warlock, data.layout, (await at2("jobs/warlock.js")).default));

const weapon = id => ({ id, rank: 1, rollUpgrade: () => ({}), applyUpgrade() { this.rank++; }, destroy() { this.gone = true; } });
const game = (lit, have, extra = {}) => { const g = { loadout: { lit }, basicAttack: "atk", weapons: [weapon("atk"), ...have.map(weapon)], slots: [...have], addWeapon(id) { g.weapons.push(weapon(id)); g.slots.push(id); }, recomputeStats() { g.again = true; }, ...extra }; return g; };
const have = g => g.weapons.slice(1).map(w => w.id);

test("每條流派都配滿、每招都有打法，存檔格式來回不變", () => {
  for (const id of Object.keys(W.WHEELS)) for (const { key } of TREES[id].routes) {
    const kit = W.pathKit(id, key); assert.equal(kit.length, W.KIT_SIZE, `${id}/${key}`); assert.ok(kit.every(row => /^[ab]$/.test(row[1])), `${id}/${key}`);
    assert.deepEqual(W.unpackKit(id, W.packKit(kit)), kit);
  }
  assert.deepEqual(W.unpackKit("warlock", ["nope.a", 5, "third_comet", null]), []); assert.deepEqual(W.unpackKit("warlock", undefined), []);
});
test("星盤頁換招：存起來、星星不動、換流派才換成那條的招、分享碼帶得走", () => {
  const id = "warlock", hero = { job: "wizard", level: 99, jobLevel: 100, talents: {}, thirdJob: { id, level: 70, exp: 0, talents: {}, tree: { v: 1, on: true, nodes: [], style: { nodes: W.wheelNodes(id, "comet", 70), path: "comet" } } } };
  const state = () => S.treeState(hero), lit = () => battleSkills(state()), stars = JSON.stringify(hero.thirdJob.tree.style.nodes.toSorted());
  assert.deepEqual(state().kit, W.pathKit(id, "comet"));
  const other = TREES[id].skills.map(row => row[2]).find(skill => !lit().includes(skill)), kit = [...state().kit.slice(1), [other, "b"]];
  assert.equal(S.setKit(hero, []), false); assert.equal(S.setKit(hero, [...kit, ["x", "a"]]), false); assert.equal(S.setKit(hero, kit), true);
  assert.ok(lit().includes(other)); assert.equal(lit().length, W.KIT_SIZE); assert.equal(endOf(state(), other), "b"); assert.equal(JSON.stringify(hero.thirdJob.tree.style.nodes.toSorted()), stars);
  S.dropStar(hero, [...S.chartState(hero).owned].at(-1)); assert.ok(lit().includes(other), "改星星不影響帶的招");
  const saved = JSON.parse(JSON.stringify(snapshotBuild(hero))); S.setStars(hero, W.wheelNodes(id, "frost", 70), "frost"); assert.deepEqual(state().kit, W.pathKit(id, "frost"));
  restoreBuild(hero, saved, (en, zh) => zh); assert.ok(lit().includes(other)); assert.equal(state().wheel.path, "comet");
  const code = cleanBuild({ v: 1, j: "mage", s: [1, 1, 1, 1, 1, 1], t: {}, g: {}, k: saved }); assert.deepEqual(code.k.third.kit, saved.third.kit);
});
test("沒有星盤的職業進場就帶滿：自己選的、推薦的、會攻擊的，用不了的不補", () => {
  const plan = { pool: ["a", "b", "buff", "c", "bow"], equipped: ["c"], max: 4 }, parts = { recommended: ["b", "gone"], attack: id => id !== "buff", tier: id => id === "a" ? 1 : 2, usable: id => id !== "bow" };
  assert.deepEqual(J.fullStart(plan, parts), ["c", "b", "a", "buff"]); assert.deepEqual(J.fullStart({ ...plan, max: 2 }, parts), ["c", "b"]);
  assert.deepEqual(J.fullStart({ ...plan, lit: true, equipped: ["a"] }, parts), ["a"]);
});
test("改版前的進度續玩：少的補上並跟上強化，多的換掉；別的模式不動", () => {
  const g = game(["a", "b"], ["a", "old"]); g.weapons[1].rank = 7; g.weapons[2].rank = 4; const old = g.weapons[2]; J.resumeRun(g);
  assert.deepEqual(have(g), ["a", "b"]); assert.deepEqual(g.slots, ["a", "b"]); assert.equal(g.weapons[2].rank, 6); assert.ok(old.gone && g.again); assert.equal(J.runSlots(g), 2);
  const same = game(["a"], ["a"]); J.resumeRun(same); assert.ok(!same.again); const free = game(undefined, ["x"]); J.resumeRun(free); assert.deepEqual(have(free), ["x"]); assert.deepEqual(J.ownSkills(free), ["x"]);
  for (const mode of ["pvp", "guildWar", "endless", "wbRun", "raid", "isStory", "isSkillTest"]) { const g = game(["a", "b"], ["a"], { [mode]: {} }); J.resumeRun(g); assert.deepEqual(have(g), ["a"], mode); }
});
