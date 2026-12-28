// 核心星與職業專屬機制：配點規則、獨奏只帶主招、每顆的好處與代價、破綻與元素融合。
import test from "node:test";
import assert from "node:assert/strict";
const at = name => import(`../ro-survivors-frontend-2026-12-02/extensions/content/${name}`);
const G = await at("tree/chart.js"), C = await at("tree/cores.js"), F = await at("tree/effects.js"), R = await at("jobs/rules.js"), { TREES } = await at("tree/data.js");
const zh = (en, tw) => tw, en = e => e, name = id => `【${id}】`, near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`);

test("最多兩顆、不花點數、獨奏和混沌不能一起；壞資料只留合法的", () => {
  const nodes = G.routeNodes("warlock", "comet", 70), s = G.makeState("warlock", 70, [...nodes, "core.blood", "core.still", "core.glass", "core.nope"]);
  assert.deepEqual([s.left, s.spent, C.coresIn(s.owned)], [0, 24, ["blood", "still"]]); assert.equal(G.blocked(s, "core.glass"), "cores"); assert.equal(G.cost(s, "core.glass"), 0);
  assert.deepEqual(G.dropped(s, "core.blood"), ["core.blood"]);
  const solo = G.makeState("warlock", 70, ["core.solo", "core.chaos"]); assert.deepEqual(C.coresIn(solo.owned), ["solo"]); assert.equal(G.blocked(solo, "core.chaos"), "clash"); assert.equal(G.blocked(solo, "core.giant"), null);
  assert.ok(G.taken(solo, "core.giant").includes("core.giant"));
});
test("獨奏在每條推薦路線都只帶主招；說明完整", () => {
  for (const [id, tree] of Object.entries(TREES)) {
    // 機匠的裝甲主招是增益，獨奏改帶攻擊招式。
    for (const r of tree.routes) assert.deepEqual(G.battleSkills(G.makeState(id, 70, [...G.routeNodes(id, r.key, 70), "core.solo"])), [id === "mechanic" && r.key === "armor" ? "third_cold_slower" : r.targets[0].slice(0, -2)], `${id} ${r.key}`);
    for (const node of G.treeGraph(id).nodes.values()) if (node.core || node.type === "start") for (const t of [zh, en]) for (const line of F.describeNode(G.makeState(id, 70, []), node, t, name)) assert.ok(line && !/undefined|NaN/.test(line));
  }
});

function arena(cores, trait, elements = {}) {
  const L = { cast: [], tick: [], hurt: [], damageMult: [], hit: [], kill: [] }, fired = [], later = [];
  const skills = Object.fromEntries([["a", "aoe"], ["b", "melee"], ["w", "buff"], ["atk", "melee"]].map(([id, type]) => [id, { type, icon: id, create: () => ({ id, level: 1, mirrorMult: 1, isCasting: () => false, aim: g => ({ kind: "enemy", e: g.foes[0] }), fire(g, aim) { fired.push([id, this.mirrorMult, !!this.extraCast]); return true; }, fireBoosted(g, aim, p) { this.mirrorMult = p; try { this.fire(g, aim); } finally { this.mirrorMult = 1; } } }) }]));
  const native = { skills, basic: id => id === "atk", random: () => 0, ring() {}, decal() {} };
  R.installRules(L, native, ["a"]); C.installCores(L, native, ["a", "w"]);
  const foe = (x, boss) => ({ x, y: 0, hp: 1e6, maxHp: 1e6, dead: false, def: { boss } });
  const game = { time: 10, stillTime: 0, hp: 100, player: { x: 0, y: 0, facingX: 1, facingY: 0 }, fxRoom: () => false, foes: [foe(100), foe(150), foe(900)], weapons: [{ id: "a", level: 1 }, { id: "b", level: 1 }], buffs: new Map(), hitElem: new Map(Object.entries(elements)), dealt: [], recomputed: 0,
    stats: { maxHp: 100, areaMult: 1, ext: { cores: new Set(cores), trait, rules: C.coreRules(new Set(cores), "a") } }, recomputeStats() { this.recomputed++; }, schedule: (t, f) => later.push(f), enemiesInRadius(x, y, r) { return this.foes.filter(e => Math.hypot(e.x - x, e.y - y) <= r); }, damageEnemy(e, d, o) { this.dealt.push([this.foes.indexOf(e), Math.round(d), o.final]); } };
  const flush = () => { while (later.length) later.shift()(); };
  return { game, fired, flush, skills, mult: (src, e = game.foes[0], extra) => L.damageMult.reduce((x, f) => x * f(game, e, { src, ...extra }), 1), hit: (src, dealt, e = game.foes[0]) => { for (const f of L.hit) f(game, e, dealt, { src }); flush(); },
    cast: id => { for (const f of L.cast) f(game, { id }); flush(); }, tick: () => { for (const f of L.tick) f(game, .05); }, hurt: n => { const d = L.hurt.reduce((x, f) => f(game, x), n); flush(); return d; } };
}
test("血祭、巨力、玻璃、靜止：增傷只給招式，代價真的有", () => {
  const b = arena(["blood"]); near(b.mult("a"), 1.4); near(b.mult("atk"), 1); near(b.mult("a", undefined, { final: true }), 1); b.cast("a"); assert.equal(b.game.hp, 97); b.cast("w"); assert.equal(b.game.hp, 97); for (let i = 0; i < 50; i++) b.cast("a"); assert.equal(b.game.hp, 50); b.game.hp = 20; b.cast("a"); assert.equal(b.game.hp, 20); assert.ok(C.coreNoLeech(b.game));
  const g = arena(["giant", "glass"]); near(g.mult("a"), 2 * 1.45); near(C.coreCooldown(g.game, { id: "a" }), 1.8); near(C.coreCooldown(g.game, { id: "w" }), 1); C.applyCores(g.game, g.game.stats); near(C.coreHp(g.game, g.game.stats), .5); near(g.game.stats.areaMult, 1.2);
  const s = arena(["still"]); near(s.mult("a"), .6); s.game.stillTime = 1; s.tick(); s.tick(); assert.equal(s.game.recomputed, 1); near(s.mult("a"), 1.45); C.applyCores(s.game, s.game.stats); near(s.game.stats.areaMult, 1.4); s.game.stillTime = 0; s.tick(); near(s.mult("a"), .6);
  g.game.pvp = {}; near(g.mult("a"), 1); near(C.coreCooldown(g.game, { id: "a" }), 1);
});
test("幻影由兩個分身放；以守為攻反擊；混沌連放", () => {
  const p = arena(["phantom"]), w = p.skills.a.create(); assert.equal(w.fire(p.game, null), true); assert.deepEqual(p.fired, []); p.flush(); assert.deepEqual(p.fired.splice(0), [["a", .75, false], ["a", .75, true]]); assert.deepEqual([w.mirrorMult, w.extraCast, w.phantomCast], [1, undefined, false]);
  w.fire(p.game, null, true); assert.equal(p.fired.splice(0).length, 1); p.skills.w.create().fire(p.game, null); assert.equal(p.fired.splice(0).length, 1); p.game.guildWar = {}; w.fire(p.game, null); assert.equal(p.fired.length, 1);
  const t = arena(["thorns"]); near(t.hurt(10), 7); near(t.hurt(10), 7); assert.deepEqual(t.fired, [["a", 2, true]]); near(t.mult("a"), .7);
  const c = arena(["chaos"]); c.cast("a"); assert.deepEqual(c.fired, [["b", 1.2, true]]); near(C.coreCooldown(c.game, { id: "a" }), 1.25);
});
test("破綻：6 下引爆並波及周圍；普攻與追加傷害不算", () => {
  const t = arena([], "guillotine_cross"); for (let i = 0; i < 5; i++) t.hit("a", 100); t.hit("atk", 100); assert.deepEqual(t.game.dealt, []); t.hit("b", 100); assert.deepEqual(t.game.dealt.splice(0), [[0, 150, true], [1, 60, true]]); for (let i = 0; i < 5; i++) t.hit("a", 1); assert.deepEqual(t.game.dealt, []);
});
test("元素融合：依組合有四種結果，同屬性不觸發，每個敵人每秒一次", () => {
  assert.deepEqual([C.fusionOf("fire", "fire"), C.fusionOf("water", "fire"), C.fusionOf("wind", "fire"), C.fusionOf("water", "wind"), C.fusionOf("earth", "ghost")], [null, "steam", "wildfire", "shock", "collapse"]);
  const t = arena([], "warlock", { a: "fire", b: "water" }); t.hit("a", 100); t.hit("a", 100); assert.deepEqual(t.game.dealt, []); t.hit("b", 100); assert.deepEqual(t.game.dealt.splice(0), [[0, 40, true], [1, 40, true]]); t.hit("a", 100); assert.deepEqual(t.game.dealt, []); t.game.time += 1.1; t.hit("b", 100); assert.equal(t.game.dealt.splice(0).length, 2); t.game.time += 5; t.hit("a", 100); assert.deepEqual(t.game.dealt, []);
  const w = arena([], "warlock", { a: "fire", b: "wind" }); w.hit("a", 100); w.hit("b", 100); assert.deepEqual(w.game.dealt.map(d => d[1]), [30, 30, 30]);
  const x = arena([], "warlock", { a: "earth", b: "ghost" }); x.hit("a", 100); x.hit("b", 100); near(x.mult("a"), 1.1); x.game.time += 4; near(x.mult("a"), 1);
});

test("三導管與三箭齊發：只有咒術士、元素使有，兩顆不能一起，自動帶齊三招", async () => {
  const H = await at("tree/wheel.js");
  for (const id of Object.keys(TREES)) assert.equal(C.coresFor(id).length, ["warlock", "sorcerer"].includes(id) ? 10 : 8, id);
  assert.equal(C.coresFor("warlock", true).length, 8);
  const bolts = ["firebolt", "coldbolt", "lightning"], kit = [..."abcdef"].map(id => [id, "a"]), owned = new Set(["core.conduit"]);
  assert.deepEqual(C.arrowKit(kit, new Set(["core.blood"]), 6), kit);
  const got = C.arrowKit(kit, owned, 6); assert.equal(got.length, 6); assert.ok(bolts.every(b => got.some(row => row[0] === b)));
  assert.deepEqual(C.arrowKit(got, owned, 6), got);
  assert.ok(C.clashWith(owned, "trio") && C.clashWith(owned, "solo")); assert.ok(!C.clashWith(owned, "blood"));
  assert.ok(H.wheelNodes("sorcerer", "bolt", 70).length > 0);
});
