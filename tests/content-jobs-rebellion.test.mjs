// 叛亂者的技能規則：不開瀏覽器，用假的 cast 工具記錄每一次命中。
import { strict as assert } from "node:assert";
import test from "node:test";
import job from "../ro-survivors-frontend-2026-12-02/extensions/content/jobs/rebellion.js";

function stage({ gender = "m", enemies = [{ x: 60, y: 0 }], ...over } = {}) {
  const queue = [], hits = [], buffs = [];
  const foes = enemies.map(e => ({ def: { radius: 10 }, ...e }));
  const game = { time: 100, player: { x: 0, y: 0 }, look: { look: { gender } }, fxRoom: () => false };
  const near = (at, size) => foes.filter(e => Math.hypot(e.x - at.x, e.y - at.y) <= size);
  const ctx = new Proxy({
    game, origin: { x: 0, y: 0 }, point: { ...foes[0] }, enemy: foes[0], scale: 1, count: 1, duration: 0, radius: 100, mod: { hit: {} }, visualOnly: false, random: () => 0.5,
    after: (s, run) => queue.push([game.time + s, run]),
    repeat(n, gap, run, delay = 0) { for (let i = 0; i < n; i++) i * gap + delay ? ctx.after(i * gap + delay, () => run(i)) : run(i); },
    hit: (e, ratio = 1, extra = {}) => e && hits.push({ e, ratio, extra, at: +(game.time - 100).toFixed(2) }),
    area(at, ratio = 1, extra, size = ctx.radius) { for (const e of near(at, size)) ctx.hit(e, typeof ratio === "function" ? ratio(e) : ratio, extra); },
    around: (at, size = ctx.radius) => near(at, size), targets: n => foes.slice(0, n), buff: (b, o) => buffs.push([b, o]), ...over,
  }, { get: (t, k) => k in t ? t[k] : () => {} });
  const flush = (until = Infinity) => {
    for (;;) {
      queue.sort((a, b) => a[0] - b[0]);
      if (!queue.length || queue[0][0] > until) return;
      const [at, run] = queue.shift();
      game.time = at; run();
    }
  };
  return { ctx, game, hits, buffs, foes, flush };
}

test("fire dance concentrates on few enemies", () => {
  const ratio = n => { const s = stage({ count: 2, enemies: Array.from({ length: n }, (_, i) => ({ x: 70 + i, y: 0 })) }); job.skills.fire_dance.cast(s.ctx); s.flush(); return s.hits[0].ratio; };
  assert.equal(ratio(1), 3);
  assert.equal(ratio(3), 2);
  assert.equal(ratio(8), 1);
});

test("round trip hits on the way out and back, dragging enemies in", () => {
  const s = stage({ count: 12, radius: 285, enemies: [{ x: 150, y: 0 }] }), from = [];
  const hit = s.ctx.hit;
  s.ctx.hit = (e, ratio, extra, at) => { from.push(at.x); hit(e, ratio, extra); };
  job.skills.round_trip.cast(s.ctx); s.flush();
  assert.deepEqual(s.hits.map(h => h.ratio), [1, 0.6]);
  assert.ok(from[0] < 150 && from[1] > 150);
});

test("crimson marker marks for 10 s and spreads extra markers", () => {
  const s = stage({ count: 3, mod: { hit: { mark: 0.1 } }, enemies: [{ x: 60, y: 0 }, { x: 90, y: 0 }] });
  job.skills.crimson_marker.cast(s.ctx); s.flush();
  assert.deepEqual(s.hits.map(h => [h.e.x, h.ratio]), [[60, 1], [90, 1], [60, 0.5]]);
  assert.deepEqual(s.hits[0].extra, { mark: 0.25, markTime: 10 });
});

test("dragontail homes in on up to three marked enemies, or one at 60%", () => {
  const far = [0, 1, 2, 3].map(i => ({ x: 300 * (i + 1), y: 0 }));
  const cast = marks => { const s = stage({ enemies: far.map((e, i) => ({ ...e, markUntil: i < marks ? 1e3 : 0 })) }); job.skills.dragon_tail.cast(s.ctx); s.flush(); return s.hits.map(h => h.ratio); };
  assert.deepEqual(cast(4), [1, 1, 1]);
  assert.deepEqual(cast(0), [0.6]);
});

test("the hammer stuns, splashes and is stronger on a marked enemy", () => {
  const cast = markUntil => { const s = stage({ enemies: [{ x: 60, y: 0, markUntil }, { x: 90, y: 0 }] }); job.skills.hammer_of_god.cast(s.ctx); s.flush(); return s.hits; };
  assert.deepEqual(cast(0).map(h => h.ratio), [1, 0.4]);
  assert.equal(cast(1e3)[0].ratio, 1.5);
  assert.equal(cast(0)[0].extra.stun, 1);
});

test("mines ride their carrier and explode where it is", () => {
  const s = stage({ count: 1, enemies: [{ x: 60, y: 0 }, { x: 500, y: 0 }] });
  job.skills.howling_mine.cast(s.ctx);
  assert.equal(s.hits.length, 0);
  s.foes[0].x = 480;
  s.flush();
  assert.equal(s.hits.length, 2);
});
