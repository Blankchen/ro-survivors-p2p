import { strict as assert } from "node:assert";
import test from "node:test";
import { simulate, replayIsHarmless } from "./helpers/jobs1-sim.mjs";
const sim = await simulate("warlock"), { game, cast, total } = sim;

test("comet lands after a delay and is strongest at its core", () => {
  const g = game([100, 0], [100, 10], [100, 200]);
  cast(g, "comet");
  assert.equal(g.hits.length, 0);
  g.wait(1);
  const [core, , rim] = g.enemies.map(e => total(g, e));
  assert.ok(Math.abs(rim / core - 0.65) < 1e-9);
  assert.ok(g.hits.every(h => h.mark >= 0.1));
});

test("each extra crimson rock falls on another enemy", () => {
  const g = game([100, 0], [-300, 0]);
  cast(g, "crimson_rock");
  g.wait(1);
  assert.equal(new Set(g.hits.map(h => h.e)).size, 1);
  const more = game([100, 0], [-300, 0]);
  cast(more, "crimson_rock", { count: 1 });
  more.wait(1);
  assert.equal(new Set(more.hits.map(h => h.e)).size, 2);
});

test("spheres of all four elements circle the player, then burst on nearby enemies", () => {
  const g = game([105, 0]);
  cast(g, "summon_spheres");
  g.wait(6.8);
  const orbit = g.hits.length;
  assert.ok(orbit > 10);
  for (const key of ["bleed", "slow", "stun", "weaken"]) assert.ok(g.hits.some(h => h[key]), key);
  g.wait(1);
  const burst = g.hits.slice(-4);
  assert.ok(burst.every(h => h.damage > g.hits[0].damage * 10));
  const count = g.hits.length;
  g.wait(3);
  assert.equal(g.hits.length, count);
});

test("spheres follow a moving player", () => {
  const g = game([100, 0], [1105, 0]);
  cast(g, "summon_spheres");
  g.wait(1);
  g.player.x = 1000;
  g.wait(3);
  assert.ok(g.hits.some(h => h.e.name === 1));
});

test("tetra vortex: four elements on one enemy, the fourth is the heaviest", () => {
  const g = game([60, 0], { x: 200, y: 0, maxHp: 900 });
  cast(g, "tetra_vortex");
  g.wait(1);
  assert.deepEqual(g.hits.map(h => h.e.name), [1, 1, 1, 1]);
  assert.ok(Math.abs(g.hits[3].damage / g.hits[0].damage - 1.6) < 1e-9);
});

test("jack frost hurts frozen or chilled enemies 50% more", () => {
  const g = game([60, 0], { x: -60, y: 0, chillUntil: 99 }, { x: 0, y: 60, freezeUntil: 99 });
  cast(g, "jack_frost");
  g.wait(2);
  const [plain, chilled, ice] = g.enemies.map(e => total(g, e));
  assert.ok(Math.abs(chilled / plain - 1.5) < 1e-9 && Math.abs(ice / plain - 1.5) < 1e-9);
});

test("frost misty lasts longer with duration talents", () => {
  const ticks = duration => { const g = game([100, 0]); cast(g, "frost_misty", { duration }); return g.wait(15).hits.length; };
  assert.ok(ticks(1) > ticks(0) * 1.8);
});

test("replaying a teammate's cast changes nothing", () => replayIsHarmless(sim, assert));
