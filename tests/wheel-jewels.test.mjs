// 天賦星盤的珠寶：開放條件、上限、每種的作用、存檔與流派代碼保留、自動嵌、對戰不生效；事蹟的場內選項。
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const at = name => import(`../ro-survivors-frontend-2026-12-02/extensions/content/${name}`);
const S = await at("jobs/state.js"), W = await at("tree/wheel.js"), J = await at("tree/wheel-jewels.js"), { JEWELS } = await at("star/jewels.js"), { TREES } = await at("tree/data.js"), chart = await at("star/chart.js"), B = await at("build-code.js"), P = await at("run-perks.js"), { give } = await at("tree/styles.js");
const data = JSON.parse(readFileSync(new URL("../ro-survivors-frontend-2026-12-02/extensions/content/data/jobs.json", import.meta.url), "utf8"));
for (const id of Object.keys(TREES)) S.registerJob(S.defineJob(id, data.jobs[id], data.layout, (await at(`jobs/${id}.js`)).default));
let materials = {}; const stock = n => { materials = Object.fromEntries(JEWELS.map(j => [`star_jewel_${j.id}`, n])); };
chart.configure({ styled: S.treeOn, materials: () => materials });
const zh = (en, tw) => tw, ID = "guillotine_cross";
const hero = () => { const c = { job: "assassin", level: 99, jobLevel: 100, talents: {}, thirdJob: { id: ID, level: 70, exp: 0, talents: {}, tree: { v: 1, on: true, nodes: [] } } }; S.setStars(c, W.wheelNodes(ID, "blade", 70), "blade"); return c; };
const total = (c, rows = J.wornJewels(c)) => { const s = new Proxy({ ext: {} }, { get: (o, k) => o[k] ?? 0 }); for (const p of J.wheelParts(S.chartState(c), rows)) give(s, p); return s; };
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);

