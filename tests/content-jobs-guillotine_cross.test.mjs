import { strict as assert } from "node:assert";
import test from "node:test";
import { fakeGame, loadJob, visualIsHarmless } from "./helpers/jobs-fake-game.mjs";

const cross = await loadJob("guillotine_cross");
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${a} ≈ ${b}`);

test("Rolling Cutter stores rotations that Cross Ripper Slasher spends", () => {
  const spots = [[60, 0], [200, 0], [-200, 0], [0, 200]], game = fakeGame(cross, spots), plain = fakeGame(cross, spots);
  for (let i = 0; i < 7; i++) game.cast("rolling_cutter");
  assert.equal(game.buffValue("gxSpin"), 5);
  game.cast("cross_ripper_slasher"); game.pass(1);
  plain.cast("cross_ripper_slasher"); plain.pass(1);
  for (const [i, e] of game.enemies.entries()) near(game.on(e), plain.on(plain.enemies[i]) * 1.6);
  assert.equal(game.buffValue("gxSpin"), 0);
});

test("spare blades come back to a lone enemy at 40%", () => {
  const game = fakeGame(cross, [[100, 0]]);
  game.cast("cross_ripper_slasher"); game.pass(1);
  assert.equal(game.hits.length, 4);
  for (const h of game.hits.slice(1)) near(h.amount, game.hits[0].amount * 0.4);
});

test("Cross Impact ends with a double slash, favours poisoned prey and moves on when it falls", () => {
  const game = fakeGame(cross, [[60, 0, { maxHp: 9e6 }], [0, 80]]), poisoned = fakeGame(cross, [[60, 0, { poisonUntil: 1e9 }]]);
  game.cast("cross_impact"); game.pass(0.17);
  game.enemies[0].dead = true; game.pass(1);
  assert.equal(game.hits.length, 7);
  assert.deepEqual([...new Set(game.hits.map(h => h.enemy.name))], ["e0", "e1"]);
  near(game.hits[6].amount, game.hits[0].amount * 2);
  poisoned.cast("cross_impact");
  near(poisoned.hits[0].amount, game.hits[0].amount * 1.25);
});

test("Dark Claw marks two enemies; a spare claw tears the same one", () => {
  const game = fakeGame(cross, [[60, 0], [0, 60]]), lone = fakeGame(cross, [[60, 0]]);
  game.cast("dark_claw"); game.pass(1); lone.cast("dark_claw"); lone.pass(1);
  assert.equal(game.hits.length, 6);
  assert.ok(game.hits.every(h => h.hit.mark === 0.15 && h.hit.markTime === 6));
  near(lone.on(lone.enemies[0]), game.on(game.enemies[0]) * 1.4);
});

test("Poison Smoke follows its owner and lasts longer with talents", () => {
  const game = fakeGame(cross, [[0, 0], [600, 0]]);
  game.cast("poison_smoke");
  assert.ok(game.hits.every(h => h.enemy.name === "e0" && h.hit.poison > 0));
  game.player.x = 600; game.pass(3);
  assert.ok(game.on(game.enemies[1]) > 0);
  game.pass(9);
  const hits = game.hits.length;
  assert.equal(hits, 12);
  game.loadout.mods.third_poison_smoke = { duration: 0.5 };
  game.cast("poison_smoke"); game.pass(12);
  assert.equal(game.hits.length, 18);
});

test("Hallucination Walk is untouchable first, then evasive", () => {
  const game = fakeGame(cross, [[60, 0]]);
  game.cast("hallucination_walk");
  assert.equal(game.buffValue("immune"), 1);
  game.pass(1);
  assert.equal(game.buffValue("immune"), 0);
  assert.deepEqual([game.buffValue("flee"), game.buffValue("speed"), game.buffValue("crit")], [0.2, 0.15, 0.08]);
});

test("a party member's Guillotine Cross skills are only drawn", () => visualIsHarmless(cross, assert));
