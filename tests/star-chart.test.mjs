// 天賦樹：圖的形狀、點數、連線檢查、退點、昇華、換算成原本的天賦，以及每個大點與基石的作用。
import test from "node:test";
import assert from "node:assert/strict";
import * as chart from "../ro-survivors-frontend-2026-12-02/extensions/content/star/chart.js";
import { BIG, GAINS, SOURCES, applyStar, buffSeconds, cooldownFactor, describeStar, healAmount, installStar, noCrit, starCards, starName } from "../ro-survivors-frontend-2026-12-02/extensions/content/star/effects.js";

// 與遊戲相同的職業結構，技能與天賦用假資料；真正的 320 招由 star-chart-browser.mjs 檢查。
const SECOND = { swordsman: ["knight", "crusader"], acolyte: ["priest", "monk"], mage: ["wizard", "sage"], thief: ["assassin", "rogue"], archer: ["hunter", "bard"], merchant: ["blacksmith", "alchemist"], taekwon: ["star_gladiator", "soul_linker"] };
const rows = [], talents = [], parent = {};
const row = (line, job, tier, n) => rows.push({ line, job, tier, name: `${job}${tier}`, skills: Array.from({ length: n }, (_, i) => `${job}_${tier}_${i}`) });
const passive = (job, n) => { for (let i = 0; i < n; i++) talents.push({ id: `${job}.0.t${i}`, job, branch: 0, row: i, maxRank: 5 }); };
row("novice", "novice", 4, 2);
for (const { id } of chart.LINES) {
  row(id, id, 1, 6); passive(id, 20);
  for (const job of SECOND[id] ?? []) { parent[job] = id; row(id, job, 2, 6); row(id, job, 3, 5); row(id, job, 4, 6); passive(job, 18); }
  if (!SECOND[id]) row(id, id, 4, 6);
}
for (const infusion of ["fire", "water", "wind"]) talents.push({ id: `mage.0.${infusion}_infusion`, job: "mage", branch: 0, row: 30, maxRank: 1 });
talents.push({ id: "swordsman.1.berserk", job: "swordsman", branch: 1, row: 9, maxRank: 1 });
for (const side of ["a", "b"]) talents.push({ id: `bash.${side}`, job: "swordsman", branch: 0, row: 3, maxRank: 3, path: `swordsman_1_0.${side}` });
talents.push({ id: "bash.up", job: "swordsman", branch: 0, row: 2, maxRank: 4, mod: { skill: "swordsman_1_0" } });
const arm = (id, i) => ({ zh: id, en: id, skills: [{ id: `knight_4_${i * 2}` }, { id: `knight_4_${i * 2 + 1}` }], nodes: Array.from({ length: 9 }, (_, n) => ({ key: `p${n}`, id: `rune.${id}.p${n}`, maxRank: 5 })) });
const rune = { id: "rune_knight", branches: ["x", "y", "z"].map(arm), nodes: [] };
for (let i = 0; i < 6; i++) for (const side of ["a", "b"]) for (const last of ["1", "f"]) rune.nodes.push({ id: `rune.s${i}.${side}${last}`, key: `s${i}${side}${last}`, path: `t.${side}`, maxRank: 3, skill: { id: `knight_4_${i}` } });
const byId = new Map(talents.map(t => [t.id, t]));
let open = true, reach = 4;
chart.configure({ chain: job => parent[job] ? [parent[job], job] : [job], rank: job => parent[job] ? 2 : 1, bosses: [..."abcdefghi"], advanced: c => !!c.advancedJob, awakens: c => c.job === "ninja", openAll: () => open,
  source: () => ({ rows, talents, thirds: new Map([["rune_knight", rune]]), ready: true }), talent: id => byId.get(id), allowed: (c, id) => Number(id.split("_").at(-2)) <= reach });
