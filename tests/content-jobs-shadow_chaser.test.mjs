import { strict as assert } from "node:assert";
import test from "node:test";
import { fakeGame, loadJob, visualIsHarmless } from "./helpers/jobs-fake-game.mjs";

const chaser = await loadJob("shadow_chaser");
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${a} ≈ ${b}`);

test("Triangle Shot crosses three arrows on one enemy and each flies into one more", () => {
  const game = fakeGame(chaser, [[150, 0], [260, 0], [370, 0]]);
  game.cast("triangle_shot");
  assert.equal(game.hits.filter(h => h.enemy.name === "e0").length, 3);
  assert.equal(game.hits.filter(h => h.enemy.name === "e2").length, 0);
  game.stats.pierceChance = 1; game.cast("triangle_shot");
  assert.ok(game.hits.some(h => h.enemy.name === "e2"));
});

test("Masquerade gives a lone enemy different masks and spreads them over a group", () => {
  const kind = h => ["mark", "weaken", "slow", "blind", "stun"].filter(k => h.hit[k]).join();
  const lone = fakeGame(chaser, [[100, 0]]), group = fakeGame(chaser, [[100, 0], [0, 100], [-100, 0], [0, -100], [120, 120]]);
  lone.cast("masquerade");
  assert.equal(new Set(lone.hits.map(kind)).size, 4);
  group.cast("masquerade");
  assert.equal(new Set(group.hits.map(h => h.enemy.name)).size, 4);
  lone.loadout.mods.third_masquerade = { duration: 1, count: 1 };
  lone.cast("masquerade");
  assert.equal(lone.hits.length, 5);
  assert.equal(lone.hits.find(h => h.hit.slow).hit.slow, 12);
});

test("Fatal Menace punishes debuffed enemies and slips away only when surrounded", () => {
  const calm = fakeGame(chaser, [[60, 0], [0, 60, { weakUntil: 1e9 }]]);
  calm.cast("fatal_menace");
  near(calm.on(calm.enemies[1]), calm.on(calm.enemies[0]) * 1.25);
  assert.deepEqual([calm.player.x, calm.player.y], [0, 0]);
  const mob = Array.from({ length: 6 }, (_, i) => [90 + i * 8, i * 6 - 15]), crowd = fakeGame(chaser, mob);
  crowd.cast("fatal_menace");
  assert.ok(crowd.player.x < 0, "away from the crowd");
  assert.equal(crowd.buffValue("immune"), 1);
  const walled = fakeGame(chaser, mob);
  walled.walk = { nearestWalkable: (x, y) => [x, y], lineClear: (x, y, x2, y2) => Math.hypot(x2 - x, y2 - y) < 180 };
  walled.cast("fatal_menace");
  assert.deepEqual([walled.player.x, walled.player.y], [0, 0], "never through a wall");
});

test("Fatal Menace, Feint Bomb and Reproduce hit 3 or fewer enemies 120% harder", () => {
  for (const key of ["fatal_menace", "feint_bomb", "reproduce"]) {
    const [few, many] = [3, 4].map(n => fakeGame(chaser, Array.from({ length: n }, (_, i) => [70 + i, i])));
    for (const game of [few, many]) { game.cast(key); game.pass(1); }
    near(few.hits[0].amount, many.hits[0].amount * 2.2);
  }
});

test("Feint Bomb hides its owner, lures enemies and explodes where it was left", () => {
  const game = fakeGame(chaser, [[60, 0], [500, 0]]);
  game.cast("feint_bomb");
  assert.equal(game.hidden, 1.2);
  assert.equal(game.pulled.length, 1);
  assert.equal(game.hits.length, 0);
  game.player.x = 500; game.pass(1);
  assert.deepEqual(game.hits.map(h => h.enemy.name), ["e0"]);
});

test("Reproduce copies one of three spells with its own ailment", () => {
  const seen = [0, 0.4, 0.9].map(roll => {
    chaser.kit.roll = roll;
    const game = fakeGame(chaser, [[100, 0]]);
    game.cast("reproduce"); game.pass(2);
    assert.equal(game.hits.length, 6);
    return ["stun", "freeze", "blind"].find(k => game.hits[0].hit[k]);
  });
  chaser.kit.roll = 0.5;
  assert.deepEqual(seen, ["stun", "freeze", "blind"]);
});

test("Auto Shadow Spell adds a bolt to 20% of hits, never to its own bolts", () => {
  const game = fakeGame(chaser, [[60, 0]]), [enemy] = game.enemies;
  const strike = () => { game.hits.length = 0; game.damageEnemy(enemy, 100, { src: "basic" }); game.pass(0.3); return game.hits.length; };
  chaser.kit.roll = 0.1;
  assert.equal(strike(), 1, "closed grimoire");
  game.cast("auto_shadow_spell");
  assert.equal(strike(), 2);
  assert.equal(game.hits[1].amount, 80);
  assert.equal(game.hits[1].hit.src, "third_auto_shadow_spell");
  chaser.kit.roll = 0.5;
  assert.equal(strike(), 1);
  chaser.kit.roll = 0.1; game.pass(11);
  assert.equal(strike(), 1, "expired");
  chaser.kit.roll = 0.5;
});

test("a party member's Shadow Chaser skills are only drawn", () => visualIsHarmless(chaser, assert));
