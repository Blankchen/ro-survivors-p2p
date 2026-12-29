// 自由練習：不改動經驗、物品、保底、任務；目標不會死；傷害計數正確。
import assert from "node:assert/strict";
import test from "node:test";
import { practiceBattle, practiceStage } from "../ro-survivors-frontend-2026-12-02/standalone-skill-test.js";
import { COUNTS, createMeter, DEFAULTS, freeBattle, freeConfig, stripped, compared } from "../ro-survivors-frontend-2026-12-02/extensions/content/practice.js";

// 假的一般戰鬥：每條會給東西的路都直接寫進 save，練習場必須全部擋下。
class Game {
  constructor(save) {
    Object.assign(this, { save, state: "playing", time: 0, enemies: [], player: { x: 0, y: 0 }, stats: { maxHp: 100 }, weapons: [{ id: "basic", tuned: true }], slots: [], passives: new Map(), passiveRank: new Map(), upBanned: new Map(),
      runItems: { grant() {} }, basicAttack: "basic", dmgLog: new Map(), dmgSince: new Map(), dmgMax: new Map(), kills: 0 });
  }
  skillDeitySkills() { return []; }
  recomputeStats() {}
  releaseKeys() {}
  grantSkills(ids) { for (const id of ids) { this.weapons.push({ id, rank: 1, effects: [], upgradeAspects: () => [], applyUpgrade() {} }); this.slots.push(id); } }
  spawnEnemy(id, _, __, at) { const enemy = { def: { id, damage: 9, exp: 50 }, ...at, hp: 1, maxHp: 1, dead: false }; this.enemies.push(enemy); return enemy; }
  gainExp(n) { this.save.exp += n; }
  collect(drop) { this.save.items.push(drop); }
  dropPickup(kind, x, y, value, ref) { this.save.items.push(ref); }
  dropGem() { this.save.exp++; }
  killEnemy(enemy) { enemy.dead = true; this.payKill(enemy); }
  payKill() { this.save.pity++; this.save.task++; this.save.exp += 50; this.save.items.push("card"); }
  logDamage(src, part, amount) { this.dmgLog.set(src, new Map([[part, (this.dmgLog.get(src)?.get(part) ?? 0) + amount]])); }
  step(dt) { this.time += dt; }
  snapshot() { this.save.run = true; return {}; }
  hit(enemy, src, amount) { this.logDamage(src, "", amount); this.recordHit?.(enemy.hp, amount); enemy.hp -= amount; if (enemy.hp <= 0) this.killEnemy(enemy); }
}
const Free = freeBattle(practiceBattle(Game, []));
const start = choice => {
  const save = { exp: 10, items: ["sword"], pity: 3, task: 1 }, before = structuredClone(save), game = new Free(save);
  game.prepare(freeConfig(["bolt", "storm"], choice), {});
  game.state = "playing"; game.nextReadout = Infinity;
  game.spawn();
  return { game, save, before };
};

test("nothing reaches the save: experience, items, pity and tasks stay the same", () => {
  const { game, save, before } = start({ count: 12 });
  for (let i = 0; i < 400; i++) { for (const enemy of game.enemies) game.hit(enemy, "bolt", 4e6); game.spawn(); game.step(1); }
  game.gainExp(500); game.dropGem(0, 0, 9); game.collect({ kind: "loot", ref: 1 }); game.dropPickup("card", 0, 0, 0, 4001);
  assert.throws(() => game.snapshot());
  assert.deepEqual(save, before);
});

test("targets never die, never fight back and are refilled at zero", () => {
  for (const count of COUNTS) {
    const { game } = start({ count });
    assert.equal(game.enemies.length, count);
    const [enemy] = game.enemies, full = enemy.maxHp;
    game.hit(enemy, "bolt", full * .6);
    assert.ok(enemy.hp < full * .5, "血量會往下掉，低血量效果才測得到");
    game.hit(enemy, "bolt", full);
    assert.deepEqual([enemy.hp, enemy.dead, enemy.damage, enemy.elite], [full, false, 0, true]);
    game.spawn();
    assert.equal(game.enemies.length, count);
  }
});

