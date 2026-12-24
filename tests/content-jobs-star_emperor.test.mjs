import { strict as assert } from "node:assert";
import test from "node:test";
import job from "../ro-survivors-frontend-2026-12-02/extensions/content/jobs/star_emperor.js";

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

test("star emperor skills behave differently", () => {
  const main = foe(50, 0, { maxHp: 500 }), side = foe(60, 20);
  const kick = cast("prominence_kick", [main, side]);
  assert.deepEqual([kick.on(main), kick.on(side)], [1.5, 0.12]);
  const advent = cast("star_emperor_advent", [main, side]);
  assert.equal(advent.on(main), 6);
  assert.ok(advent.on(side) < 0.7 && advent.hits.at(-1).extra.stun);
  const pull = cast("gravity_control", [main, side], { hit: { slow: 1.5 } });
  assert.ok(pull.states.every(s => s.extra.knock <= 0));
  assert.deepEqual([pull.on(main), pull.on(side), pull.hits[0].extra.slow], [3, 1, 3.5]);
});

test("nova explosion detonates the seals left by flash kick once", () => {
  const target = foe(50, 0), plain = cast("nova_explosion", [target]).on(target);
  const { game } = cast("flash_kick", [target]);
  assert.equal(cast("nova_explosion", [target], { game }).on(target), plain * 2);
  assert.equal(cast("nova_explosion", [target], { game }).on(target), plain);
});
