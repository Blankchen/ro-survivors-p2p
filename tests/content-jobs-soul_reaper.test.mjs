import { strict as assert } from "node:assert";
import test from "node:test";
import job from "../ro-survivors-frontend-2026-12-02/extensions/content/jobs/soul_reaper.js";

const foe = (x, y, more = {}) => ({ x, y, maxHp: 100, hp: 100, def: {}, ...more });
/** 用假的戰場施放一招，回傳每次命中與狀態；計時器依序立刻執行。 */
function cast(key, enemies, more = {}) {
  const skill = job.skills[key], hits = [], states = [], buffs = {}, later = [];
  const game = more.game ?? { time: 0, player: { x: 0, y: 0 }, stats: { maxHp: 100, ext: {} }, weapons: [], enemiesInRadius: () => [] };
  const alive = () => enemies.filter(e => !e.dead), near = (at, r) => alive().filter(e => Math.hypot(e.x - at.x, e.y - at.y) <= r);
  const radius = skill.radius ?? 0, enemy = enemies[0], origin = { x: 0, y: 0 };
  const hit = (e, ratio = 1, extra = {}) => { if (!more.visualOnly && e && !e.dead) hits.push({ e, ratio, extra }); };
  const ctx = new Proxy({
    game, skill, enemy, origin, radius, point: skill.self ? origin : { x: enemy.x, y: enemy.y }, mod: { hit: more.hit ?? {} },
    count: skill.count ?? 1, duration: skill.duration ?? 0, visualOnly: !!more.visualOnly, random: () => 0.5, hit,
    targets: n => more.visualOnly ? [] : alive().slice(0, n), around: (at, r = radius) => near(at, r),
    area(at, ratio = 1, extra = {}, r = radius) { for (const e of near(at, r)) hit(e, typeof ratio === "function" ? ratio(e) : ratio, extra); },
    field(at, times, spacing, ratio, extra) { ctx.repeat(times, spacing, () => ctx.area(at, ratio, extra), spacing); },
    cone(at, length, degrees, ratio, extra) { for (const e of near(origin, length)) hit(e, ratio, extra); },
    turret(at, { every, shoot }) { ctx.repeat(Math.floor(ctx.duration / every), every, () => shoot(alive()[0]), every / 2); },
    after(s, run) { if (!more.visualOnly) later.push([s, run]); },
    repeat(n, gap, run, delay = 0) { for (let i = 0; i < n; i++) if (i * gap + delay) ctx.after(i * gap + delay, () => run(i)); else run(i); },
    status: (e, extra) => { if (!more.visualOnly) states.push({ e, extra }); }, buff: values => { if (!more.visualOnly) Object.assign(buffs, values); }, ...more.ctx,
  }, { get: (all, key) => key in all ? all[key] : () => {} }); // 其餘都是畫面
  skill.cast(ctx);
  while (later.length) { later.sort((a, b) => a[0] - b[0]); const [s, run] = later.shift(); const now = game.time; game.time = Math.max(now, s); run(); }
  return { hits, states, buffs, game, on: e => hits.filter(h => h.e === e).reduce((sum, h) => sum + h.ratio, 0) };
}

test("a teammate's replay never touches the battle", () => {
  for (const key of Object.keys(job.skills)) {
    const enemies = [foe(40, 0), foe(60, 20)], { hits, states, buffs } = cast(key, enemies, { visualOnly: true });
    assert.deepEqual([hits, states, buffs], [[], [], {}], key);
  }
});

test("curses strengthen the explosion and jump when the host dies", () => {
  const host = foe(50, 0), other = foe(400, 0), clean = cast("curse_explosion", [host]).on(host), applied = [];
  const game = { time: 0, player: { x: 0, y: 0 }, stats: { maxHp: 100, ext: { thirdJob: "soul_reaper" } }, weapons: [],
    enemiesInRadius: () => [host, other], applyStatus: (e, s) => applied.push([e, s.src]) };
  // 讓詛咒停在剛施放的時間點，不跑完後續的持續傷害。
  cast("soul_curse", [host], { game, ctx: { repeat() {} } });
  assert.equal(cast("curse_explosion", [host], { game }).on(host), clean * 1.4);
  host.dead = true;
  job.hooks.kill(game, host);
  assert.deepEqual(applied, [[other, "third_soul_curse"]]);
  assert.equal(cast("curse_explosion", [other], { game }).on(other), clean * 1.4);
});

test("souls are gathered up to ten and spent five at a time", () => {
  const target = foe(50, 0), { game } = cast("soul_collect", [target]);
  const burst = () => cast("soul_explosion", [target], { game }).on(target);
  assert.deepEqual([burst(), burst(), burst()], [1.4, 1.4, 1]);
  game.weapons = [{ id: "third_soul_explosion" }];
  job.hooks.kill(game, foe(0, 0));
  assert.equal(burst(), 1, "other jobs gain nothing");
  game.stats.ext.thirdJob = "soul_reaper";
  job.hooks.kill(game, foe(0, 0));
  assert.equal(burst(), 1.08);
});

test("espa returns and eswhoo pulls inward", () => {
  const target = foe(50, 0);
  assert.deepEqual(cast("espa", [target]).hits.map(h => h.ratio), [1, 0.35]);
  const whirl = cast("eswhoo", [target]);
  assert.equal(whirl.hits.length, 5);
  assert.ok(whirl.hits.every(h => h.extra.knock < 0));
});