const { nodes } = chart.graph(), all = [...nodes.values()];
const zh = (en, tw) => tw, hero = more => ({ job: "swordsman", jobLevel: 50, level: 99, cards: {}, skillTree: { nodes: [] }, ...more });
const knight = more => hero({ job: "knight", jobLevel: 100, advancedJob: "lord_knight", thirdJob: { id: "rune_knight", level: 70 }, ...more });
const emptyMod = () => ({ dmg: 0, cd: 0, area: 0, double: 0, hit: {} });
const SRC = { refine: 10, armorRefine: 40, stars: 60, cards: 20, sets: 4, rare: 5, bans: 10, level: 9, skill: 0 };
const build = (c, sources = SRC) => {
  const mods = {}, texts = {}, run = [];
  applyStar(c, { mods, texts, stats: run, emptyMod, text: zh, sources, weapon: { atk: 100, matk: 50 } });
  const stats = { maxHpPct: 0, damageReduction: 0, armor: 0, damageMult: 1, critChance: 0, critMult: 1.6, castHaste: 0, haste: 0, flee: 0, speedMult: 1, dotDmg: 0, discovery: 0, zenyMult: 1, pierceChance: 0, doubleChance: 0, atk: 10, matk: 10, areaMult: 1, maxHp: 1000, ext: {} };
  run.forEach(f => f(stats));
  return { mods, texts, stats };
};
/** 只點走到這一顆的路，從同一系出發。 */
const only = (id, more) => { const c = hero({ job: nodes.get(id).line, ...more }); c.skillTree = { nodes: chart.route(c, chart.starState(c), id) ?? [], main: "main" }; assert.ok(chart.starState(c).owned.has(id), id); return c; };