test("there is no time limit", () => {
  const { game } = start();
  game.showResults = () => assert.fail("自由練習不會自己結束");
  for (let i = 0; i < 40; i++) game.step(60);
  assert.equal(game.state, "playing");
  assert.equal(practiceStage({ map: "m" }, 12, 1e7).runLength, 1e7);
  assert.equal(practiceStage({ map: "m" }, 1).runLength, 300);
  assert.throws(() => practiceStage({ map: "m" }, 7));
});

test("the whole kit is brought along with the basic attack; the total equals the sum of the shares", () => {
  const { game } = start();
  assert.deepEqual([game.slots, game.basicAttack, game.weapons.map(w => w.id), game.weapons[0].tuned], [["bolt", "storm"], "basic", ["basic", "bolt", "storm"], true]);
  game.hit(game.enemies[0], "bolt", 300); game.hit(game.enemies[0], "storm", 100);
  const shares = [...game.dmgLog.values()].flatMap(log => [...log.values()]).reduce((a, b) => a + b, 0);
  assert.equal(game.meter.read(1).total, 400); assert.equal(shares, 400);
  game.clearDamage();
  assert.deepEqual([game.meter.read(1).total, game.dmgLog.size], [0, 0]);
});

test("the meter separates the last seconds from the average and starts over on reset", () => {
  const meter = createMeter(10);
  for (let s = 0; s < 20; s++) meter.add(s + .5, 100);
  for (let s = 20; s < 30; s++) meter.add(s + .5, 300);
  assert.deepEqual(meter.read(30), { secs: 30, total: 5000, average: 5000 / 30, recent: 300 });
  assert.equal(meter.read(45).recent, 0);
  meter.reset(45);
  assert.deepEqual(meter.read(45), { secs: 0, total: 0, average: 0, recent: 0 });
  meter.add(46.2, 50); meter.add(47.2, 150);
  assert.equal(meter.read(48).recent, 200 / 3);
});

test("unknown settings fall back to the defaults", () => {
  assert.deepEqual(freeConfig(["a"], { count: 999, cards: -1, elite: "x" }), { free: true, items: {}, skills: ["a"], path: "", count: DEFAULTS.count, cards: DEFAULTS.cards, without: "", elite: DEFAULTS.elite });
  assert.deepEqual(freeConfig([], { count: 40, cards: 0, elite: false }).count, 40);
  assert.deepEqual([freeConfig([], { path: "blade" }).path, freeConfig([], { path: 3 }).path], ["blade", ""]);
});

test("taking a source off never touches the hero, and only like-for-like runs are compared", () => {
  const hero = { cards: { 4001: 2 }, inventory: [{ uid: "a", cards: [4001, null], affixes: [{ stat: "crit", value: 1 }] }], thirdJob: { tree: { style: { nodes: ["crit.1"], kit: ["x.a"] } } } }, before = JSON.stringify(hero);
  assert.deepEqual(stripped(hero, "cards").inventory[0].cards, [null, null]);
  assert.deepEqual(stripped(hero, "affixes").inventory[0].affixes, []);
  assert.deepEqual(stripped(hero, "tree").thirdJob.tree.style, { nodes: [], kit: ["x.a"] });
  assert.equal(stripped(hero, ""), hero);
  assert.equal(JSON.stringify(hero), before);
  const all = freeConfig(["a"], {}), bare = freeConfig(["a"], { without: "cards" });
  assert.equal(compared(bare, 50), null);
  assert.equal(compared(all, 100), null);
  assert.equal(compared(bare, 50), -.5);
  assert.equal(compared(freeConfig(["a"], { without: "cards", count: 40 }), 50), null);
});
