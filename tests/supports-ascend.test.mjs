// 輔助寶石與三轉昇華：格數、互斥、存檔清理、說明與作用。
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as S from "../ro-survivors-frontend-2026-12-02/extensions/content/star/supports.js";
import * as A from "../ro-survivors-frontend-2026-12-02/extensions/content/jobs/ascend.js";
import * as state from "../ro-survivors-frontend-2026-12-02/extensions/content/jobs/state.js";

const data = JSON.parse(readFileSync(new URL("../ro-survivors-frontend-2026-12-02/extensions/content/data/jobs.json", import.meta.url), "utf8"));
const traits = { bash: ["dmg", "attack", "repeat", "count", "area"], heal: ["cd", "duration"] };
let third = false;
S.configureSupports({ main: c => c.starChart?.main ?? null, third: () => third, traits: id => new Set(traits[id] ?? []) });
const hero = (supports, main = "bash", more) => ({ starChart: { main, supports }, ...more }), ids = c => S.activeSupports(c).map(s => s.id), zh = (en, tw) => tw;
const emptyMod = () => ({ dmg: 0, cd: 0, area: 0, double: 0, count: 0, duration: 0, hit: {} });

test("輔助：二轉 2 格、三轉 3 格，滿了要先拿下", () => {
  const c = hero([]);
  assert.ok(S.toggleSupport(c, "multi")); assert.ok(S.toggleSupport(c, "chain"));
  assert.equal(S.supportBlocked(c, "bleed"), "full"); assert.equal(S.toggleSupport(c, "bleed"), false);
  third = true; assert.ok(S.toggleSupport(c, "bleed")); assert.deepEqual(ids(c), ["multi", "chain", "bleed"]);
  assert.ok(S.toggleSupport(c, "chain")); assert.deepEqual(ids(c), ["multi", "bleed"]);
});
test("輔助：互斥、對主修沒用、沒選主修都嵌不了；換主修後存檔還在", () => {
  const c = hero(["wide"]);
  assert.equal(S.supportBlocked(c, "focus"), "clash"); assert.equal(S.supportBlocked(c, "lasting"), "unfit"); assert.equal(S.supportBlocked(hero([], null), "multi"), "main");
  c.starChart.main = "heal"; assert.deepEqual(ids(c), []); assert.deepEqual(c.starChart.supports, ["wide"]);
  c.starChart.main = "bash"; assert.deepEqual(ids(c), ["wide"]);
});
test("輔助：存檔被改壞只留合法的；PVP 與公會戰不套用", () => {
  assert.deepEqual(ids(hero(["nope", "wide", "wide", "focus", null, "multi", "chain", "bleed"])), ["wide", "multi", "chain"]);
  for (const bad of [null, 5, "wide", {}]) assert.deepEqual(ids(hero(bad)), []);
  assert.deepEqual(ids(hero(["multi"], "bash", { pvpWeapon: {} })), []); assert.deepEqual(ids(hero(["multi"], "bash", { warTalentIds: [] })), []);
});
function world(supports) {
  const mods = {}, stats = [], out = { ext: {} }, listeners = { damageMult: [], hit: [], hurt: [] }, log = [];
  S.applySupports(hero(supports), { mods, texts: {}, stats, emptyMod, text: zh }); stats.forEach(f => f(out)); S.installSupports(listeners);
  const enemy = { x: 0, y: 0, hp: 500, maxHp: 1000, def: {} }, other = { x: 9, y: 0, hp: 1000, maxHp: 1000, def: {} }, weapon = { id: "bash", isCasting: () => false, aim: () => ({}), fireBoosted: (g, a, x) => log.push(`free ${x}`) };
  const game = { time: 10, stats: out, weapons: [weapon], enemiesInRadius: () => [enemy, other], damageEnemy: (e, d, o) => log.push(`${o.part} ${Math.round(d)}`), stealLife: v => log.push(`steal ${v}`), schedule: (s, run) => run() };
  return { mods, game, enemy, log, weapon, mult: src => listeners.damageMult[0](game, enemy, { src }), hit: () => listeners.hit[0](game, enemy, 100, { src: "bash" }), hurt: () => listeners.hurt[0](game, 5) };
}
test("輔助：只影響主修；連鎖、爆炸、處決、吸血、反擊都有作用", () => {
  let w = world(["multi", "heavy"]); assert.equal(w.mods.bash.count, 2); assert.ok(Math.abs(w.mult("bash") - .55 * 1.7) < 1e-9); assert.equal(w.mult("x"), 1); assert.equal(S.supportCooldown(w.game, w.weapon), 1.5); assert.equal(S.supportCooldown(w.game, { id: "x" }), 1);
  w.game.pvp = true; assert.equal(w.mult("bash"), 1);
  w = world(["chain"]); w.hit(); w.hit(); assert.deepEqual(w.log, ["Rebote 40"]);
  w = world(["burst"]); w.hit(); assert.deepEqual(w.log, []); w.enemy.hp = 0; w.hit(); assert.deepEqual(w.log, ["Estallido 100"]);
  w = world(["cull"]); w.enemy.hp = 1000; assert.equal(w.mult("bash"), .8); w.enemy.hp = 50; assert.equal(w.mult("bash"), 1.5); w.hit(); assert.deepEqual(w.log, ["Remate 3000"]);
  w = world(["drain"]); w.hit(); assert.deepEqual(w.log, ["steal 4"]);
  w = world(["vengeance"]); assert.equal(w.hurt(), 5); w.hurt(); assert.deepEqual(w.log, ["free 0.7"]);
});

