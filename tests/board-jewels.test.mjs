// 大星盤的珠寶：掉落與階級、開放條件、上限、每種的作用、自動嵌、對戰不生效；事蹟的場內選項。
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const at = name => import(`../ro-survivors-frontend-2026-12-02/extensions/content/${name}`);
const S = await at("jobs/state.js"), J = await at("board/jewels.js"), N = await at("star/jewels.js"), { boardGraph, gemArea } = await at("board/board.js"), { TREES } = await at("tree/data.js"), B = await at("build-code.js"), P = await at("run-perks.js"), { give } = await at("tree/styles.js"), { JEWELS } = N;
const data = JSON.parse(readFileSync(new URL("../ro-survivors-frontend-2026-12-02/extensions/content/data/jobs.json", import.meta.url), "utf8"));
for (const id of Object.keys(TREES)) S.registerJob(S.defineJob(id, data.jobs[id], data.layout, (await at(`jobs/${id}.js`)).default));
let materials = {}; const stock = n => { materials = Object.fromEntries(JEWELS.map(j => [`star_jewel_${j.id}`, n])); };
N.configureJewels(() => materials);
const zh = (en, tw) => tw, near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);
const hero = () => { const c = { job: "assassin", level: 99, jobLevel: 100, talents: {}, thirdJob: { id: "guillotine_cross", level: 70, exp: 0, talents: {} } }; S.setPath(c, "blade"); return c; };
const total = (c, rows) => { const s = new Proxy({ ext: {} }, { get: (o, k) => o[k] ?? 0 }); for (const p of J.boardParts(S.chartState(c), rows)) give(s, p); return s; };

