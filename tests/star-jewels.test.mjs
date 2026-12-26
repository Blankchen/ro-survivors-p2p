// 星盤珠寶：掉落、階級、影響範圍、每一種的作用、躍星的連線、壞存檔與 PVP。
import test from "node:test";
import assert from "node:assert/strict";
import * as chart from "../ro-survivors-frontend-2026-12-02/extensions/content/star/chart.js";
import { applyStar, installStar } from "../ro-survivors-frontend-2026-12-02/extensions/content/star/effects.js";
import { JEWELS, RANKS, addJewel, describeJewel, jewelChance, jewelCount, jewelRank, rollJewel } from "../ro-survivors-frontend-2026-12-02/extensions/content/star/jewels.js";

const zh = (en, tw) => tw, S = "swordsman.";
let materials = {};
const stock = count => { materials = Object.fromEntries(JEWELS.map(j => [`star_jewel_${j.id}`, count])); };
chart.configure({ chain: job => [job], rank: () => 1, openAll: () => true, materials: () => materials });
const SRC = { refine: 10, armorRefine: 40, stars: 60, cards: 20, sets: 4, rare: 5, bans: 10, level: 9, skill: 0 };
const PATH = ["b1", "b2", "n2", "b3", "b4", "n4", "o"].map(id => S + id);
const make = (jewel, nodes = PATH, more) => ({ job: "swordsman", cards: {}, starChart: { nodes, main: "main", jewels: jewel ? { [`${S}o`]: jewel } : {} }, ...more });
function build(c, sources = SRC) {
  const mods = {}, run = [], stats = { maxHpPct: 0, damageReduction: 0, armor: 0, damageMult: 1, critChance: 0, critMult: 1.6, ext: {} };
  applyStar(c, { mods, texts: {}, stats: run, emptyMod: () => ({ dmg: 0, cd: 0, area: 0, double: 0, hit: {} }), text: zh, sources });
  run.forEach(f => f(stats));
  return { mods: mods.main ?? { dmg: 0, cd: 0 }, stats };
}
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);
// 路上在範圍內的小點與大點。
const lit = type => PATH.filter(id => chart.jewelRange(`${S}o`).includes(id) && chart.NODES.get(id).type === type);