test("分支點到第一顆大星才能嵌，最多三顆、同一種只在一條分支", () => {
  stock(1); const c = hero(), [a, b] = J.openArms(S.chartState(c)), shut = S.chartState(c).graph.arms.find(tag => !J.openArms(S.chartState(c)).includes(tag));
  assert.ok(a && b); if (shut) assert.equal(J.setWheelJewel(c, shut, "focus"), false);
  assert.equal(J.setWheelJewel(c, a, "nope"), false); assert.equal(J.setWheelJewel(c, a, "focus"), true); assert.deepEqual(J.wornJewels(c), [{ tag: a, id: "focus", rank: 1 }]);
  J.setWheelJewel(c, b, "focus"); assert.deepEqual(J.wornJewels(c).map(r => r.tag), [b]);
  J.setWheelJewel(c, b, "stone"); assert.deepEqual(J.wornJewels(c).map(r => r.id), ["stone"]); assert.equal(J.setWheelJewel(c, b, null), true); assert.deepEqual(J.wornJewels(c), []);
  materials = {}; assert.equal(J.setWheelJewel(c, a, "focus"), false);
  stock(1); c.thirdJob.tree.jewels = Object.fromEntries(S.chartState(c).graph.arms.map((tag, i) => [tag, JEWELS[i].id])); assert.ok(J.wornJewels(c).length <= J.JEWEL_SLOTS);
});
test("每一種都有作用與說明，階級越高越強；沒嵌時和原本一樣", () => {
  stock(6); const c = hero(), wheel = S.chartState(c), [tag] = J.openArms(wheel), part = J.openArms(wheel).find(arm => !wheel.owned.has(`${arm}.k`)), plain = new Proxy({ ext: {} }, { get: (o, k) => o[k] ?? 0 });
  for (const gain of W.wheelGains(wheel)) give(plain, gain); assert.deepEqual({ ...total(c, []) }, { ...plain });
  for (const { id } of JEWELS) {
    const kinds = [1, 2, 3].map(rank => JSON.stringify(total(c, [{ tag: id === "void" ? part : tag, id, rank }])));
    assert.equal(new Set([JSON.stringify(total(c, [])), ...kinds]).size, 4, id); assert.equal(new Set([1, 2, 3].map(rank => J.jewelLine(id, rank, zh))).size, 3, id);
    for (const text of [zh, en => en]) assert.ok(!/undefined|NaN/.test(J.jewelLine(id, 2, text)));
  }
  const motes = [...wheel.graph.nodes.values()].filter(n => n.tag === tag && n.type === "mote" && wheel.owned.has(n.id));
  const kept = total(c, []).maxHpPct, own = motes.reduce((n, m) => n + (m.gain.stats.maxHpPct ?? 0), 0); near(total(c, [{ tag, id: "stone", rank: 3 }]).maxHpPct, kept - own + motes.length * .1);
});
test("退星、換招、存流派都不會弄丟；分支退掉就停用，點回來恢復", () => {
  stock(6); const c = hero(); assert.equal(J.fitJewels(c, true), true); const worn = J.wornJewels(c); assert.equal(worn.length, 3); assert.equal(J.jewelSpare(c), false); assert.equal(J.fitJewels(c), false);
  S.setKit(c, W.pathKit(ID, "venom")); assert.deepEqual(J.wornJewels(c), worn);
  const nodes = [...S.chartState(c).owned].filter(id => id !== "start"), saved = JSON.parse(JSON.stringify(B.snapshotBuild(c)));
  S.setStars(c, []); assert.deepEqual(J.wornJewels(c), []); S.setStars(c, nodes, "blade"); assert.deepEqual(J.wornJewels(c), worn);
  const other = hero(); B.restoreBuild(other, saved, zh); assert.deepEqual(J.wornJewels(other), worn);
  const clean = B.cleanBuild({ v: 1, j: "assassin", s: [1, 1, 1, 1, 1, 1], k: saved }); assert.deepEqual((clean.k ?? clean).third.jewels, saved.third.jewels);
  for (const bad of [null, 3, "x", { crit: 5 }, { nope: "focus" }, ["focus"]]) { c.thirdJob.tree.jewels = bad; assert.deepEqual(J.wornJewels(c), []); }
});
test("對戰不生效；換回舊天賦也不影響", () => {
  stock(6); const c = hero(); J.fitJewels(c, true); assert.deepEqual(J.wornJewels({ ...c, pvpWeapon: 1 }), []); assert.deepEqual(J.wornJewels(null), []);
  S.switchTree(c, false); assert.deepEqual(J.wornJewels(c), []); assert.equal(J.setWheelJewel(c, "crit", "focus"), false); S.switchTree(c, true); assert.equal(J.wornJewels(c).length, 3);
});
test("事蹟的場內選項：三種語言都有字，總價花得到大部分點數", () => {
  const rows = P.runPerkRows(zh); assert.deepEqual(rows.map(r => r.id), ["opener", "altar", "supply", "linger", "calm"]);
  for (const text of [zh, en => en, (en, tw, pt) => pt]) for (const row of P.runPerkRows(text)) assert.ok(row.name && row.desc);
  assert.equal(rows.flatMap(r => r.cost).reduce((a, b) => a + b), 210); assert.equal(P.runPerk({}, "altar"), 0);
  const main = readFileSync(new URL("../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8"); assert.ok(!main.includes("Banish card improvement\"")); assert.match(main, /banish_up:2,\.\.\.Object/);
});
test("星盤每顆星的好處放大，代價與有或沒有的效果不變，說明和效果讀同一份", async () => {
  const { STYLES, linesOf, boosted } = await at("tree/styles.js"), { nodes } = W.wheelGraph(ID);
  assert.ok(W.STAR_BOOST > 1);
  for (const node of nodes.values()) if (node.type === "big" || node.type === "key") {
    const own = STYLES[node.tag][node.id.split(".")[1]];
    assert.deepEqual(node.gain, boosted(own, W.STAR_BOOST), node.id);
    for (const cost of ["slow", "taken", "lone"]) assert.equal(node.gain.fx[cost], own.fx[cost], node.id);
    if (own.fx.power < 0) assert.equal(node.gain.fx.power, own.fx.power, node.id);
    assert.ok(linesOf(node.gain, zh).every(line => !/undefined|NaN/.test(line)));
  }
  assert.equal(nodes.get("crit.1").gain.stats.critChance, STYLES.crit.small[0].critChance * W.STAR_BOOST);
});
