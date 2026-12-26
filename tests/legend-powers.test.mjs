import assert from "node:assert/strict";
import test from "node:test";
import { LEGENDS, legendAffixes } from "../ro-survivors-frontend-2026-12-02/extensions/content/items/legends.js";
import { POWERS, SRC, applyLegends, describePower, installLegends, legendCooldown, legendCrit, legendDodge, legendNoCrit, powerOf } from "../ro-survivors-frontend-2026-12-02/extensions/content/items/legend-powers.js";

const item = id => ({ itemId: id, affixes: legendAffixes(LEGENDS.find(l => l.itemId === id), 4) });
const L = { damageMult: [], hit: [], cast: [], kill: [], tick: [], hurt: [] };
let roll = 0;
installLegends(L, { basic: id => id === "basic", ring() {}, decal() {}, random: () => roll });

function battle(...worn) {
  const stats = { atk: 100, matk: 50, maxHp: 1000, maxHpPct: 0, speedMult: 1, flee: 0, armor: 10, areaMult: 1, ext: {} }, list = [];
  applyLegends(worn.map(item), list);
  for (const run of list) run(stats);
  const game = { stats, time: 100, hp: 1000, stillTime: 0, player: { x: 0, y: 0, dead: false }, basicAttack: "basic", hitElem: new Map(), queue: [], log: [], enemies: [], healed: 0,
    schedule(wait, run) { this.queue.push([this.time + wait, run]); },
    damageEnemy(e, damage, hit) { this.log.push([e, damage, hit]); },
    enemiesInRadius: () => game.enemies, nearestEnemies: () => game.enemies, healPlayer: v => { game.healed += v; },
    pass(seconds) { const end = this.time + seconds; while (this.time < end - 1e-9) { this.time += .05; for (const row of this.queue.filter(([at]) => at <= this.time)) { this.queue.splice(this.queue.indexOf(row), 1); row[1](); } for (const run of L.tick) run(this); } } };
  return game;
}
const enemy = (more = {}) => ({ x: 100, y: 0, hp: 500, maxHp: 1000, dead: false, def: {}, ...more });
const mult = (game, e, hit = { src: "fire" }, crit = false) => Math.round(L.damageMult[0](game, e, hit, crit) * 1000) / 1000;
const hurt = (game, damage) => L.hurt[0](game, damage);
const skill = { id: "fire", type: "attack", timer: 5, isCasting: () => false, aim: () => ({}), fireBoosted(game, aim, power) { this.shots = (this.shots ?? 0) + power; } };

