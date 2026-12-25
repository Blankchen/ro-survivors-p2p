// 星盤：圖的形狀、點數、連線檢查、退點、星位與每個節點的作用。
import test from "node:test";
import assert from "node:assert/strict";
import * as chart from "../ro-survivors-frontend-2026-12-02/extensions/content/star/chart.js";
import { BIG, GAINS, SOURCES, applyStar, buffSeconds, cooldownFactor, describeStar, healAmount, installStar, noCrit, starCards, starName } from "../ro-survivors-frontend-2026-12-02/extensions/content/star/effects.js";

const second = { knight: "swordsman", wizard: "mage" };
let open = true;
chart.configure({ chain: job => second[job] ? [second[job], job] : [job], rank: job => second[job] ? 2 : 1, bosses: ["a", "b", "c", "d", "e", "f", "g", "h", "i"], advanced: c => !!c.advancedJob, awakens: c => c.job === "ninja", openAll: () => open });
const zh = (en, tw) => tw, hero = more => ({ job: "swordsman", jobLevel: 50, level: 99, cards: {}, starChart: {}, ...more });
const emptyMod = () => ({ dmg: 0, cd: 0, area: 0, double: 0, hit: {} });
const SRC = { refine: 10, armorRefine: 40, stars: 60, cards: 20, sets: 4, rare: 5, bans: 10, level: 9, skill: 0 };
const build = (c, sources = SRC) => {
  const mods = {}, texts = {}, run = [];
  applyStar(c, { mods, texts, stats: run, emptyMod, text: zh, sources, weapon: { atk: 100, matk: 50 } });
  const stats = { maxHpPct: 0, damageReduction: 0, armor: 0, damageMult: 1, critChance: 0, critMult: 1.6, castHaste: 0, flee: 0, speedMult: 1, dotDmg: 0, discovery: 0, zenyMult: 1, pierceChance: 0, doubleChance: 0, atk: 10, matk: 10, areaMult: 1, maxHp: 1000, ext: {} };
  run.forEach(f => f(stats));
  return { mods, texts, stats };
};
const only = (id, more) => { const c = hero({ job: chart.NODES.get(id).region ?? "swordsman", ...more }); c.starChart = { nodes: chart.route(chart.starState(c), id) ?? [], main: "main" }; return c; };

