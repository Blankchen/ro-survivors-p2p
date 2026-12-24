import { strict as assert } from "node:assert";
import test from "node:test";
import { simulate, replayIsHarmless } from "./helpers/jobs1-sim.mjs";
const sim = await simulate("sorcerer"), { game, cast, total, sheets } = sim;

test("spirits take turns and each element behaves differently", () => {
  const g = game([100, 0], [140, 0], [100, 200]), names = [], seen = [];
  g.hp = 500;
  for (let i = 0; i < 4; i++) {
    sheets.length = g.hits.length = g.healed = 0;
    cast(g, "elemental_spirit");
    names.push(sheets[0]);
    g.wait(16);
    seen.push({ targets: new Set(g.hits.map(h => h.e.name)).size, slow: g.hits.some(h => h.slow), weaken: g.hits.some(h => h.weaken), healed: g.healed > 0 });
  }
  assert.deepEqual(names, ["horong", "marin", "whisper", "giearth"]);
  assert.deepEqual(seen, [
    { targets: 2, slow: false, weaken: false, healed: false },
    { targets: 1, slow: true, weaken: false, healed: true },
    { targets: 3, slow: false, weaken: false, healed: false },
    { targets: 1, slow: false, weaken: true, healed: false },
  ]);
});

test("extra hits summon different spirits together", () => {
  sheets.length = 0;
  cast(game([100, 0]), "elemental_spirit", { count: 2 });
  assert.deepEqual(sheets, ["horong", "marin", "whisper"]);
});

test("varetyr spear arcs to two enemies outside the area at half damage", () => {
  const g = game({ x: 100, y: 0, maxHp: 900 }, [100, 200], [100, -200], [-150, 0]);
  cast(g, "varetyr_spear");
  g.wait(1);
  const damage = g.enemies.map(e => total(g, e));
  assert.equal(damage[1], damage[0] / 2);
  assert.equal(damage[2], damage[0] / 2);
  assert.equal(damage[3], 0);
});

test("psychic wave pulses seven times, each stronger", () => {
  const g = game([100, 0]);
  cast(g, "psychic_wave");
  g.wait(4);
  assert.equal(g.hits.length, 7);
  assert.ok(g.hits.every((h, i) => !i || h.damage > g.hits[i - 1].damage));
});

test("vacuum pulls towards the centre and never drags bosses between hits", () => {
  const g = game([100, 0], [100, 120], { x: 100, y: -100, def: { radius: 10, boss: "mvp" } });
  cast(g, "vacuum_extreme");
  g.wait(4);
  assert.ok(g.enemies[1].statuses.every(s => s.knock < 0));
  assert.ok(g.enemies[1].statuses.length > g.enemies[2].statuses.length);
});

test("fire walk leaves patches behind and burns overlapping enemies once per tick", () => {
  const g = game([0, 30], [300, 30]);
  cast(g, "fire_walk");
  g.wait(6.2, () => { g.player.x = Math.min(300, g.player.x + 5); });
  for (const e of g.enemies) {
    const times = g.hits.filter(h => h.e === e).map(h => h.at);
    assert.ok(times.length > 3, `enemy ${e.name}`);
    assert.equal(new Set(times).size, times.length);
  }
  assert.ok(g.buffs.get("speed"));
});

test("diamond dust ends with a crystal over the whole area for double damage", () => {
  const g = game([100, 0], [100, 60], [100, -170]);
  cast(g, "diamond_dust");
  g.wait(2);
  const last = Math.max(...g.hits.map(h => h.at)), final = g.hits.filter(h => h.at === last);
  assert.equal(final.length, 3);
  assert.equal(final[0].damage, g.hits[0].damage * 2);
});

test("replaying a teammate's cast changes nothing", () => replayIsHarmless(sim, assert));
