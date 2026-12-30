// 職業路線的招式：資料對得上、兩種打法、戰鬥規則、聖物搭配、場內升級。
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const at = name => import(`../ro-survivors-frontend-2026-12-02/extensions/content/${name}`);
const S = await at("jobs/state.js"), R = await at("jobs/rules.js"), G = await at("tree/chart.js"), F = await at("tree/effects.js"), { TREES, SKILL_LIMIT, pointsAt } = await at("tree/data.js"), { POWER } = await at("tree/power.js");
const W = await at("tree/wheel.js");
const data = JSON.parse(readFileSync(new URL("../ro-survivors-frontend-2026-12-02/extensions/content/data/jobs.json", import.meta.url), "utf8"));
for (const id of Object.keys(TREES)) S.registerJob(S.defineJob(id, data.jobs[id], data.layout, (await at(`jobs/${id}.js`)).default));
const zh = (en, tw) => tw, english = en => en, name = id => `【${id}】`, emptyMod = () => ({ dmg: 0, cd: 0, area: 0, double: 0, count: 0, duration: 0, hit: {} });
const from = { guillotine_cross: "assassin", warlock: "wizard" };
const hero = (more = {}, third = {}) => ({ job: "assassin", level: 99, jobLevel: 100, talents: { x: 1 }, runSkills: ["bash"], starChart: { v: 1, nodes: [], main: "bash", skills: ["heal"] }, thirdJob: { id: "guillotine_cross", level: 70, exp: 5, talents: {}, ascend: ["cross"], ...third }, ...more });
const load = c => { const parts = { mods: {}, texts: {}, stats: [], learned: [], emptyMod, text: zh }, out = new Proxy({ ext: {} }, { get: (o, k) => o[k] ?? 0 }); F.applyTree(S.treeState(c), parts, name); parts.stats.forEach(f => f(out)); return { ...parts, out }; };

const COUNT = { warlock: 27, sorcerer: 27, minstrel: 27, mechanic: 25, genetic: 25, star_emperor: 15, soul_reaper: 15, kagerou: 12, rebellion: 12, super_novice: 20 };
test("整條職業路線的主動技能都在圖上，每招三顆小星、兩個終點", () => {
  for (const [id, tree] of Object.entries(TREES)) {
    const graph = G.treeGraph(id), lanes = new Set(tree.lanes.map(l => l[0])), skills = tree.skills.map(r => r[2]);
    assert.equal(new Set(skills).size, skills.length); assert.equal(skills.length, COUNT[id] ?? 26);
    for (const key of Object.keys(data.jobs[id].skills)) assert.ok(skills.includes(`third_${key}`), key);
    for (const [lane, tier, skill, small, ...ends] of tree.skills) {
      assert.ok(lanes.has(lane) && tier >= 1 && tier <= 3 && small.length === 3 && [...small].every(k => F.SMALL[k]) && ends.length === 2 && ends[0][0] !== ends[1][0], skill);
      for (const [, , ...rules] of ends) {
        assert.ok(rules.length && rules.some(r => r[0] !== "skill"), `${skill} 的終點只改數字`);
        for (const rule of rules) for (const key of R.skillsInRule(rule)) assert.ok(skills.includes(key), `${skill} → ${key}`);
      }
      for (const [a, b] of [[skill, `${skill}.1`], [`${skill}.1`, `${skill}.2`], [`${skill}.2`, `${skill}.3`], [`${skill}.3`, `${skill}.a`], [`${skill}.3`, `${skill}.b`]]) assert.ok(graph.links.get(a).includes(b));
    }
    for (const node of graph.nodes.values()) for (const text of [zh, english]) for (const line of F.describeNode(G.makeState(id, 70, []), node, text, name)) assert.ok(line && !/undefined|NaN/.test(line), `${node.id}: ${line}`);
    for (const key of Object.keys(POWER)) assert.ok(Object.values(TREES).some(t => t.skills.some(r => r[2] === key.split(":").pop())), key);
  }
});