test("120 個節點、六區各 18 個，全部連得到", () => {
  assert.equal(chart.NODES.size, 120);
  for (const { id } of chart.REGIONS) {
    assert.equal([...chart.NODES.values()].filter(n => n.region === id).length, 18);
    assert.equal(chart.regionNodes(id).length, 22);
  }
  const state = chart.starState(hero());
  for (const id of chart.NODES.keys()) if (id !== state.start) assert.ok(chart.route(state, id), id);
  for (const n of chart.NODES.values()) {
    assert.ok(starName(n, zh) && describeStar(n, SRC, zh).lines[0], n.id);
    if (n.effect) assert.ok(BIG[n.effect], n.effect);
    if (n.type === "keystone") assert.ok(BIG[n.effect].badZh, n.effect);
    if (n.type === "small") assert.ok(SOURCES[n.src] && GAINS[n.to], n.id);
  }
});
test("手機畫面上同一區的節點不會疊在一起", () => {
  for (const { id } of chart.REGIONS) {
    const nodes = chart.regionNodes(id);
    for (const a of nodes) for (const b of nodes) if (a.id < b.id) assert.ok(Math.abs(a.x - b.x) / 100 * 320 >= 44 || Math.abs(a.y - b.y) >= 44, `${a.id} ${b.id}`);
  }
});
test("點數：職業等級最多 22、頭目最多 8，等級上限較少的職業一樣拿得滿", () => {
  open = false;
  const points = c => { const { fromLevel, fromBoss, total } = chart.earnedPoints(c); return [fromLevel, fromBoss, total]; };
  assert.deepEqual(points(hero({ jobLevel: 1 })), [0, 0, 0]);
  assert.deepEqual(points(hero({ job: "knight", jobLevel: 100, advancedJob: "lord_knight", thirdJob: { level: 70 }, mvpsDefeated: [..."abcdefghi", "zz"] })), [22, 8, 30]);
  assert.deepEqual(points(hero({ job: "ninja", jobLevel: 100, thirdJob: { level: 70 } })), [22, 0, 22]);
  assert.equal(points(hero({ job: "knight", jobLevel: 50 }))[0], 10);
  open = true;
  assert.equal(points(hero({ jobLevel: 1 }))[2], 30);
});
test("點亮會連同路上的點一起花，不夠就不點", () => {
  const c = hero();
  assert.ok(chart.take(c, "swordsman.k1"));
  assert.equal(chart.starState(c).spent, 7);
  assert.ok(chart.take(c, "swordsman.k2"));
  assert.equal(chart.blocked(chart.starState(c), "acolyte.k1"), "keystones");
  assert.ok(!chart.take(c, "acolyte.k1"));
  assert.equal(chart.starState(c).spent, 14);
  assert.ok(chart.take(c, "swordsman.o"));
  assert.equal(chart.blocked(chart.starState(c), "archer.o"), "points");
  assert.equal(chart.blocked(chart.starState(c), "swordsman.k1"), "owned");
});
test("退點只連帶退掉斷線的；起點不能退；星位有別的路時不斷", () => {
  const c = hero();
  for (const id of ["swordsman.b4", "swordsman.o", "swordsman.a4", "swordsman.a1", "swordsman.a2", "swordsman.n1", "swordsman.a3", "swordsman.k2"]) assert.ok(chart.take(c, id), id);
  let state = chart.starState(c);
  assert.deepEqual(chart.dropped(state, "swordsman.k2"), ["swordsman.k2"]);
  assert.deepEqual(chart.dropped(state, "swordsman.n3"), ["swordsman.n3"]);
  assert.equal(chart.drop(c, state.start), false);
  assert.ok(chart.drop(c, "swordsman.b1"));
  assert.ok(chart.starState(c).owned.has("swordsman.k2"));
  assert.ok(chart.dropped(chart.starState(c), "swordsman.a4").includes("swordsman.k2"));
  state = chart.starState(c);
  assert.ok(state.owned.size > 1);
  assert.ok([...state.owned].every(id => id === state.start || chart.neighbours(id).some(n => state.owned.has(n))));
  chart.reset(c);
  assert.equal(chart.starState(c).spent, 0);
});
test("存檔被改壞時只留合法的節點", () => {
  const nodes = ["swordsman.a2", "nope", "mage.k1", "swordsman.a1", "swordsman.a1", null];
  assert.deepEqual([...chart.starState(hero({ starChart: { nodes } })).owned], ["swordsman.s", "swordsman.a1", "swordsman.a2"]);
  for (const starChart of [null, 5, "x", { nodes: "abc", cards: 3, main: {} }]) assert.equal(chart.starState(hero({ starChart })).spent, 0);
  assert.equal(chart.starState(hero({ starChart: { nodes: [...chart.NODES.keys()] } })).spent, 30);
  assert.ok([...chart.starState(hero({ starChart: { nodes: [...chart.NODES.keys()] } })).owned].filter(id => chart.NODES.get(id).type === "keystone").length <= 2);
});
test("每個職業都有起點，超級初心者自己選；公會戰與 PVP 不用星盤", () => {
  assert.equal(chart.startOf(hero({ job: "taekwon" })), "bridge0.1");
  assert.equal(chart.startOf(hero({ job: "novice" })), null);
  const c = hero({ thirdJob: { id: "super_novice", level: 1 } });
  chart.take(c, "swordsman.a1"); chart.setStart(c, "mage");
  assert.deepEqual([chart.startOf(c), chart.starState(c).spent], ["mage.s", 0]);
  assert.equal(chart.starState(hero({ pvpWeapon: {} })), null);
  assert.equal(chart.starState(hero({ warTalentIds: [] })), null);
});
test("推薦路線剛好花完 30 點，而且只有一個基石", () => {
  for (const job of ["swordsman", "acolyte", "mage", "thief", "archer", "merchant", "taekwon", "ninja", "gunslinger"]) {
    const list = chart.plans(hero({ job }));
    assert.ok(list.length >= 2);
    for (const plan of list) {
      const c = hero({ job }); chart.applyPlan(c, plan.id);
      const state = chart.starState(c);
      assert.equal(state.spent, 30, plan.id);
      assert.deepEqual([...state.owned].filter(id => chart.NODES.get(id).type === "keystone"), [plan.id]);
    }
    open = false;
    const low = hero({ job, jobLevel: 30 }); chart.applyPlan(low, list[0].id);
    assert.equal(chart.starState(low).left, 0);
    open = true;
  }
});
test("小點跟著來源變強，也不會超過上限", () => {
  const c = only("swordsman.a1");
  assert.equal(Math.round(build(c).stats.maxHpPct * 1000), 100);
  assert.equal(Math.round(build(c, { ...SRC, refine: 99 }).stats.maxHpPct * 1000), 100);
  assert.equal(Math.round(build(c, { ...SRC, refine: 0 }).stats.maxHpPct * 1000), 50);
  assert.match(describeStar(chart.NODES.get("swordsman.a1"), { refine: 4 }, zh).now, /\+2%/);
});
test("星位只算卡冊裡還有、裝備上沒有的卡片", () => {
  const c = only("swordsman.o", { cards: { 4001: 1, 4002: 0 } });
  assert.ok(chart.setCard(c, "swordsman.o", 4001));
  assert.ok(!chart.setCard(c, "mage.o", 4001));
  assert.deepEqual([starCards(c), starCards(c, [4001])], [[4001], []]);
  chart.setCard(c, "swordsman.o", 4002);
  assert.deepEqual(starCards(c), []);
  chart.setCard(c, "swordsman.o", 4001); chart.drop(c, "swordsman.o");
  assert.deepEqual(starCards(c), []);
});

