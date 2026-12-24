import { strict as assert } from "node:assert";
import test from "node:test";
import { createThirdSkills } from "../ro-survivors-frontend-2026-12-02/extensions/content/jobs/skills.js";
import job, { isDancer } from "../ro-survivors-frontend-2026-12-02/extensions/content/jobs/minstrel.js";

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
    time: 1, hp: 100, stats: { maxHp: 100, areaMult: 1, ext: { thirdJob: "minstrel" } }, loadout: { mods: {} }, buffs: new Map(), weapons: [], hits: [], shared: [], enemies,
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

test("male and female bodies are told apart, and both perform the same damage", () => {
  const body = oy => ({ sprite: { sheets: { body: { frames: [{ oy }] } } } });
  assert.deepEqual([60, 61, 63, 64].map(oy => isDancer(body(oy))), [true, true, false, false]);
  assert.equal(isDancer(undefined), false);
  const totals = [60, 64].map(oy => { const game = battle([foe(100, 0)]); Object.assign(game.player, body(oy)); use("metallic_sound", game); return game.hits.map(h => h.damage); });
  assert.deepEqual(totals[0], totals[1]);
  for (const g of ["m", "f"]) assert.match(job.names[g].zh, /[一-鿿]/);
});

test("severe rainstorm keeps pouring and drifts after its prey", () => {
  const still = foe(100, 0), away = foe(200, 0), game = battle([still, away]);
  use("severe_rainstorm", game, 0.1);
  still.dead = true;
  away.x = 230;
  game.run(20);
  assert.equal(game.hits.filter(h => h.e === still).length, 1);
  assert.ok(game.hits.some(h => h.e === away));
});

test("great echo reaches farther each time and builds up on enemies hit again", () => {
  const close = foe(100, 0), far = foe(200, 0), game = battle([close, far]);
  use("great_echo", game);
  const at = e => game.hits.filter(h => h.e === e).map(h => h.damage);
  assert.equal(at(close).length, 3);
  assert.equal(at(far).length, 1);
  near(at(close)[2] / at(close)[0], 1.6);
});

test("reverberation pulls enemies in, then blows them away", () => {
  const game = battle([foe(100, 0), foe(130, 20)]);
  use("reverberation", game);
  const knocks = game.hits.map(h => h.info.knock);
  assert.ok(knocks.slice(0, 2).every(k => k < 0) && knocks.slice(2).every(k => k > 0));
});

test("metallic sound grows louder and punishes stunned enemies", () => {
  const damage = more => { const game = battle([foe(100, 0, more)]); use("metallic_sound", game); return game.hits.map(h => h.damage); };
  const calm = damage({});
  near(calm[1] / calm[0], 1.15);
  near(damage({ stunUntil: 99 })[0] / calm[0], 1.5);
});

test("songs help the party and never replace a stronger blessing", () => {
  const game = battle([foe(100, 0)], { standaloneParty: true, hp: 50 });
  game.addBuff("blessing", 0.3, 60, "blessing");
  use("windmill_rush", game, 1);
  assert.equal(game.buffs.get("blessing").value, 0.3);
  assert.deepEqual(game.shared[0].buffs.map(b => b[0]), ["blessing"]);
  use("frigg_song", game, 1);
  assert.ok(game.healed > 0);
  assert.ok(game.shared.some(p => p.heal > 0) && game.shared.some(p => p.buffs?.[0][0] === "regen"));
});