test("三轉的每個終點都真的換一種打法", async () => {
  const { FORMS } = await at("jobs/forms.js");
  for (const [id, tree] of Object.entries(TREES)) for (const [, , skill, , ...ends] of tree.skills) if (skill.startsWith("third_")) {
    const cast = (await at(`jobs/${id}.js`)).default.skills[skill.slice(6)].cast.toString();
    ends.forEach(([, , ...rules], i) => { for (const r of rules) if (r[0] === "form") { assert.equal(r[1], skill); assert.equal(r[2], "ab"[i]); assert.ok(FORMS[skill]?.[r[2]] || cast.includes(`form === "${r[2]}"`), `${skill}.${r[2]}`); } });
  }
});

test("星星不重疊、不超出畫面", () => {
  const size = { start: 30, path: 13, skill: 28, small: 11, end: 20, core: 24 };
  for (const id of Object.keys(TREES)) { const g = G.treeGraph(id), all = [...g.nodes.values()];
    for (const [i, a] of all.entries()) { assert.ok(a.x > 20 && a.x < g.width - 20 && a.y > 20 && a.y < g.height - 20, a.id); for (const b of all.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > size[a.type] + size[b.type], `${a.id} 疊到 ${b.id}`); } }
});

// ───── 戰鬥規則 ─────
function arena(rules, extra = {}) {
  const listeners = { cast: [], tick: [], hurt: [], damageMult: [], hit: [], kill: [] }, fired = [], later = [];
  const make = id => ({ id, level: 1, mirrorMult: 1, timer: 5, isCasting: () => false, aim: game => game.foes[0] ? { kind: "enemy", e: game.foes[0], all: [game.foes[0]] } : null, fire(game, aim) { fired.push([id, aim?.e?.n ?? aim?.kind, Math.round(this.mirrorMult * 100) / 100]); return true; }, fireBoosted(game, aim, power) { this.mirrorMult = power; try { this.fire(game, aim); } finally { this.mirrorMult = 1; } } });
  const skills = Object.fromEntries(["a", "b", "c"].map(id => [id, { type: "aoe", create: () => make(id) }]));
  R.installRules(listeners, { skills, basic: id => id === "atk", random: () => 0, ring() {}, decal() {} }, ["a", "b"]);
  const foe = (n, x, y = 0) => ({ n, x, y, hp: 100, maxHp: 100, dead: false, def: {} });
  const game = { time: 10, stillTime: 0, player: { x: 0, y: 0 }, foes: [foe(1, 100), foe(2, 180), foe(3, 0, 200)], weapons: [], buffs: new Map(), hitElem: new Map(), dealt: [], healed: 0, pulls: 0, hiddenUntil: 0,
    stats: { areaMult: 1, ext: { rules, ...extra } }, schedule: (s, f) => later.push(f), enemiesInRadius(x, y, r) { return this.foes.filter(e => Math.hypot(e.x - x, e.y - y) <= r); }, damageEnemy(e, d, o) { this.dealt.push([e.n, Math.round(d), o.final]); }, stealLife(v) { this.healed += v; }, vortexPull() { this.pulls++; }, addBuff(k, v, s, id) { this.buffs.set(`${id}.${k}`, { value: v, until: this.time + s, total: s, skill: id }); } };
  const flush = () => { while (later.length) later.shift()(); };
  const hit = (src, dealt, e = game.foes[0], part) => { for (const f of listeners.hit) f(game, e, dealt, { src, part }); flush(); };
  return { game, listeners, fired, flush, hit, skills, mult: (src, e = game.foes[0]) => listeners.damageMult.reduce((x, f) => x * f(game, e, { src }), 1), cast: id => { for (const f of listeners.cast) f(game, { id }); flush(); }, tick: () => { for (const f of listeners.tick) f(game, .05); flush(); } };
}
test("戰鬥規則：追加、每 N 次、走路、受傷反擊、擊倒追加", () => {
  const t = arena([["after", "a", "c", .5], ["nth", "a", 2, "b", 1], ["walk", 100, "c", .4], ["hurt", 2, "b", 1], ["kill", 1, null, "c", 1]]);
  t.cast("a"); t.cast("a"); assert.deepEqual(t.fired.splice(0), [["c", 1, .5], ["c", 1, .5], ["b", 1, 1]]);
  t.tick(); for (let i = 0; i < 5; i++) { t.game.player.x += 25; t.tick(); } assert.deepEqual(t.fired.splice(0), [["c", 1, .4]]);
  t.game.player.x += 500; t.tick(); assert.deepEqual(t.fired, []);
  t.listeners.hurt[0](t.game, 5); t.listeners.hurt[0](t.game, 5); t.flush(); assert.deepEqual(t.fired.splice(0), [["b", 1, 1]]);
  t.game.foes[0].hp = 0; t.hit("x", 5); assert.equal(t.fired.length, 1);
});
test("戰鬥規則：瞬移、同時多放、回擊、聚怪；免費追加的招式不會再連鎖", () => {
  const t = arena([["blink", "a"], ["multi", "a", 2, .5], ["echo", "a", 1, .8], ["pull", "a", 200]]), w = t.skills.a.create();
  t.game.foes[0].x = 300; w.fire(t.game, { kind: "enemy", e: t.game.foes[0], all: [] }); t.flush();
  assert.ok(Math.abs(t.game.player.x - 240) < 1); assert.deepEqual(t.fired.splice(0), [["a", 1, 1], ["a", 2, .5], ["a", 3, .5], ["a", 1, .8]]); assert.equal(t.game.pulls, 1);
  w.fire(t.game, { kind: "enemy", e: t.game.foes[0], all: [] }, true); t.flush(); assert.equal(t.fired.length, 1);
});
test("戰鬥規則：倍率、站定、殘血、標記、吸血、彈射、爆炸、延長增益、立即冷卻", () => {
  const rules = [["still", "a", .5, 1], ["cull", "a", .5, 1], ["expose", "b", .2, 5], ["leech", "a", .1], ["spread", "a", 1, .5], ["burst", "a", .1], ["sustain", "c", 2], ["refresh", "a"], ["buffs", "a", { crit: .2 }, 3]], t = arena(rules, { styleMore: new Map([["a", 3]]) });
  assert.equal(t.mult("a"), 3); t.game.stillTime = 1; assert.equal(t.mult("a"), 4.5); t.game.stillTime = 9; t.game.foes[0].hp = 40; assert.equal(t.mult("a"), 12); assert.equal(t.mult("x"), 1);
  t.hit("b", 1); assert.equal(t.mult("x"), 1.2); t.hit("a", 100); assert.equal(t.game.healed, 10); assert.deepEqual(t.game.dealt.splice(0), [[2, 50, true]]);
  t.game.weapons = [{ id: "a", timer: 5 }]; t.game.buffs.set("c.damage", { until: 11, total: 8, skill: "c" }); t.game.foes[0].hp = 0; t.hit("a", 100);
  assert.equal(t.game.weapons[0].timer, .3); assert.equal(t.game.buffs.get("c.damage").until, 13); assert.ok(t.game.dealt.some(d => d[1] === 10)); t.cast("a"); assert.equal(t.game.buffs.get("a.crit").value, .2);
  t.game.pvp = true; assert.equal(t.mult("a"), 1);
});
test("沒點亮的追加招式，威力跟著出招的那一招", () => {
  const rule = Object.assign(["after", "a", "c", 1], { owner: "a" }), t = arena([rule], { styleMore: new Map([["a", 4]]) }); t.cast("a"); assert.deepEqual(t.fired, [["c", 1, 4]]);
  const u = arena([rule], { styleMore: new Map([["a", 4], ["c", 2]]) }); u.cast("a"); assert.deepEqual(u.fired, [["c", 1, 2]]);
});

