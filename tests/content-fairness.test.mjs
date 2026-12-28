import { strict as assert } from "node:assert";
import test from "node:test";
import { SWING, GRACE, TURN, swing, afterGrace, waitsTurn, tookTurn, damageEase, jobPace, STARTER, bossHpEase, bossTime } from "../ro-survivors-frontend-2026-12-02/extensions/content/fairness.js";
import { CHAPTERS } from "../ro-survivors-frontend-2026-12-02/extensions/content/stages/chapters.js";

function arena() {
  const game = { time: 10, player: { x: 0, y: 0, dead: false }, hiddenUntil: 0, hits: [], jobs: [],
    schedule(wait, run) { this.jobs.push([wait, run]); }, hurtPlayer(damage, from) { this.hits.push([damage, from]); } };
  const enemy = { x: 20, y: 0, def: { radius: 16 }, damage: 30, blindUntil: 0, stopped: () => false };
  const land = () => { for (const [wait, run] of game.jobs.splice(0)) { game.time += wait; run(); } };
  return { game, enemy, land };
}

test("a monster's swing takes time and only lands on someone who stayed", () => {
  const { game, enemy, land } = arena();
  swing(game, enemy);
  assert.deepEqual(game.hits, [], "touching a monster does not hurt at once");
  land();
  assert.deepEqual(game.hits, [[30, enemy]]);
  swing(game, enemy);
  game.player.x = 20 + 16 + SWING.reach; // 走開
  land();
  assert.equal(game.hits.length, 1);
});

test("a dead, stopped or blinded monster does not finish its swing", () => {
  for (const change of [{ dead: true }, { removed: true }, { stopped: () => true }, { blindUntil: 99 }]) {
    const { game, enemy, land } = arena();
    swing(game, enemy);
    Object.assign(enemy, change);
    land();
    assert.deepEqual(game.hits, []);
  }
});

test("hits do not stack for a moment, but a small hit is no shield against a big one", () => {
  const game = { time: 1 };
  assert.equal(afterGrace(game, 10), 10);
  assert.equal(afterGrace(game, 10), 0);
  assert.equal(afterGrace(game, 50), 40);
  assert.equal(afterGrace(game, 50), 0);
  game.time += GRACE.seconds;
  assert.equal(afterGrace(game, 10), 10);
  for (const mode of ["pvp", "raid"]) {
    const other = { time: 1, [mode]: {} };
    assert.deepEqual([afterGrace(other, 10), afterGrace(other, 10)], [10, 10], mode);
  }
});

test("bosses take turns, and one boss alone keeps its own pace", () => {
  const game = { time: 1 }, a = {}, b = {};
  assert.equal(waitsTurn(game, a), false);
  tookTurn(game, a);
  assert.equal(waitsTurn(game, a), false);
  assert.equal(waitsTurn(game, b), true);
  a.dead = true;
  assert.equal(waitsTurn(game, b), false, "a dead boss does not hold the turn");
  a.dead = false;
  game.time += TURN;
  assert.equal(waitsTurn(game, b), false);
});

test("only later stages are eased", () => {
  assert.deepEqual([0, 460, 490, 970, 1000, 1540].map(damageEase), [1, 1, .65, .65, .55, .55]);
});

test("the starter stretch softens every boss of chapters 1 and 2, less and less, and leaves small monsters alone", () => {
  assert.deepEqual(Object.keys(STARTER).sort(), CHAPTERS.slice(0, 2).flatMap(c => c.stages).filter(id => id !== "prt_castle").sort()); // 城堡是劇情關
  for (const [stage, { hp, dmg }] of Object.entries(STARTER)) {
    assert.ok(hp > 0 && hp < 1 && dmg > 0 && dmg < 1, stage);
    assert.deepEqual([bossHpEase(0, stage), bossHpEase(0, stage, true), damageEase(0, stage, true), damageEase(0, stage)], [hp, hp, dmg, 1], stage);
  }
  const average = c => { const list = c.stages.filter(id => STARTER[id]).map(id => STARTER[id].dmg); return list.reduce((a, b) => a + b) / list.length; };
  assert.ok(average(CHAPTERS[0]) < average(CHAPTERS[1]));
});

test("bosses past the first maps have less HP, and every last boss allows two more minutes", () => {
  assert.deepEqual([0, 135, 165, 280, 760, 1540].map(gs => bossHpEase(gs)), [1, 1, .6, .6, .6, .6]);
  for (const [stage, gs] of [["sunken", 40], ["byalan", 110], ["payon_cave", 165]]) assert.ok(bossHpEase(gs, stage) < bossHpEase(gs), stage);
  assert.deepEqual([120, 180].map(bossTime), [240, 300]);
});

test("only chapter 3 teaches the job faster, so the third job opens for chapter 4", () => {
  assert.deepEqual(CHAPTERS.map(c => [...new Set(c.stages.map(jobPace))]).slice(0, 5), [[1], [1], [3.5], [1], [1]]);
});
