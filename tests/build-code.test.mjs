import assert from "node:assert/strict";
import test from "node:test";
import { cleanBuild, decodeBuild, describeBuild, encodeBuild, restoreBuild, snapshotBuild } from "../ro-survivors-frontend-2026-12-02/extensions/content/build-code.js";
import { configure } from "../ro-survivors-frontend-2026-12-02/extensions/content/star/chart.js";

const zh = (en, text) => text;
configure({ chain: job => [job], rank: () => 1, materials: () => ({ star_jewel_bright: 1 }), bosses: [], advanced: () => false, awakens: () => false, openAll: () => true });
const nodes = ["swordsman.a1", "swordsman.a2", "swordsman.n1"];
const hero = () => ({ job: "swordsman", jobLevel: 50, starChart: { v: 1, nodes: [...nodes], main: "bash", supports: ["swift"], cards: {}, jewels: {} }, runSkills: ["bash", "magnum"], runBans: ["endure"], runAuto: false });
const data = c => ({ v: 1, j: c.job, s: [50, 40, 30, 1, 20, 10], t: { "sw.a": 5 }, sp: 1, e: { weapon: ["uid-1", 1139] }, d: 3, p: "poring", w: { x: 1 }, k: snapshotBuild(c) });

test("存下整套流派再換回來一模一樣", () => {
  const source = hero(), saved = snapshotBuild(source), other = { job: "swordsman", jobLevel: 50, runSkills: ["x"] };
  source.starChart.nodes.pop();
  assert.deepEqual(saved.star.nodes, nodes, "存的是複本");
  assert.deepEqual(restoreBuild(other, saved, zh), []);
  assert.deepEqual(snapshotBuild(other), snapshotBuild(hero()));
  assert.deepEqual(restoreBuild(other, {}, zh), []);
  assert.deepEqual(snapshotBuild(other), {}, "空的流派會清掉");
});
test("舊的預設組合沒有流派資料，不動星盤", () => {
  const c = hero();
  assert.deepEqual(restoreBuild(c, undefined, zh), []);
  assert.deepEqual(c, hero());
});
test("放不進去的部分會說明", () => {
  const c = { job: "swordsman", jobLevel: 50 }, build = snapshotBuild(hero());
  build.star.nodes = ["mage.k1"];
  build.third = { id: "rune_knight", talents: { a: 1 }, ascend: [] };
  const notes = restoreBuild(c, build, zh).join();
  assert.match(notes, /三轉職業不同/); assert.match(notes, /1 點沒點亮/);
});
test("代碼來回一致，不帶裝備編號、寵物與外觀", async () => {
  const code = await encodeBuild(data(hero())), back = await decodeBuild(` ${code.slice(0, 20)}\n${code.slice(20)} `);
  assert.match(code, /^ROB1\.[\w-]+$/);
  assert.deepEqual(back, { v: 1, j: "swordsman", s: [50, 40, 30, 1, 20, 10], t: { "sw.a": 5 }, sp: 1, g: { weapon: 1139 }, k: snapshotBuild(hero()) });
  assert.deepEqual(await decodeBuild(await encodeBuild(back)), back, "貼進來的代碼可以再分享");
});
test("壞掉或惡意的代碼不收", async () => {
  const code = await encodeBuild(data(hero()));
  for (const bad of ["", "hello", "ROB1.", "ROB1.%%%", code.slice(0, -12), "ROB1." + "A".repeat(30000)]) assert.equal(await decodeBuild(bad), null);
  const bomb = await encodeBuild({ ...data(hero()), k: { x: "0".repeat(5e6) } }).catch(() => null);
  assert.equal(bomb && await decodeBuild(bomb), null);
  const evil = cleanBuild(JSON.parse('{"v":1,"j":"swordsman","s":[1,1,1,1,1,1],"t":{"__proto__":5,"<img>":1,"ok":2},"g":{"weapon":"<b>"},"k":{"star":{"main":"<img src=x>","nodes":["<a>",3,"swordsman.a1"]},"skills":"bash"}}'));
  assert.deepEqual(evil.t, { ok: 2 }); assert.deepEqual(evil.g, {}); assert.equal(evil.k.star.main, undefined); assert.deepEqual(evil.k.star.nodes, ["swordsman.a1"]); assert.equal(evil.k.skills, undefined);
  assert.equal(cleanBuild({ v: 1, j: "swordsman", s: ["<b>", 1, 1, 1, 1, 1] }), null);
});
test("摘要寫出主修、星盤與輔助", () => {
  assert.equal(describeBuild(snapshotBuild(hero()), zh, id => id), "主修 bash · 星盤 3 · 輔助 快速施放");
  assert.equal(describeBuild(undefined, zh, id => id), "");
});