test("掉落：沒打贏不掉、第一次打贏一定掉、後面章節機率較高、全滿階後不再掉", () => {
  assert.equal(rollJewel({}, { win: false, loot: 9 }, () => 0), null);
  assert.ok(rollJewel({}, { win: true, chapter: 0 }, () => .99));
  const one = { star_jewel_moon: 1 };
  assert.equal(rollJewel(one, { win: true, chapter: 0 }, () => .21), null);
  assert.ok(rollJewel(one, { win: true, chapter: 7 }, () => .21));
  near(jewelChance({ win: true, chapter: 0 }), .2); near(jewelChance({ win: true, chapter: -1 }), .2); near(jewelChance({ win: true, chapter: 7 }), .62); near(jewelChance({ win: true, chapter: 7, loot: 9 }), .8);
  stock(6); assert.equal(rollJewel(materials, { win: true, chapter: 7 }, () => 0), null);
  materials.star_jewel_leap = 5; assert.equal(rollJewel(materials, { win: true, chapter: 7 }, () => 0), "leap");
  const stash = { materials: { medal: 5 } }; addJewel(stash, "moon"); addJewel(stash, "moon");
  assert.deepEqual(stash.materials, { medal: 5, star_jewel_moon: 2 });
  assert.deepEqual([0, 1, 2, 3, 5, 6, 99].map(jewelRank), [0, 1, 1, 2, 2, 3, 3]);
  for (const bad of [null, {}, { star_jewel_moon: -3 }, { star_jewel_moon: "x" }]) assert.equal(jewelCount(bad, "moon"), 0);
});
test("範圍是同一區 12 顆，六區都一樣；每種都有說明", () => {
  for (const { id } of chart.REGIONS) assert.deepEqual([...chart.jewelRange(`${id}.o`)].sort(), ["a3", "a4", "a5", "b3", "b4", "b5", "k1", "k2", "n1", "n2", "n3", "n4"].map(k => `${id}.${k}`));
  for (const jewel of JEWELS) { assert.equal(jewel.v.length, RANKS.length); for (const rank of [0, 1, 2, 3]) assert.ok(describeJewel(jewel, rank, zh).line); }
});
test("每一種珠寶的作用", () => {
  stock(6);
  const plain = build(make(null)), of = id => JEWELS.find(j => j.id === id).v[2];
  const small = lit("small").length, big = lit("big").length;
  assert.deepEqual([small, big], [2, 2]);
  near(build(make("stone")).stats.maxHpPct - build(make("focus")).stats.maxHpPct, small * of("stone"));
  near(build(make("focus")).mods.dmg - build(make("stone")).mods.dmg, small * of("focus"));
  near(build(make("swift")).mods.cd - build(make("stone")).mods.cd, small * of("swift"));
  near(build(make("prism")).stats.critChance - plain.stats.critChance, big * of("prism"));
  near(build(make("prism")).stats.critMult - plain.stats.critMult, big * .04);
  near(build(make("void")).stats.damageMult - plain.stats.damageMult, (12 - small - big) * of("void"));
  near(build(make("leap")).stats.damageReduction - plain.stats.damageReduction, -.04);
    // 倍輝：範圍內的大點（不屈的減傷 4%）失效，小點加倍。
  const guard = lit("small").map(id => chart.NODES.get(id)).filter(n => n.to === "guard").reduce((sum, n) => sum + n.per * Math.min(n.cap, SRC[n.src]), 0);
  near(plain.stats.damageReduction - build(make("bright")).stats.damageReduction, .04 - guard * of("bright"));
  // 滿月：裝備全空也以滿值計算，裝備已滿時不變。
  const none = Object.fromEntries(Object.keys(SRC).map(k => [k, 0]));
  assert.ok(build(make("moon"), none).stats.maxHpPct + build(make("moon"), none).mods.dmg > build(make(null), none).stats.maxHpPct + build(make(null), none).mods.dmg);
  near(build(make("moon")).stats.maxHpPct, plain.stats.maxHpPct); near(build(make("moon")).mods.dmg, plain.mods.dmg);
  // 階級越高越強
  stock(1); const low = build(make("focus")).mods.dmg; stock(3); const mid = build(make("focus")).mods.dmg; stock(6); assert.ok(low < mid && mid < build(make("focus")).mods.dmg);
});
test("主修等級的小點：倍輝加倍、滿月從一開始就是滿值", () => {
  stock(6);
  const row = [...chart.NODES.values()].find(n => n.region && n.src === "skill" && chart.jewelRange(`${n.region}.o`).includes(n.id));
  const hit = jewel => {
    const c = { job: row.region, cards: {}, starChart: { nodes: [], main: "main" } };
    for (const id of [row.id, `${row.region}.o`]) assert.ok(chart.take(c, id));
    if (jewel) assert.ok(chart.setJewel(c, `${row.region}.o`, jewel));
    const listeners = { damageMult: [], hit: [], cast: [], hurt: [], tick: [] }; installStar(listeners, {});
    const star = build(c).stats.ext.star;
    return rank => listeners.damageMult[0]({ time: 0, hp: 1, stats: { ext: { star: { ...star, on: new Set() } }, maxHp: 1000 }, weapons: [{ id: "main", rank }], buffs: new Map(), player: { x: 0, y: 0 } }, { x: 0, y: 0, def: {} }, { src: "main" }, false);
  };
  const plain = hit(null), bright = hit("bright"), moon = hit("moon");
  near(bright(8) - 1 - (plain(8) - 1), row.per * 8 * 1.5);
  assert.ok(moon(1) > plain(1)); near(moon(8), plain(8));
});
test("躍星：範圍內不用連線；拿掉就熄掉，退星位也會連帶退", () => {
  stock(1);
  const c = make(null), state = () => chart.starState(c);
  assert.equal(chart.route(state(), `${S}k1`).length > 1, true);
  assert.ok(chart.setJewel(c, `${S}o`, "leap"));
  assert.deepEqual(chart.route(state(), `${S}k1`), [`${S}k1`]);
  assert.ok(chart.take(c, `${S}k1`) && chart.take(c, `${S}a3`));
  assert.equal(state().spent, PATH.length + 2);
  assert.deepEqual(chart.dropped(state(), `${S}o`).sort(), [`${S}a3`, `${S}k1`, `${S}o`]);
  assert.ok(chart.dropped(state(), `${S}b1`).length > 5, "起點斷了，躍星不會自己撐著");
  assert.ok(chart.take(c, `${S}k2`)); assert.equal(chart.blocked(state(), "acolyte.k1"), "keystones", "基石上限照舊");
  const nodes = [...state().owned].filter(id => id !== `${S}s`), jewels = { [`${S}o`]: "leap" };
  assert.ok(chart.setJewel(c, `${S}o`, null));
  assert.ok(!state().owned.has(`${S}k1`) && !state().owned.has(`${S}a3`));
  chart.restore(c, nodes, jewels);
  assert.ok(state().owned.has(`${S}k1`), "復原連珠寶一起回來");
  materials = {}; assert.ok(!state().owned.has(`${S}k1`), "倉庫裡沒有這顆就不算");
});
test("一種只嵌一個、星位要點亮、沒有的不能嵌；卡片與珠寶可以同時放", () => {
  stock(1); materials.star_jewel_void = 0;
  const c = make(null, [...PATH, "bridge0.1", "bridge0.2", ...["a2", "n1", "a3", "a4", "n3", "o"].map(k => `acolyte.${k}`)]), A = "acolyte.o", B = `${S}o`;
  assert.ok(chart.starState(c).owned.has(A));
  assert.ok(chart.setJewel(c, B, "moon") && chart.setCard(c, B, 4001) && chart.setJewel(c, A, "moon"));
  assert.deepEqual(Object.keys(chart.starState(c).jewels), [A], "搬過去，不會變兩個");
  assert.deepEqual(chart.starState(c).cards, { [B]: 4001 });
  for (const [node, id] of [["mage.o", "focus"], [`${S}b1`, "focus"], [B, "void"], [B, "nope"]]) assert.equal(chart.setJewel(c, node, id), false);
  chart.reset(c); assert.deepEqual(chart.starState(c).jewels, {});
});
test("存檔被改壞不會出錯；PVP 與公會戰不生效", () => {
  stock(6);
  for (const jewels of [null, 5, "x", [], { [`${S}o`]: {} }, { "mage.o": "moon" }, { [`${S}b1`]: "moon" }, { nope: "moon" }]) { const c = make(null); c.starChart.jewels = jewels; assert.deepEqual(chart.starState(c).jewels, {}); }
  const twice = make("moon"); twice.starChart.jewels["acolyte.o"] = "moon"; assert.equal(Object.keys(chart.starState(twice).jewels).length, 1);
  for (const more of [{ pvpWeapon: {} }, { warTalentIds: [] }]) assert.equal(build(make("void", PATH, more)).stats.damageMult, 1);
});