test("掉落：沒打贏不掉、第一次打贏一定掉、後面章節機率較高、全滿階後不再掉", () => {
  const { rollJewel, jewelChance, addJewel, jewelRank, jewelCount } = N;
  assert.equal(rollJewel({}, { win: false, loot: 9 }, () => 0), null); assert.ok(rollJewel({}, { win: true, chapter: 0 }, () => .99));
  const own = { star_jewel_moon: 1 }; assert.equal(rollJewel(own, { win: true, chapter: 0 }, () => .21), null); assert.ok(rollJewel(own, { win: true, chapter: 7 }, () => .21));
  near(jewelChance({ win: true, chapter: 0 }), .2); near(jewelChance({ win: true, chapter: -1 }), .2); near(jewelChance({ win: true, chapter: 6 }), .62); near(jewelChance({ win: true, chapter: 7, loot: 9 }), .8);
  stock(6); assert.equal(rollJewel(materials, { win: true, chapter: 7 }, () => 0), null); materials.star_jewel_leap = 5; assert.equal(rollJewel(materials, { win: true, chapter: 7 }, () => 0), "leap");
  const stash = { materials: { medal: 5 } }; addJewel(stash, "moon"); addJewel(stash, "moon"); assert.deepEqual(stash.materials, { medal: 5, star_jewel_moon: 2 });
  assert.deepEqual([0, 1, 2, 3, 5, 6, 99].map(jewelRank), [0, 1, 1, 2, 2, 3, 3]); for (const bad of [null, {}, { star_jewel_moon: -3 }, { star_jewel_moon: "x" }]) assert.equal(jewelCount(bad, "moon"), 0);
});
test("插槽點到才能嵌，最多三顆、同一種只在一個插槽；只影響同一區同一圈", () => {
  stock(1); const c = hero(), wheel = S.chartState(c), [a, b] = J.openGems(wheel), gems = [...boardGraph().nodes.values()].filter(n => n.type === "gem"), shut = gems.find(n => !wheel.owned.has(n.id)).id;
  assert.ok(a && b, "推薦路線至少點到兩個插槽"); S.setJewels(c, {});
  assert.equal(J.setGem(c, shut, "focus"), false); assert.equal(J.setGem(c, a, "nope"), false); assert.ok(J.setGem(c, a, "focus")); assert.deepEqual(J.wornJewels(c), [{ gem: a, id: "focus", rank: 1 }]);
  J.setGem(c, b, "focus"); assert.deepEqual(J.wornJewels(c).map(r => r.gem), [b]); J.setGem(c, b, "stone"); assert.deepEqual(J.wornJewels(c).map(r => r.id), ["stone"]); assert.ok(J.setGem(c, b, null)); assert.deepEqual(J.wornJewels(c), []);
  materials = {}; assert.equal(J.setGem(c, a, "focus"), false);
  stock(1); S.setJewels(c, Object.fromEntries(J.openGems(wheel).map((gem, i) => [gem, JEWELS[i].id]))); assert.ok(J.wornJewels(c).length <= J.GEM_LIMIT);
  for (const gem of gems) for (const node of gemArea(gem.id)) assert.ok(node.ring === gem.ring && node.type !== "gem", gem.id);
});
test("每一種都有作用與說明，階級越高越強", () => {
  stock(6); const c = hero(), wheel = S.chartState(c);
  for (const { id } of JEWELS) {
    // 每一種挑它用得上的插槽來量。
    const best = J.openGems(wheel).some(gem => new Set([JSON.stringify(total(c, [])), ...[1, 2, 3].map(rank => JSON.stringify(total(c, [{ gem, id, rank }])))]).size === 4);
    assert.ok(best, id); assert.equal(new Set([1, 2, 3].map(rank => J.jewelLine(id, rank, zh))).size, 3, id);
    for (const text of [zh, en => en]) assert.ok(!/undefined|NaN/.test(J.jewelLine(id, 2, text)));
  }
  const gem = J.openGems(wheel).find(g => gemArea(g).some(n => n.type === "small" && wheel.owned.has(n.id))), small = gemArea(gem).filter(n => n.type === "small" && wheel.owned.has(n.id));
  near(total(c, [{ gem, id: "stone", rank: 3 }]).maxHpPct, total(c, []).maxHpPct - small.reduce((n, m) => n + (m.gain.stats.maxHpPct ?? 0), 0) + small.length * .08);
});
test("自動嵌滿；退星、存組合都不會弄丟，點回來恢復；存檔被改壞不出錯", () => {
  stock(6); const c = hero(); J.fitJewels(c, true); const worn = J.wornJewels(c); assert.ok(worn.length >= 2 && worn.length <= 3); assert.equal(J.jewelSpare(c), false); assert.equal(J.fitJewels(c), false);
  S.setJewels(c, Object.fromEntries(worn.map(r => [r.gem, r.id]))); const nodes = [...S.chartState(c).owned].filter(id => boardGraph().nodes.get(id).type !== "start"), saved = JSON.parse(JSON.stringify(B.snapshotBuild(c)));
  S.setStars(c, []); assert.deepEqual(J.wornJewels(c), []); S.setStars(c, nodes, "blade"); assert.deepEqual(J.wornJewels(c), worn);
  const other = hero(); assert.deepEqual(B.restoreBuild(other, saved, zh), []); assert.deepEqual(J.wornJewels(other), worn);
  for (const bad of [3, "x", { [worn[0].gem]: 5 }, { nope: "focus" }, ["focus"]]) { c.board.jewels = bad; assert.deepEqual(J.wornJewels(c), []); }
});
test("對戰不生效", () => { stock(6); const c = hero(); assert.deepEqual(J.wornJewels({ ...c, pvpWeapon: 1 }), []); assert.deepEqual(J.wornJewels(null), []); });
test("事蹟的場內選項：三種語言都有字，總價花得到大部分點數", () => {
  const rows = P.runPerkRows(zh); assert.deepEqual(rows.map(r => r.id), ["opener", "altar", "supply", "linger", "calm"]);
  for (const text of [zh, en => en, (en, tw, pt) => pt]) for (const row of P.runPerkRows(text)) assert.ok(row.name && row.desc);
  assert.equal(rows.flatMap(r => r.cost).reduce((a, b) => a + b), 210); assert.equal(P.runPerk({}, "altar"), 0);
  const main = readFileSync(new URL("../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8"); assert.ok(!main.includes("Banish card improvement\"")); assert.match(main, /banish_up:2,\.\.\.Object/);
});
