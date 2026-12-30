// 配置存檔與分享碼：大星盤的星點、路線、招式、珠寶；改版前的組合換成最像的路線；壞代碼不收。
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
const at = name => import(`../ro-survivors-frontend-2026-12-02/extensions/content/${name}`);
const { cleanBuild, decodeBuild, describeBuild, encodeBuild, restoreBuild, snapshotBuild } = await at("build-code.js"), S = await at("jobs/state.js"), N = await at("star/jewels.js"), J = await at("board/jewels.js"), { boardList } = await at("board/board.js"), { TREES } = await at("tree/data.js");
const jobs = JSON.parse(readFileSync(new URL("../ro-survivors-frontend-2026-12-02/extensions/content/data/jobs.json", import.meta.url), "utf8"));
for (const id of Object.keys(TREES)) S.registerJob(S.defineJob(id, jobs.jobs[id], jobs.layout, (await at(`jobs/${id}.js`)).default));
N.configureJewels(() => Object.fromEntries(N.JEWELS.map(j => [`star_jewel_${j.id}`, 1])));
const zh = (en, text) => text, name = id => id, blank = (id = "rune_knight", job = "knight") => ({ job, level: 99, jobLevel: 100, thirdJob: { id, level: 70, exp: 0, talents: {} } });
const hero = () => { const c = blank(); S.setPath(c, "spear"); S.setKit(c, S.treeState(c).kit.slice(0, 4)); J.fitJewels(c, true); return c; };
const data = c => ({ v: 1, j: c.job, s: [50, 40, 30, 1, 20, 10], t: { "sw.a": 5 }, sp: 1, e: { weapon: ["uid-1", 1139] }, d: 3, p: "poring", w: { x: 1 }, k: snapshotBuild(c) });

test("存下整套再換回來一模一樣；空的不動", () => {
  const source = hero(), saved = snapshotBuild(source), other = blank(); S.setPath(source, "wind");
  assert.equal(saved.board.path, "spear", "存的是複本"); assert.deepEqual(restoreBuild(other, saved, zh), []); assert.deepEqual(snapshotBuild(other), saved);
  assert.deepEqual(restoreBuild(other, undefined, zh), []); assert.deepEqual(snapshotBuild(other), saved);
});
test("放不進去的部分會說明", () => {
  const c = blank("royal_guard", "crusader"); c.thirdJob.level = 1; const notes = restoreBuild(c, snapshotBuild(hero()), zh).join();
  assert.match(notes, /三轉職業不同/); assert.match(notes, /點沒點亮/); assert.equal(c.thirdJob.id, "royal_guard");
});
test("改版前的組合換成最像的推薦路線並說明，舊存檔的欄位不動", () => {
  for (const third of [{ id: "rune_knight", talents: {}, ascend: [], tree: [], path: "wind", kit: ["third_wind_cutter.b"] }]) {
    const c = blank(); c.starChart = { v: 1, nodes: ["swordsman.a1"], main: "bash" }; c.runSkills = ["bash"]; const before = JSON.stringify([c.starChart, c.runSkills]);
    assert.match(restoreBuild(c, { third }, zh).join(), /改版前的組合.*風刃/); assert.equal(S.chartState(c).path, "wind"); assert.equal(S.chartState(c).left, 0); assert.equal(JSON.stringify([c.starChart, c.runSkills]), before);
  }
  const c = { job: "swordsman", level: 50, jobLevel: 50 }; assert.match(restoreBuild(c, { star: { v: 1, nodes: [], main: "bash" }, skills: ["bash", "magnum"] }, zh).join(), /改版前的組合/); assert.equal(S.chartState(c).spent, 12);
});
test("代碼來回一致，不帶裝備編號、寵物與外觀", async () => {
  const code = await encodeBuild(data(hero())), back = await decodeBuild(` ${code.slice(0, 20)}\n${code.slice(20)} `);
  assert.match(code, /^ROB1\.[\w-]+$/); assert.deepEqual(back, { v: 1, j: "knight", s: [50, 40, 30, 1, 20, 10], t: { "sw.a": 5 }, sp: 1, g: { weapon: 1139 }, k: snapshotBuild(hero()) });
  assert.deepEqual(await decodeBuild(await encodeBuild(back)), back, "貼進來的代碼可以再分享");
  const other = blank(); assert.deepEqual(restoreBuild(other, back.k, zh), []); assert.deepEqual(boardList(S.chartState(other)), boardList(S.chartState(hero())));
});
test("壞掉或惡意的代碼不收", async () => {
  const code = await encodeBuild(data(hero()));
  for (const bad of ["", "hello", "ROB1.", "ROB1.%%%", code.slice(0, -12), "ROB1." + "A".repeat(30000)]) assert.equal(await decodeBuild(bad), null);
  const bomb = await encodeBuild({ ...data(hero()), k: { x: "0".repeat(5e6) } }).catch(() => null); assert.equal(bomb && await decodeBuild(bomb), null);
  const evil = cleanBuild(JSON.parse('{"v":1,"j":"swordsman","s":[1,1,1,1,1,1],"t":{"__proto__":5,"<img>":1,"ok":2},"g":{"weapon":"<b>"},"k":{"star":{"main":"<img src=x>","nodes":["<a>",3,"swordsman.a1"]},"skills":"bash","board":{"id":"rune_knight","tier":"x","nodes":["<a>","crit.1",5],"path":"<b>","jewels":{"<x>":"focus","g.1":"<y>"},"start":"<z>"}}}'));
  assert.deepEqual(evil.t, { ok: 2 }); assert.deepEqual(evil.g, {}); assert.equal(evil.k.star.main, undefined); assert.deepEqual(evil.k.star.nodes, ["swordsman.a1"]); assert.equal(evil.k.skills, undefined);
  assert.deepEqual(evil.k.board, { id: "rune_knight", tier: 3, nodes: ["crit.1"], jewels: {} }); assert.equal(cleanBuild({ v: 1, j: "swordsman", s: ["<b>", 1, 1, 1, 1, 1] }), null);
  assert.equal(cleanBuild({ v: 1, j: "swordsman", s: [1, 1, 1, 1, 1, 1], k: { board: { id: "constructor", nodes: [] } } }).k.board, undefined);
});
test("摘要寫出路線與主題；改版前的寫出主修", () => {
  assert.match(describeBuild(snapshotBuild(hero()), zh, name), /^星盤 .+ · .+、.+/); assert.equal(describeBuild(undefined, zh, name), "");
  assert.equal(describeBuild({ star: { main: "bash" } }, zh, name), "改版前的組合 · bash");
});
