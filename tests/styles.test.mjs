// 三轉流派：資料正確、選了就取代天賦／昇華／星盤／輔助寶石、換回去原本的配點還在。
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const at = name => import(`../ro-survivors-frontend-2026-12-02/extensions/content/${name}`);
const S = await at("jobs/state.js"), A = await at("jobs/ascend.js"), { STYLES, PERK_LEVELS, styleGrowth } = await at("jobs/styles.js"), { jobPower } = await at("jobs/balance.js");
const chart = await at("star/chart.js"), { mainSkill } = await at("star/effects.js"), { snapshotBuild, restoreBuild, describeBuild, cleanBuild } = await at("build-code.js"), { EFFECT_KINDS } = await at("jobs/effects.js");
const data = JSON.parse(readFileSync(new URL("../ro-survivors-frontend-2026-12-02/extensions/content/data/jobs.json", import.meta.url), "utf8"));
for (const id of Object.keys(STYLES)) S.registerJob(S.defineJob(id, data.jobs[id], data.layout, (await at(`jobs/${id}.js`)).default));
chart.configure({ styled: hero => !!S.styleOf(hero) });
const zh = (en, tw) => tw, emptyMod = () => ({ dmg: 0, cd: 0, area: 0, double: 0, count: 0, duration: 0, hit: {} });
const hero = (more = {}) => {
  const c = { job: "assassin", level: 99, jobLevel: 100, runSkills: ["bash"], starChart: { v: 1, nodes: [], main: "bash", skills: ["heal"], supports: ["multi"] }, thirdJob: { id: "guillotine_cross", level: 70, exp: 5, talents: {}, ascend: ["cross"] }, ...more };
  S.addTalent(c, S.thirdState(c).def.branches[0].nodes[0], 1);
  return c;
};
const load = (c, openAll = false) => {
  const parts = { mods: {}, texts: {}, stats: [], learned: [], emptyMod, text: zh }, out = new Proxy({ ext: {} }, { get: (o, k) => o[k] ?? 0 });
  A.applyStyle(c, parts, openAll); parts.stats.forEach(f => f(out));
  return { ...parts, out };
};

test("每個流派的招式、規則與說明都對得上", () => {
  for (const [id, list] of Object.entries(STYLES)) {
    const def = S.thirdDefs.get(id);
    assert.equal(list.length, 3); assert.equal(new Set(list.map(s => s.key)).size, 3);
    for (const s of list) {
      assert.ok(def.skills.has(s.main) && s.skills[0] === `third_${s.main}` && s.skills.length === 7 && s.perks.length === PERK_LEVELS.length);
      for (const key of [...Object.keys(s.mods), ...Object.keys(s.more), ...s.skills.filter(k => k.startsWith("third_")).map(k => k.slice(6))]) assert.ok(def.skills.has(key), key);
      for (const [, , ...rules] of s.perks) for (const [kind, ...rest] of rules) {
        if (kind === "final") { assert.ok(EFFECT_KINDS.finals[rest[1]] && !EFFECT_KINDS.finals[rest[1]].mod && !EFFECT_KINDS.finals[rest[1]].hit); rest.pop(); }
        for (const key of rest.filter(v => typeof v === "string")) assert.ok(def.skills.has(key), key);
      }
      const row = A.styleRow(def, s, 70, false, zh), all = [...row.boosts, ...row.perks.flatMap(p => p.lines)].join();
      assert.ok(!/undefined|NaN|[a-z]_[a-z]/.test(all), all);
    }
  }
});

test("選流派：原本的配點、昇華、星盤都不生效；換回去全部還在", () => {
  const c = hero(), before = structuredClone(c);
  assert.ok(S.setStyle(c, "blade", () => []));
  const state = S.thirdState(c);
  assert.deepEqual([state.style.key, state.points, state.spent, chart.starState(c), A.ascendState(c, true), mainSkill(c), jobPower(c)], ["blade", 0, 0, null, null, "third_rolling_cutter", state.style.power]);
  assert.equal(c.runSkills[0], "third_rolling_cutter"); assert.deepEqual(c.starChart.skills, c.runSkills);
  S.gainThirdExp(c, 10, () => 1e9); assert.deepEqual(c.thirdJob.talents, before.thirdJob.talents);
  c.runSkills = ["mine"]; assert.ok(S.setStyle(c, "venom", () => [])); assert.ok(S.setStyle(c, "blade", () => [])); assert.deepEqual(c.runSkills, ["mine"]);
  assert.ok(S.setStyle(c, null, () => []));
  assert.deepEqual([c.runSkills, c.starChart, c.thirdJob.talents, c.thirdJob.ascend, c.thirdJob.style], [before.runSkills, before.starChart, before.thirdJob.talents, before.thirdJob.ascend, undefined]);
  assert.equal(S.setStyle(c, "nope", () => []), false); assert.equal(S.setStyle(c, null, () => []), false);
});

