import { strict as assert } from "node:assert";
import test from "node:test";
import { createThirdSkills } from "../ro-survivors-frontend-2026-12-02/extensions/content/jobs/skills.js";
import job from "../ro-survivors-frontend-2026-12-02/extensions/content/jobs/ranger.js";

// 用真的技能元件加上最小的假戰場，只檢查每招特有的行為。
class Weapon {
  constructor(id) { this.id = id; this.level = 1; this.timer = 0; }
  mod(game) { return game.loadout.mods[this.id] ?? { dmg: 0, area: 0, count: 0, duration: 0, cd: 0, hit: {} }; }
  power() { return 1; }
}
const none = () => null, fx = { str: none, sheet: none, sparks: none, impact: none, beam: none, slash: none, tex: none };
const kit = { Weapon, text: (en, zh) => zh, sound() {}, random: () => 0.5, ring() {}, decal() {}, fx };
const foe = (x, y, more = {}) => ({ x, y, maxHp: 1000, hp: 1000, def: { radius: 20 }, dead: false, hiddenUntil: 0, stunUntil: 0, freezeUntil: 0, slowUntil: 0, ...more });
function battle(enemies, more = {}) {
  const queue = [], game = {
    time: 1, hp: 100, stats: { maxHp: 100, areaMult: 1, ext: { thirdJob: "ranger" } }, loadout: { mods: {} }, buffs: new Map(), weapons: [], hits: [], shared: [], enemies,
    player: { x: 0, y: 0, cast() {}, attack() {} }, fxRoom: () => false, addFx() {}, shake() {},
    enemiesInRadius: (x, y, r) => enemies.filter(e => !e.dead && Math.hypot(e.x - x, e.y - y) <= r),
    schedule: (s, run) => queue.push([game.time + s, run]), addBuff: (k, value, s, skill) => game.buffs.set(["damage", "speed", "crit", "reduction"].includes(k) ? `${skill}.${k}` : k, { value, until: game.time + s, skill }),
    damageEnemy(e, damage, info) { game.hits.push({ e, damage, info, at: game.time }); }, applyStatus() {},
    healPlayer(n) { game.healed = (game.healed ?? 0) + n; game.hp = Math.min(game.stats.maxHp, game.hp + n); }, shareParty: p => game.shared.push(p),
    run(seconds) { const end = game.time + seconds; for (;;) { queue.sort((a, b) => a[0] - b[0]); if (!queue.length || queue[0][0] > end) break; const [at, go] = queue.shift(); game.time = at; go(); } game.time = end; },
    ...more };
  return game;
}
function use(key, game, seconds = 20) {
  const registry = {};
  createThirdSkills(kit)(registry, { damage: 100, cooldown: 10, ...job.skills[key], id: `third_${key}` });
  const weapon = registry[`third_${key}`].create();
  game.weapons.push(weapon);
  const fired = weapon.fire(game);
  weapon.timer = 10;
  game.run(seconds);
  return { weapon, fired };
}
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);

test("teammates' casts are drawn without touching the battle", () => {
  for (const key of Object.keys(job.skills)) {
    const game = battle([foe(60, 0)], { hp: 10 }), registry = {};
    createThirdSkills(kit)(registry, { damage: 100, cooldown: 10, ...job.skills[key], id: `third_${key}` });
    assert.equal(registry[`third_${key}`].create().fire(game, { kind: "ground", x: 60, y: 0, r: 100 }, true), true, key);
    game.run(20);
    assert.deepEqual([game.hits.length, game.buffs.size, game.shared.length, game.hp], [0, 0, 0, 10], key);
  }
});

test("arrow storm re-aims at the crowd and focuses its damage on the center", () => {
  const a = foe(100, 0), b = foe(130, 0), c = foe(-250, 0), game = battle([a, b, c]);
  game.schedule(0.1, () => { a.dead = b.dead = true; });
  use("arrow_storm", game);
  assert.equal(game.hits.filter(h => h.e === c).length, 2);
  const first = game.hits.filter(h => h.at === 1);
  near(Math.min(...first.map(h => h.damage)) / Math.max(...first.map(h => h.damage)), 0.12);
});

test("cluster bomb scatters bomblets after the blast", () => {
  const game = battle([foe(100, 0), foe(130, 0), foe(100, 70)]);
  use("cluster_bomb", game);
  const times = [...new Set(game.hits.map(h => h.at.toFixed(2)))];
  assert.equal(times.length, 2);
});

test("electric shocker holds first, then shocks and slows", () => {
  const game = battle([foe(100, 0)]);
  use("electric_shocker", game);
  assert.equal(game.hits.length, 8);
  assert.equal(game.hits[0].info.stun, 1.5);
  assert.ok(game.hits.slice(1).every(h => h.info.slow === 1 && !h.info.stun));
});

test("the warg moves on when its prey falls, and basic hits call it back sooner", () => {
  const boss = foe(100, 0, { maxHp: 9e9 }), other = foe(-200, 0), game = battle([boss, other], { basicAttack: "atk_bow" });
  game.schedule(0.1, () => { boss.dead = true; });
  const { weapon } = use("warg_strike", game);
  assert.deepEqual(game.hits.map(h => h.e), [boss, other]);
  job.hooks.hit(game, other, 10, { src: "atk_bow" });
  near(weapon.timer, 9.85);
  job.hooks.hit(game, other, 10, { src: "atk_bow", part: "Eco" });
  near(weapon.timer, 9.85);
});

test("aimed bolt pierces three enemies in line and punishes disabled ones", () => {
  const line = [foe(80, 0), foe(140, 5), foe(200, 0, { stunUntil: 99, maxHp: 5000 }), foe(260, 0), foe(100, 200)], game = battle(line);
  use("aimed_bolt", game);
  assert.deepEqual(game.hits.map(h => h.e), line.slice(0, 3));
  near(game.hits[2].damage / game.hits[0].damage, 2);
});

test("fear breeze adds arrows only to ranged physical hits and never chains", () => {
  const e = foe(100, 0), game = battle([e]), random = Math.random;
  use("fear_breeze", game, 1);
  game.weapons.push({ id: "bow", tags: ["physical", "ranged"] }, { id: "sword", tags: ["physical", "melee"] });
  Math.random = () => 0;
  try {
    job.hooks.hit(game, e, 100, { src: "bow" });
    job.hooks.hit(game, e, 100, { src: "sword" });
    job.hooks.hit(game, e, 100, { src: "bow", part: "Eco" });
    game.run(1);
    assert.deepEqual(game.hits.map(h => h.damage), [45]);
    game.run(20);
    job.hooks.hit(game, e, 100, { src: "bow" });
    game.run(1);
    assert.equal(game.hits.length, 1);
  } finally { Math.random = random; }
});
