import { strict as assert } from "node:assert";
import test from "node:test";
import job from "../ro-survivors-frontend-2026-12-02/extensions/content/jobs/genetic.js";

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

test("genetic skills behave differently", () => {
  const target = foe(200, 0), between = foe(60, 10), aside = foe(60, 100);
  const cannon = cast("cart_cannon", [target, between, aside]);
  assert.deepEqual([cannon.on(target), cannon.on(between), cannon.on(aside)], [1, 0.25, 0]);
  assert.deepEqual(cast("cart_tornado", [between]).hits.map(h => Math.sign(h.extra.knock)), [-1, -1, 1]);
  const crowd = Array.from({ length: 9 }, (_, i) => foe(50 + i, 0));
  const bites = cast("hells_plant", crowd);
  assert.equal(bites.hits.length, 4 * 12, "at most four bites at a time");
  assert.equal(bites.hits.filter(h => h.ratio === 1).length, 12);
  assert.ok(Math.abs(cast("mandragora_howl", [between], { hit: { weaken: 0.24 } }).hits[0].extra.weaken - 0.42) < 1e-9);
  const spore = cast("spore_explosion", [target, foe(220, 0)]);
  assert.deepEqual(spore.hits.map(h => h.ratio), [3, 1]);
  assert.equal(cast("acid_demonstration", [foe(50, 0, { elite: true })]).hits[0].ratio, 1.3);
});