test("每件聖物都有一個特效，效果與代價都寫清楚", () => {
  assert.deepEqual(Object.keys(POWERS).map(Number).sort(), LEGENDS.map(l => l.itemId).sort());
  for (const { itemId } of LEGENDS) for (const text of [(en, zh) => zh, en => en]) {
    const { line, bad } = describePower(powerOf(item(itemId)), text);
    assert.ok(line && bad, `${itemId}`);
  }
  assert.equal(powerOf({ itemId: 1139, affixes: [{ stat: "str", value: 3 }] }), null, "一般裝備沒有特效");
});
test("傷害加成相加，同一件只算一次，特效傷害不再觸發特效", () => {
  const boss = enemy({ def: { boss: "mvp" } });
  assert.equal(mult(battle(1185), boss), 1.2);
  assert.equal(mult(battle(1185, 1185), boss), 1.2);
  assert.equal(mult(battle(1185, 1237), boss), 1.38);
  assert.equal(mult(battle(1185), boss, { src: SRC }), 1);
  assert.equal(mult(battle(1185), boss, { src: "fire", final: true }), 1);
  assert.equal(mult(battle(5002, 1185, 2524), boss), 1.26, "王者看其他聖物的件數");
});
test("PVP 與公會戰不生效", () => {
  const game = Object.assign(battle(2153, 2621), { pvp: true });
  assert.equal(mult(game, enemy()), 1);
  assert.equal(legendNoCrit(game), false);
  assert.equal(legendCooldown(game, skill), 1);
});
test("噬魂：擊倒疊層、六秒後消散", () => {
  const game = battle(1139);
  for (let i = 0; i < 20; i++) L.kill[0](game, enemy());
  assert.equal(mult(game, enemy()), 1.18);
  game.pass(6.1);
  assert.equal(mult(game, enemy()), 1);
});
test("絕影：閃避後必定暴擊 1.5 秒", () => {
  const game = battle(1291);
  assert.equal(legendCrit(game), 0);
  legendDodge(game);
  assert.equal(legendCrit(game), 1);
  game.pass(1.6);
  assert.equal(legendCrit(game), 0);
});
test("星隕、天啟、撼地：施放攻擊技能時觸發，普通攻擊與增益不算", () => {
  const star = battle(1614), e = enemy();
  star.enemies = [e];
  L.cast[0](star, { id: "basic", type: "attack" }); L.cast[0](star, { id: "bless", type: "buff" });
  assert.equal(star.queue.length, 0);
  L.cast[0](star, skill); L.cast[0](star, skill);
  star.pass(.5);
  assert.deepEqual(star.log.map(([, damage]) => damage), [50]);
  assert.equal(legendCooldown(star, skill), 1.08);
  const twice = battle(1551); skill.shots = 0;
  L.cast[0](twice, skill); L.cast[0](twice, skill); twice.pass(.3);
  assert.equal(skill.shots, 1);
  const quake = battle(1387); quake.enemies = [e];
  for (let i = 0; i < 15; i++) L.cast[0](quake, skill);
  quake.pass(.1);
  assert.equal(quake.log.length, 1);
});
test("爆發以五秒內最重一擊為準，過期就換新的", () => {
  const star = battle(1614);
  star.enemies = [enemy()];
  L.hit[0](star, enemy(), 9000, { src: "fire", part: "Zona" }); L.hit[0](star, enemy(), 4000, { src: "fire" }); L.hit[0](star, enemy(), 99999, { src: SRC }); L.hit[0](star, enemy(), 99999, { src: "fire", final: true });
  L.cast[0](star, skill); star.pass(.5);
  assert.deepEqual(star.log.map(([, damage, hit]) => [damage, hit.final]), [[4500, true]]);
  star.pass(12); L.hit[0](star, enemy(), 2000, { src: "fire" }); L.cast[0](star, skill); star.pass(.5);
  assert.equal(star.log.at(-1)[1], 1000);
});
test("不滅：致命傷留住並回血，九十秒內只有一次", () => {
  const game = battle(2375);
  game.hp = 50;
  assert.equal(hurt(game, 40), 40);
  assert.equal(hurt(game, 80), 1);
  assert.equal(game.hp, 301);
  assert.equal(hurt(game, 999), 999);
  const both = battle(2375, 1866);
  both.hp = 105;
  assert.equal(hurt(both, 100), 1, "先算加重的傷害再判斷致命");
});
test("血薔薇：反擊並回血，受傷加重", () => {
  const game = battle(5548);
  game.enemies = [enemy()];
  assert.equal(hurt(game, 100), 108);
  game.pass(.2);
  assert.equal(game.healed, 30);
  assert.equal(game.log.length, 1);
});
test("夜棘：多次命中累積成一份毒，總量等於傷害的 15%", () => {
  const game = battle(1970), e = enemy({ hp: 1e9 });
  for (let i = 0; i < 10; i++) L.hit[0](game, e, 1000, { src: "fire" });
  assert.equal(game.queue.length, 1);
  game.pass(30);
  const total = game.log.reduce((n, [, damage]) => n + damage, 0);
  assert.ok(Math.abs(total - 1500) < 10, `${total}`);
  assert.equal(game.queue.length, 0);
});
test("破軍、死線、鎮魂、疾風", () => {
  const army = battle(1846), e = enemy();
  assert.equal(mult(army, e), .94);
  for (let i = 0; i < 30; i++) L.hit[0](army, e, 5, { src: "fire" });
  assert.equal(mult(army, e), 1.21);
  assert.equal(mult(battle(13175), enemy({ hp: 200 })), 1.45);
  const soul = battle(1912); soul.enemies = [enemy(), enemy(), enemy()];
  L.kill[0](soul, enemy()); L.kill[0](soul, enemy()); soul.pass(.2);
  assert.equal(soul.log.length, 2);
  const wind = battle(2475); wind.enemies = [enemy()];
  for (let i = 0; i < 80; i++) { wind.player.x += 10; wind.pass(.05); }
  wind.pass(.2);
  assert.equal(wind.log.length, 1);
});