test("已經會的技能不用點亮；帶著的技能不會同時被放逐", () => {
  const c = hero({ runBans: ["third_rolling_cutter", "x"] });
  S.setStyle(c, "blade", () => ["third_rolling_cutter"]);
  assert.ok(!c.starChart.skills.includes("third_rolling_cutter")); assert.deepEqual(c.runBans, ["x"]);
});

test("加成隨三轉等級成長，特性在 1、20、50 級解鎖", () => {
  assert.equal(styleGrowth(1), .4); assert.equal(styleGrowth(70), 1);
  const at = (level, open) => { const c = hero(); c.thirdJob.level = level; S.setStyle(c, "blade", () => []); return load(c, open); };
  assert.deepEqual([1, 19, 20, 50].map(n => at(n).out.ext.ascend.length), [1, 1, 2, 3]); assert.equal(at(1, true).out.ext.ascend.length, 3);
  assert.ok(at(70).mods.third_rolling_cutter.dmg > at(1).mods.third_rolling_cutter.dmg); assert.equal(at(1).mods.third_rolling_cutter.count, 1);
  assert.equal(at(70).learned.length, 6);
});

test("改壞的存檔與對戰配置不套用流派", () => {
  for (const bad of ["nope", 5, null, {}, "__proto__"]) { const c = hero(); c.thirdJob.style = bad; assert.equal(S.styleOf(c), null); assert.equal(load(c).learned.length, 0); }
  const c = hero(); c.thirdJob.style = "blade"; c.pvpWeapon = {}; assert.equal(S.styleOf(c), null);
});

test("流派存檔與代碼帶著流派", () => {
  const c = hero(); S.setStyle(c, "execute", () => []);
  const build = snapshotBuild(c), other = hero();
  assert.equal(describeBuild(build, zh, () => ""), "流派 處刑"); assert.deepEqual(restoreBuild(other, build, zh), []); assert.equal(S.styleOf(other).key, "execute");
  restoreBuild(other, snapshotBuild(hero()), zh); assert.equal(S.styleOf(other), null);
  assert.equal(cleanBuild({ v: 1, j: "assassin", s: [1, 1, 1, 1, 1, 1], k: build }).k.third.style, "execute");
});

test("戰鬥規則：每 N 次追加、吸血、殘血加成、爆炸、最終倍率", () => {
  const listeners = { cast: [], tick: [], hurt: [], damageMult: [], hit: [] }, log = [];
  const weapon = id => ({ id, level: 1, element: "neutral", isCasting: () => false, aim: () => ({}), fireBoosted: (g, a, x) => log.push(`${id} ${x}`) });
  A.installAscend(listeners, { skills: new Proxy({}, { get: (_, id) => ({ type: "aoe", create: () => weapon(id) }) }), basic: () => false });
  const foe = (hp, x) => ({ x, y: 0, hp, maxHp: 1000, dead: hp <= 0, def: {} }), dead = foe(0, 0), near = foe(1000, 9);
  const game = { time: 0, buffs: new Map(), weapons: [], hitElem: new Map(), schedule: (s, run) => run(), stealLife: v => log.push(`steal ${v}`), enemiesInRadius: () => [dead, near], damageEnemy: (e, d) => log.push(`boom ${d}`),
    stats: { ext: { ascend: [["nth", "a", 3, "b", 1], ["leech", "a", .1], ["cull", "a", .35, .5], ["burst", "a", .1]], styleMore: new Map([["third_a", 2]]) } } };
  for (let i = 0; i < 7; i++) listeners.cast[0](game, { id: "third_a" });
  assert.deepEqual(log.splice(0), ["third_b 1", "third_b 1"]);
  const mult = (e, hit) => listeners.damageMult[0](game, e, hit);
  assert.deepEqual([mult(near, { src: "third_a" }), mult(foe(300, 0), { src: "third_a" }), mult(near, { src: "other" }), mult(near, { src: "third_a", final: true })], [2, 3, 1, 1]);
  listeners.hit[0](game, dead, 50, { src: "third_a" }); assert.deepEqual(log.splice(0), ["steal 5", "boom 100"]);
  game.pvp = true; assert.equal(mult(near, { src: "third_a" }), 1); listeners.hit[0](game, dead, 50, { src: "third_a" }); assert.deepEqual(log, []);
});
