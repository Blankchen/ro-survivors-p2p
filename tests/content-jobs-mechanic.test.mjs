import { strict as assert } from "node:assert";
import test from "node:test";
import job from "../ro-survivors-frontend-2026-12-02/extensions/content/jobs/mechanic.js";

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

test("mechanic skills behave differently", () => {
  const close = foe(50, 0), edge = foe(150, 0);
  const shell = cast("arms_cannon", [close, edge]);
  assert.ok(shell.on(close) > shell.on(edge) && shell.on(edge) > 0.6);
  assert.ok(cast("cold_slower", [close]).hits[0].extra.freeze > 1);
  assert.equal(cast("cold_slower", [close]).hits.length, 1 + 4);
  assert.equal(cast("flame_launcher", [close], { hit: { bleed: 0.45 } }).hits[0].extra.bleed, 0.6, "talent adds to the base burn");
  assert.ok(cast("neutral_barrier", [close]).states.length >= 7);
  assert.equal(cast("silver_sniper", [close], { ctx: { count: 2 } }).hits.length, 24);
  assert.equal(cast("vulcan_arm", [close, foe(120, 0)]).hits.length, 6);
});
