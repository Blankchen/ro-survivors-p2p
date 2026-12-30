// 舊存檔換成大星盤：每個職業、每一轉都點得滿；舊資料一個字都不動、刪掉 board 就還原；改壞的存檔不出錯；決鬥固定 32 點。
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const at = name => import(`../ro-survivors-frontend-2026-12-02/extensions/content/${name}`);
const S = await at("jobs/state.js"), V = await at("board/save.js"), { boardGraph, boardList, pointsAt } = await at("board/board.js"), { TREES } = await at("tree/data.js"), { pathKit } = await at("tree/wheel.js");
const data = JSON.parse(readFileSync(new URL("../ro-survivors-frontend-2026-12-02/extensions/content/data/jobs.json", import.meta.url), "utf8"));
for (const id of Object.keys(TREES)) S.registerJob(S.defineJob(id, data.jobs[id], data.layout, (await at(`jobs/${id}.js`)).default));
const third = (id, more) => ({ job: S.thirdDefs.get(id).from[0], level: 99, jobLevel: 100, talents: { "sw.a": 3 }, equipped: { weapon: "u1" }, cards: { 4001: 2 }, stagesCleared: ["a"], runSkills: ["bash", "nope"], starChart: { v: 1, nodes: ["swordsman.a1"], main: "bash", jewels: { "swordsman.o": "moon" } }, thirdJob: { id, level: 70, exp: 5, talents: { x: 1 }, ascend: ["cross"], tree: { v: 1, on: true, nodes: [], ...more } } });
const FIRST = Object.keys(V.LINES), SECOND = ["knight", "crusader", "blacksmith", "alchemist", "assassin", "rogue", "hunter", "bard", "wizard", "sage", "priest", "monk", "star_gladiator", "soul_linker"];
const strip = c => { const { board, autoBuild, ...rest } = c; return JSON.stringify(rest); };

test("三轉：每個職業每條流派都換成同一條、點滿、舊資料原封不動、可以還原", () => {
  for (const id of Object.keys(TREES)) for (const { key } of TREES[id].routes) {
    const c = third(id, { style: { path: key, nodes: [], kit: pathKit(id, key).map(k => k.join(".")) } }), before = strip(c);
    assert.ok(S.openBoard(c), id); assert.equal(strip(c), before); assert.equal(c.board.news, true); assert.equal(c.board.path, key);
    const s = S.treeState(c); assert.equal(s.points, 50); assert.equal(s.left, 0); assert.ok(s.kit.length >= 5, `${id} ${key} ${s.kit.length}`);
    assert.equal(S.openBoard(c), false, "只換一次"); assert.ok(S.boardSeen(c) && !S.boardSeen(c));
    delete c.board; delete c.autoBuild; assert.equal(strip(c), before);
  }
});
test("一轉與二轉：照等級點滿，帶的招都學得到，沒玩過的新角色不通知", () => {
  for (const [tier, list, top] of [[1, FIRST, 50], [2, SECOND, 100]]) for (const job of list) for (const jobLevel of [1, Math.ceil(top / 2), top]) {
    const c = { job, level: 50, jobLevel, runSkills: ["bash"], talents: {} }; assert.ok(S.openBoard(c), job); const s = S.treeState(c);
    assert.equal(s.points, pointsAt(tier, jobLevel)); assert.equal(s.left, 0); assert.ok(s.kit.length && s.kit.every(([skill]) => V.knows(s.line, skill)), `${job} ${jobLevel}`);
  }
  const fresh = { job: "swordsman", level: 1, jobLevel: 1, talents: {} }; S.openBoard(fresh); assert.equal(fresh.board.news, undefined);
});
test("升級自動往下點、轉職換成新職業最像的路線、自選的招留著", () => {
  const c = { job: "thief", level: 50, jobLevel: 10, talents: {} }; S.openBoard(c); const early = boardList(S.chartState(c)); c.jobLevel = 50; assert.ok(S.chartState(c).left > 0); assert.ok(S.growBoard(c)); assert.equal(S.chartState(c).left, 0); assert.deepEqual(boardList(S.chartState(c)).slice(0, early.length), early);
  const own = S.treeState(c).kit.slice(0, 2); S.setKit(c, own); c.job = "assassin"; c.jobLevel = 100; S.growBoard(c); const s = S.treeState(c); assert.equal(s.spent, 32); assert.deepEqual(s.kit.slice(0, 2), own); assert.equal(s.kit.length, V.SLOTS[2]);
});
test("存檔被改壞只留合法的，不出錯", () => {
  for (const board of [null, 5, "x", [], {}, { nodes: null }, { nodes: ["nope", 3, null, "crit.K"] }, { nodes: ["crit.1"], path: "zzz", kit: ["nope.a", 5], jewels: "x", start: "zzz" }]) {
    const c = third("guillotine_cross"); c.board = board; const s = S.treeState(c); assert.ok(s && s.spent <= 50 && s.kit.length, JSON.stringify(board));
  }
});
test("決鬥固定 32 點、沒有基石與外圈；對戰與公會戰的固定配置不用星盤", () => {
  const { nodes } = boardGraph();
  for (const id of Object.keys(TREES)) { const c = third(id); S.openBoard(c); const s = S.treeState({ ...c, pvpPets: {} }); assert.equal(s.spent, 32, id); assert.equal(s.kit.length, S.treeState(c).kit.length); for (const star of boardList(s.wheel)) assert.ok(nodes.get(star).type !== "key" && nodes.get(star).ring < 3, star); }
  const low = { job: "thief", level: 9, jobLevel: 3, talents: {}, pvpPets: {} }; assert.equal(S.treeState(low).spent, 32);
  assert.equal(S.treeState({ ...third("sura"), pvpWeapon: 1 }), null); assert.equal(S.treeState({ ...third("sura"), warTalentIds: [] }), null);
});