// ───── 昇華 ─────
const def = state.defineJob("rune_knight", data.jobs.rune_knight, data.layout, { skills: Object.fromEntries(Object.keys(data.jobs.rune_knight.skills).map(k => [k, { cast() {} }])) });
state.registerJob(def);
const knight = more => ({ job: "knight", thirdJob: { id: "rune_knight", level: 70, exp: 0, talents: {}, ...more } });

test("昇華：每個三轉職業 4 個，招式都存在，說明沒有空白", () => {
  assert.deepEqual(Object.keys(A.ASCENDANCIES).sort(), Object.keys(data.jobs).sort());
  for (const [id, rows] of Object.entries(A.ASCENDANCIES)) {
    assert.equal(rows.length, 4); assert.equal(new Set(rows.map(r => r[0])).size, 4);
    const skills = Object.keys(data.jobs[id].skills);
    for (const [key, , , ...rules] of rows) for (const rule of rules) for (const s of rule.slice(1).filter(x => typeof x === "string")) assert.ok(skills.includes(s), `${id}.${key} ${s}`);
  }
  for (const row of A.ascendRows(def, zh)) for (const line of row.lines) assert.doesNotMatch(line, /undefined|NaN/);
});
test("昇華：Lv 20、50 各開一格，測試期全開；選滿要先退；存檔被改壞只留合法的", () => {
  assert.deepEqual([1, 20, 49, 50, 70].map(level => A.ascendSlots(level, false)), [0, 1, 1, 2, 2]); assert.equal(A.ascendSlots(1, true), 2);
  const c = knight();
  assert.ok(A.toggleAscend(c, "runes")); assert.ok(A.toggleAscend(c, "giant")); assert.equal(A.toggleAscend(c, "dragon"), false); assert.equal(A.toggleAscend(c, "meteors"), false);
  assert.ok(A.toggleAscend(c, "runes")); assert.deepEqual(c.thirdJob.ascend, ["giant"]);
  assert.deepEqual(A.ascendState(knight({ ascend: ["x", "runes", "runes", "giant", "dragon"] })).picked, ["runes", "giant"]);
  for (const ascend of [null, 3, "runes"]) assert.deepEqual(A.ascendState(knight({ ascend })).picked, []);
  assert.equal(A.ascendState({ ...knight(), pvpWeapon: {} }), null); assert.equal(A.ascendState({ ...knight(), warTalentIds: [] }), null);
});
test("昇華：配點、重置、升級都不會弄丟選擇", () => {
  const c = knight({ level: 60, ascend: ["runes"] });
  state.recommend(c, 0); state.gainThirdExp(c, 1e6, () => 100); state.resetTalents(c);
  assert.deepEqual(c.thirdJob.ascend, ["runes"]); assert.equal(c.thirdJob.level, 70);
});