test("每招技能都在樹上、全部連得到、節點不重疊", () => {
  for (const id of rows.flatMap(r => r.skills)) assert.equal(nodes.get(id)?.type, "skill", id);
  const seen = new Set(["novice.s"]), queue = ["novice.s"];
  for (const id of queue) for (const next of chart.neighbours(id)) if (!seen.has(next)) { seen.add(next); queue.push(next); }
  assert.equal(seen.size, nodes.size);
  const size = { small: 13, skill: 34, big: 29, socket: 23, keystone: 45, start: 56 };
  for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= size[a.type] + size[b.type], `${a.id} ${b.id}`);
  for (const n of all) if (n.type !== "skill" && !n.talents) {
    assert.ok(starName(n, zh) && describeStar(n, SRC, zh).lines[0], n.id);
    if (n.effect) assert.ok(BIG[n.effect], n.effect);
    if (n.type === "keystone") assert.ok(BIG[n.effect].badZh, n.effect);
    if (n.type === "small") assert.ok(SOURCES[n.src] && GAINS[n.to], n.id);
  }
});
test("原本的被動天賦每個剛好放一次；有代價的不放進小點", () => {
  const given = all.flatMap(n => n.talents ?? []);
  assert.equal(new Set(given).size, given.length);
  assert.deepEqual(given.sort(), talents.filter(chart.isPassive).map(t => t.id).sort());
  assert.ok(!given.includes("swordsman.1.berserk"));
});
test("點數：等級最多 45、頭目最多 15，等級上限較少的職業一樣拿得滿", () => {
  open = false;
  const points = c => { const { fromLevel, fromBoss, total } = chart.earnedPoints(c); return [fromLevel, fromBoss, total]; };
  assert.deepEqual(points(hero({ jobLevel: 1 }))[1], 0);
  assert.deepEqual(points(knight({ mvpsDefeated: [..."abcdefghi", "zz"] })), [45, 15, 60]);
  assert.deepEqual(points(hero({ job: "ninja", jobLevel: 100, thirdJob: { level: 70 } })), [45, 0, 45]);
  open = true;
  assert.equal(points(hero({ jobLevel: 1 }))[2], 60);
});
test("各職業起點不同；超級初心者從正中央出發，也能改選；公會戰、PVP 與查看別人不用天賦樹", () => {
  const jobs = chart.LINES.map(l => l.id), starts = jobs.map(job => chart.startOf(hero({ job })));
  assert.deepEqual(starts, jobs.map(job => `${job}.s`));
  assert.equal(chart.startOf(hero({ job: "knight" })), "swordsman.s");
  const c = hero({ job: "novice", thirdJob: { id: "super_novice", level: 1 } });
  assert.equal(chart.startOf(c), "novice.s");
  assert.ok(chart.setStart(c, "mage")); assert.deepEqual([chart.startOf(c), chart.starState(c).spent], ["mage.s", 0]);
  assert.equal(chart.setStart(hero(), "mage"), false);
  for (const more of [{ pvpWeapon: {} }, { warTalentIds: [] }, { id: "inspect" }]) { assert.equal(chart.starState(hero(more)), null); assert.equal(chart.talentsOf(hero(more)), null); }
});
test("點亮會連同路上的點一起花；點數不夠、基石超過兩個都不行", () => {
  const c = knight(), start = chart.starState(c), path = chart.route(c, start, "knight.k");
  assert.ok(path.length > 8 && path.at(-1) === "knight.k");
  assert.ok(chart.take(c, "knight.k"));
  assert.equal(chart.starState(c).spent, path.length);
  assert.equal(chart.blocked(c, chart.starState(c), "knight.k"), "owned");
  assert.equal(chart.blocked(c, { ...chart.starState(c), left: 3 }, "hunter.k"), "points");
  const state = { ...chart.starState(c), left: 999, owned: new Set([...chart.starState(c).owned, "crusader.k"]) };
  assert.equal(chart.blocked(c, state, "monk.k"), "keystones");
});
test("還沒轉到那一階的技能點不了，也不能路過", () => {
  reach = 2;
  const c = hero(), state = chart.starState(c);
  assert.equal(chart.blocked(c, state, "knight_4_0"), "tier");
  assert.equal(chart.blocked(c, state, "swordsman_1_0"), null);
  assert.deepEqual([...chart.starState(hero({ skillTree: { nodes: all.map(n => n.id) } })).owned].filter(id => /_[34]_/.test(id)), []);
  reach = 4;
});
test("退點只連帶退掉斷線的；起點不能退；重置後不會又自動配點", () => {
  const c = hero();
  chart.take(c, "swordsman.x");
  const leaf = chart.neighbours("swordsman_1_0").find(id => id.endsWith("+"));
  chart.take(c, "swordsman_1_0"); chart.take(c, leaf);
  assert.deepEqual(chart.dropped(chart.starState(c), leaf), [leaf]);
  assert.ok(chart.dropped(chart.starState(c), "swordsman.1.in").length > 3);
  assert.equal(chart.drop(c, "swordsman.s"), false);
  assert.ok(chart.drop(c, "swordsman_1_0"));
  const { owned } = chart.starState(c);
  assert.ok(!owned.has(leaf) && [...owned].every(id => id === "swordsman.s" || chart.neighbours(id).some(n => owned.has(n))));
  chart.reset(c);
  assert.deepEqual([chart.starState(c).spent, chart.starState(c).auto], [0, false]);
});
test("存檔被改壞、超量時只留合法的節點", () => {
  assert.deepEqual([...chart.starState(hero({ skillTree: { nodes: ["swordsman_1_0", "nope", "knight.k", "swordsman.1.in", "swordsman.1.in", null, {}] } })).owned].sort(), ["swordsman.1.in", "swordsman.s", ...(chart.neighbours("swordsman.1.in").includes("swordsman_1_0") ? ["swordsman_1_0"] : [])].sort());
  for (const skillTree of [null, 5, "x", { nodes: "abc", cards: 3, main: {}, paths: 7, asc: "z" }]) assert.equal(chart.starState(hero({ skillTree })).auto, true);
  const full = chart.starState(hero({ skillTree: { nodes: all.map(n => n.id) } }));
  assert.equal(full.spent, 60);
  assert.ok([...full.owned].filter(id => nodes.get(id).type === "keystone").length <= 2);
  assert.deepEqual(chart.ascendancy(knight({ skillTree: { nodes: [], asc: [9, -4, "3"] } })).arms, [4, 0, 3]);
});
test("沒點過的角色照推薦路線配好 60 點，舊的配點留在存檔裡", () => {
  const old = { a: 5 }, c = knight({ skillTree: undefined, talents: old, starChart: { nodes: ["swordsman.a1"], main: "m" } });
  delete c.skillTree;
  const state = chart.starState(c);
  assert.deepEqual([state.spent, state.auto, state.main], [60, true, "m"]);
  assert.equal([...state.owned].some(id => nodes.get(id).type === "keystone"), false);
  assert.equal(c.skillTree, undefined);
  chart.setMain(c, "x");
  assert.equal(chart.starState(c).spent, 60); assert.equal(c.talents, old); assert.deepEqual(c.starChart.nodes, ["swordsman.a1"]);
});
test("三條推薦路線每個職業都花得完點數", () => {
  for (const job of [...chart.LINES.map(l => l.id), ...Object.keys(parent)]) for (const plan of chart.plans(hero({ job }))) {
    const c = hero({ job }); assert.ok(chart.applyPlan(c, plan.id));
    const state = chart.starState(c);
    assert.equal(state.spent, 60, `${job} ${plan.id}`);
    assert.equal([...state.owned].filter(id => nodes.get(id).type === "keystone").length, plan.id === "deep" ? 1 : 0, `${job} ${plan.id}`);
  }
});
test("昇華：8 點、每條四格、滿了要先退；沒有三轉就沒有", () => {
  const c = knight();
  assert.deepEqual(chart.ascendancy(c).arms, [4, 4, 0]);
  assert.equal(chart.setArm(c, 2, 1), false);
  assert.ok(chart.setArm(c, 1, 2)); assert.ok(chart.setArm(c, 2, 2));
  assert.deepEqual(chart.ascendancy(c).arms, [4, 2, 2]);
  assert.deepEqual(chart.litSkills(c).sort(), [0, 1, 2, 3, 4, 5].map(i => `knight_4_${i}`));
  assert.equal(chart.ascendancy(hero()), null);
  open = false; assert.equal(chart.ascendancy(knight({ thirdJob: { id: "rune_knight", level: 35 } })).total, 4); open = true;
});
test("換算成原本的天賦：技能給滿級與選的精通，被動打折，極意不含另一條的終極天賦", () => {
  const c = hero(); chart.take(c, "swordsman_1_0");
  let own = chart.talentsOf(c).talents;
  assert.deepEqual([own["bash.up"], own["bash.a"], own["bash.b"]], [4, undefined, 3]);
  chart.setPath(c, "swordsman_1_0", "a"); own = chart.talentsOf(c).talents;
  assert.deepEqual([own["bash.a"], own["bash.b"]], [3, undefined]);
  for (const [id, rank] of Object.entries(own)) if (chart.isPassive(byId.get(id))) assert.equal(rank, 1);
  const k = knight({ skillTree: { nodes: [], asc: [4, 2, 0] } }), { third } = chart.talentsOf(k);
  assert.deepEqual([third["rune.s0.b1"], third["rune.s0.bf"], third["rune.s0.a1"], third["rune.s0.af"], third["rune.s2.a1"], third["rune.s4.b1"]], [3, 3, 3, undefined, undefined, undefined]);
  assert.deepEqual([third["rune.x.p8"], third["rune.y.p5"], third["rune.y.p6"], third["rune.z.p0"]], [2, 2, undefined, undefined]);
});
test("三種附加同時只有最後點的一種生效", () => {
  const c = hero({ job: "mage" }), at = kind => all.find(n => n.talents?.includes(`mage.0.${kind}_infusion`)).id, active = () => Object.keys(chart.talentsOf(c).talents).filter(chart.isInfusion);
  chart.take(c, at("wind")); assert.deepEqual(active(), ["mage.0.wind_infusion"]);
  if (!chart.starState(c).owned.has(at("fire"))) { assert.ok(chart.take(c, at("fire"))); assert.equal(active().length, 1); }
  chart.drop(c, at("fire")); chart.take(c, at("fire"));
  assert.equal(active().length, 1);
});
test("小點跟著來源變強，也不會超過上限", () => {
  const node = all.find(n => n.src === "refine" && n.to === "hp"), c = only(node.id), hp = sources => build(c, { ...SRC, ...sources }).stats.maxHpPct;
  assert.ok(hp({ refine: 10 }) > hp({ refine: 0 }));
  assert.equal(hp({ refine: 99 }), hp({ refine: node.cap }));
});
test("星位只算卡冊裡還有、裝備上沒有的卡片", () => {
  const c = only("card0", { cards: { 4001: 1, 4002: 0 } });
  assert.ok(chart.setCard(c, "card0", 4001));
  assert.ok(!chart.setCard(c, "card4", 4001));
  assert.deepEqual([starCards(c), starCards(c, [4001])], [[4001], []]);
  chart.setCard(c, "card0", 4002);
  assert.deepEqual(starCards(c), []);
  chart.setCard(c, "card0", 4001); chart.drop(c, "card0");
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
const at = Object.fromEntries([...chart.graph().nodes.values()].filter(n => n.effect).map(n => [n.effect, n.id]));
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
  masterpiece: w => w.stats.atk === 40 && w.stats.matk === 25, heavens: w => w.stats.areaMult >= 1.4, unbound: w => w.stats.haste >= .3, shadow: w => w.stats.flee >= .15 && w.stats.damageReduction < 0, barrage: w => w.stats.pierceChance >= .5,
  handOver: w => Math.abs(w.mult("blitz_beat") / w.mult("x") - 1.5 * 1.15 / .7) < .01 && w.mult("x") === .7,
};
test("40 個大點與基石每一個都有作用", () => {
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
