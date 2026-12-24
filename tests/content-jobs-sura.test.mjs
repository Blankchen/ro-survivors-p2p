import { strict as assert } from "node:assert";
import test from "node:test";
import { fakeGame, loadJob, visualIsHarmless } from "./helpers/jobs-fake-game.mjs";

const sura = await loadJob("sura");
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${a} ≈ ${b}`);

test("spirit spheres gather every 3 s up to 5, only for a Sura with a skill that uses them", () => {
  const game = fakeGame(sura, []);
  game.pass(1); assert.equal(game.buffValue("suraKi"), 1);
  game.pass(3); assert.equal(game.buffValue("suraKi"), 2);
  game.pass(30); assert.equal(game.buffValue("suraKi"), 5);
  const other = fakeGame(sura, []); other.stats.ext.thirdJob = "warlock";
  other.pass(10); assert.equal(other.buffs.size, 0);
  const roar = fakeGame(sura, [], ["howling_of_lion"]);
  roar.pass(10); assert.equal(roar.buffs.size, 0);
});

test("Sky Net Blow spends the spheres on its last wave", () => {
  const game = fakeGame(sura, [[60, 0]], ["skynet_blow"]);
  game.addChargeBuff("suraKi", 4, "", 5);
  game.stats.ext.thirdJob = ""; // no new spheres between the waves
  game.cast("skynet_blow"); game.pass(1);
  assert.equal(game.hits.length, 3);
  near(game.hits[1].amount, game.hits[0].amount);
  near(game.hits[2].amount, game.hits[0].amount * 1.8);
});

test("Raising Dragon fills the spheres and readies Sky Net Blow", () => {
  const game = fakeGame(sura, [[60, 0]]);
  game.weapon("skynet_blow").timer = 6;
  game.cast("raising_dragon");
  assert.equal(game.buffValue("suraKi"), 5);
  assert.ok(game.weapon("skynet_blow").timer <= 0.3);
  assert.ok(game.buffValue("haste") > 0 && game.buffValue("damage") > 0);
});

test("Rampage Blaster grows with spheres and its extra blast hits another group", () => {
  const spots = [[100, 0], [110, 10], [-200, 0]], empty = fakeGame(sura, spots), full = fakeGame(sura, spots);
  full.addChargeBuff("suraKi", 5, "", 5);
  empty.cast("rampage_blaster"); full.cast("rampage_blaster");
  near(full.on(full.enemies[0]), empty.on(empty.enemies[0]) * 1.6);
  assert.equal(full.buffValue("suraKi"), 0);
  assert.equal(empty.on(empty.enemies[2]), 0);
  empty.loadout.mods.third_rampage_blaster = { count: 2 };
  empty.cast("rampage_blaster"); empty.pass(1);
  assert.ok(empty.on(empty.enemies[2]) > 0);
});

test("Howling of Lion gathers one sphere per enemy, stuns regular ones and slows bosses", () => {
  const game = fakeGame(sura, [[60, 0], [0, 60], [0, -60, { boss: true }]]);
  game.cast("howling_of_lion");
  assert.equal(game.buffValue("suraKi"), 3);
  assert.deepEqual(game.hits.map(h => [h.hit.stun, h.hit.slow]), [[1.4, undefined], [1.4, undefined], [undefined, 6]]);
});

test("Tiger Cannon burns HP, hits harder when hurt and splashes", () => {
  const spots = [[60, 0, { maxHp: 9e6 }], [90, 30]], well = fakeGame(sura, spots), hurt = fakeGame(sura, spots);
  hurt.hp = 200;
  well.cast("tiger_cannon"); hurt.cast("tiger_cannon");
  assert.equal(well.hp, 960);
  near(hurt.on(hurt.enemies[0]), well.on(well.enemies[0]) * 1.4);
  near(well.on(well.enemies[1]), well.on(well.enemies[0]) * 0.35);
  hurt.hp = 1; hurt.cast("tiger_cannon");
  assert.equal(hurt.hp, 1, "never kills its user");
});

test("Knuckle Arrow stops after 3 enemies unless it pierces", () => {
  const row = Array.from({ length: 5 }, (_, i) => [60 + i * 60, 0, { boss: i === 1 }]), game = fakeGame(sura, row);
  game.cast("knuckle_arrow");
  assert.deepEqual(game.hits.map(h => h.enemy.name), ["e0", "e1", "e2"]);
  near(game.hits[1].amount, game.hits[0].amount * 1.3);
  game.stats.pierceChance = 1;
  game.cast("knuckle_arrow");
  assert.equal(game.hits.length, 5);
});

test("a party member's Sura skills are only drawn", () => visualIsHarmless(sura, assert));