// ───── 聖物搭配 ─────
test("聖物搭配：每條路線的核心聖物都存在、規則合法，穿上又點亮才生效", async () => {
  const B2 = await at("tree/bonds.js"), { LEGENDS } = await at("items/legends.js"), { sourcesOf } = await at("items/relic-codex.js");
  assert.deepEqual(Object.keys(B2.BONDS).sort(), Object.keys(TREES).sort());
  for (const [job, routes] of Object.entries(B2.BONDS)) {
    assert.deepEqual(Object.keys(routes), TREES[job].routes.filter(r => !r.classic).map(r => r.key)); assert.equal(TREES[job].routes.filter(r => r.classic).length, 1);
    for (const [key, b] of Object.entries(routes)) {
      assert.ok(LEGENDS.some(l => l.itemId === b.item) && sourcesOf(b.item).length === 2 && b.zh && b.en && b.want.length === 2, key);
      assert.equal(TREES[job].routes.find(r => r.key === key).targets[0].slice(0, -2), b.skill);
      for (const rule of b.rules) { for (const id of R.skillsInRule(rule)) assert.ok(TREES[job].skills.some(r => r[2] === id), id); for (const t of [zh, english]) assert.ok(R.describeRule(rule, t, name)); }
      const kit = W.pathKit(job, key), state = { graph: G.treeGraph(job), owned: new Set(["start", ...W.kitNodes(kit)]) };
      assert.deepEqual(B2.activeBonds(state, [b.item]), [b]); assert.deepEqual(B2.activeBonds(state, []), []); assert.deepEqual(B2.activeBonds(G.makeState(job, 70, []), [b.item]), []);
      assert.ok(B2.bondsOf(b.item).some(([j, k]) => j === job && k === key));
    }
  }
  assert.deepEqual(B2.activeBonds(null, [1291]), []); assert.equal(B2.bondOf("nope", "rain"), undefined);
});
test("星盤的場內升級：基本次數、普攻不佔卡、至少留兩招、招式少也湊滿三張", async () => {
  const U = await at("run-skills.js"), none = { reroll: 0, reroll_card: 0, banish: 0, banish_up: 0, focus: 0, revive: 0 };
  assert.equal(U.chartPerks(none, null), none); assert.deepEqual(U.chartPerks(none, ["a"]), { ...none, ...U.CHART_PERKS });
  assert.equal(U.chartPerks({ ...none, reroll: 7 }, ["a"]).reroll, 7); assert.equal(U.chartPerks(none, ["a"], id => id !== "banish").banish, 0);
  let n = 0; const weapon = (id, aspects) => ({ id, rank: 1, rollUpgrade: () => aspects.length ? { aspect: aspects[n++ % aspects.length], rarity: 0 } : null });
  const game = (lit, weapons, banned = []) => ({ loadout: { lit }, basicAttack: "atk", banished: new Set(banned), weapons: [weapon("atk", ["dmg"]), ...weapons] });
  const one = U.fillCards(game(["a"], [weapon("a", ["dmg", "cd", "area", "count"])]), []); assert.equal(one.length, 3); assert.equal(new Set(one.map(c => c.upgrade.aspect)).size, 3); assert.ok(one.every(c => c.id === "a"));
  assert.equal(U.fillCards(game(["a"], [weapon("a", ["dmg"])]), []).length, 1); assert.deepEqual(U.fillCards(game(null, []), []), []);
  const three = game(["a", "b", "c"], ["a", "b", "c"].map(id => weapon(id, ["dmg"]))); assert.ok(U.skipsCard(three, "atk") && !U.skipsCard(three, "a") && !U.skipsCard(game(null, []), "atk"));
  assert.ok(U.canBanishSkill(three, "a")); three.banished.add("a"); assert.equal(U.canBanishSkill(three, "b"), false); assert.ok(U.canBanishSkill(game(null, []), "b"));
});