// ───── 戰鬥中的作用 ─────
function world(c, more = {}) {
  const listeners = { damageMult: [], hit: [], cast: [], hurt: [], tick: [] }, log = [];
  installStar(listeners, { basic: id => id === "basic", decal: () => log.push("decal"), ring: () => log.push("ring"), random: () => 0 });
  const { mods, stats } = build(c), enemy = { x: 100, y: 0, hp: 500, maxHp: 1000, def: {} };
  const main = { id: "main", type: "single", rank: 8, timer: 5, aim: () => ({}), fireBoosted: (g, a, x) => log.push(`auto ${x}`) };
  const game = { time: 10, hp: 900, stillTime: 0, stats, player: { x: 0, y: 0 }, basicAttack: "basic", weapons: [main, { id: "aura", type: "buff" }, { id: "basic", type: "single" }], buffs: new Map(), hitElem: new Map([["main", "fire"], ["fire", "fire"], ["ice", "water"]]),
    enemiesInRadius: () => [enemy, { x: 0, y: 0, def: {} }], damageEnemy: (e, d, o) => log.push(`${o.part} ${Math.round(d)}`), stealLife: v => log.push(`steal ${v}`), schedule: (s, run) => run(), ...more };
  return { listeners, log, game, enemy, main, mods, stats, mult: (src = "main", crit = false, hit = {}) => Math.round(listeners.damageMult[0](game, enemy, { src, ...hit }, crit) * 1000) / 1000, land: (src = "main", hit = {}) => listeners.hit[0](game, enemy, 100, { src, ...hit }) };
}
const at = Object.fromEntries([...chart.NODES.values()].filter(n => n.effect).map(n => [n.effect, n.id]));
const CHECK = {
  sweep: w => w.mods.main.area >= .15, unbent: w => w.stats.damageReduction >= .04,
  refresh: w => { w.enemy.hp = 0; w.land(); return w.main.timer === .3; },
  revenge: w => { const a = w.mult(); w.listeners.hurt[0](w.game, 5); return w.mult() > a; },
  grace: w => healAmount(w.game, 100) > 110, leech: w => (w.land(), w.log.includes("steal 3")),
  field: w => (w.land(), w.log.filter(x => x === "Zona 5").length === 8), healthy: w => { const a = w.mult(); w.game.hp = 700; return a > w.mult(); },
  resonance: w => w.mods.main.double === .12, quicken: w => w.mods.main.cd >= .12, chain: w => (w.land(), w.log.includes("Rebote 50")),
  empower: w => { const a = w.mult("x"); w.listeners.cast[0](w.game, w.main); return w.mult("x") > a; },
  weakness: w => w.mods.main.hit.critBonus === .12, bleed: w => w.mods.main.hit.bleed === .15,
  execute: w => { w.land(); const none = !w.log.length; w.enemy.hp = 50; w.land(); return none && w.log.includes("Remate 3000"); },
  ambush: w => w.stats.critMult >= 1.75, piercing: w => w.stats.pierceChance === .15, farShot: w => { const a = w.mult("x"); w.enemy.x = 300; return w.mult("x") > a; },
  mark: w => { const a = w.mult("x"); w.land(); return w.mult("x") > a; }, auto: w => (w.land("basic"), w.log.includes("auto 0.5")),
  craft: w => w.stats.damageMult >= 1.075, fortune: w => w.stats.zenyMult === 1.15, focus: w => w.mods.main.dmg >= .1, ally: w => w.mult("blitz_beat") / w.mult("x") > 1.14,
  lastStand: w => { const a = w.mult("x"); w.game.hp = 400; return w.mult("x") > a * 1.3 && healAmount(w.game, 100) === 50; },
  bulwark: w => noCrit(w.game) && w.mult("x") >= 1.15,
  overflow: w => { healAmount(w.game, 400); w.listeners.tick[0](w.game); return w.log.some(x => x.startsWith("Luz")) && w.mult("basic") === .5; },
  trance: w => { const a = w.mult("x"); w.game.stillTime = 2; return w.mult("x") > a && w.listeners.hurt[0](w.game, 100) === 80 && w.stats.speedMult < .9; },
  attuned: w => w.mult("fire") === 1.25 && w.mult("ice") === .5 && w.mult("x") === .5,
  twin: w => w.stats.doubleChance === 1 && cooldownFactor(w.game, w.main) === 1.7 && cooldownFactor(w.game, w.game.weapons[1]) === 1,
  allIn: w => w.mult("x") === .65 && w.mult("x", true) === 1, venom: w => w.stats.dotDmg >= 1 && w.mult("x") === .9 && w.mods.main.hit.bleed >= .3,
  sniper: w => { const a = w.mult("x"); w.enemy.x = 300; return a < 1 && w.mult("x") === 1.3; },
  encore: w => { w.game.buffs.set("k", { skill: "aura", until: 99 }); return w.mult("x") === 1.06 && buffSeconds(w.game, "damage", 1, 5, "aura") === 10 && buffSeconds(w.game, "slow", 1, 5, "aura") === 5 && cooldownFactor(w.game, w.main) === 1.15; },
  masterpiece: w => w.stats.atk === 40 && w.stats.matk === 25, handOver: w => w.mult("blitz_beat") === 1.5 && w.mult("x") === .7,
};
test("36 個大點與基石每一個都有作用", () => {
  assert.deepEqual(Object.keys(CHECK).sort(), Object.keys(BIG).sort());
  assert.deepEqual(Object.keys(at).sort(), Object.keys(BIG).sort());
  for (const [effect, check] of Object.entries(CHECK)) assert.ok(check(world(only(at[effect]))), effect);
});
test("換算出來的傷害不重複加成；PVP、公會戰與沒點星盤時完全不影響", () => {
  const w = world(only(at.sniper));
  assert.equal(w.mult("x", false, { final: true }), 1);
  w.game.pvp = true;
  assert.equal(w.mult("x"), 1);
  const plain = world({ job: "novice" });
  plain.land();
  assert.deepEqual([plain.mult(), plain.log, healAmount(plain.game, 7), cooldownFactor(plain.game, plain.main), buffSeconds(plain.game, "damage", 1, 5, "aura"), plain.stats.ext.star], [1, [], 7, 1, 5, undefined]);
});
