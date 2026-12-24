import { strict as assert } from "node:assert";
import test from "node:test";
import { simulate, replayIsHarmless } from "./helpers/jobs1-sim.mjs";
const sim = await simulate("royal_guard"), { game, cast, total } = sim;

test("cannon spear pierces the whole line, spares the sides and turns pierce chance into damage", () => {
  const g = game([80, 0], [350, 0], [100, 150]);
  cast(g, "cannon_spear");
  assert.deepEqual(g.hits.map(h => h.e.name), [0, 1]);
  const lucky = game([80, 0]);
  lucky.stats.pierceChance = 1;
  cast(lucky, "cannon_spear");
  assert.ok(Math.abs(total(lucky) / g.hits[0].damage - 1.5) < 1e-9);
});

test("inspiration buffs, cleanses and shares only haste", () => {
  const g = game([80, 0]);
  cast(g, "inspiration");
  assert.deepEqual([...g.buffs.keys()].sort(), ["crit", "damage", "haste"]);
  assert.deepEqual(g.cleared, ["slow", "silence"]);
  assert.deepEqual(g.shared[0].buffs.map(b => b[0]), ["haste"]);
});

test("shield press picks the strongest enemy and gains 25% with a shield", () => {
  const run = shield => { const g = game([40, 0], { x: 90, y: 0, maxHp: 500 }); g.loadout.shield = shield; cast(g, "shield_press"); return g; };
  const bare = run(), armed = run({});
  assert.deepEqual(bare.hits.map(h => h.e.name), [1]);
  assert.ok(Math.abs(total(armed) / total(bare) - 1.25) < 1e-9);
});

test("prestige keeps weakening enemies near the player until it ends", () => {
  const g = game([150, 0], [900, 0]);
  cast(g, "prestige");
  g.wait(12);
  assert.equal(g.enemies[0].statuses.filter(s => s.weaken).length, 10);
  assert.equal(g.enemies[1].statuses.length, 0);
});

test("earth drive hits close enemies with every quake and the rim only with the last", () => {
  const g = game([50, 0], [205, 0]);
  cast(g, "earth_drive");
  g.wait(1);
  assert.deepEqual([0, 1].map(n => g.hits.filter(h => h.e.name === n).length), [3, 1]);
});

test("genesis ray ends with a burst over the whole area", () => {
  const g = game([100, 0], [100, 60], [100, -160]);
  cast(g, "genesis_ray");
  g.wait(1.5);
  const last = Math.max(...g.hits.map(h => h.at));
  assert.equal(g.hits.filter(h => h.at === last).length, 3);
});

test("replaying a teammate's cast changes nothing", () => replayIsHarmless(sim, assert));
