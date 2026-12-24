// 影狼／朧的技能規則：不開瀏覽器，用假的 cast 工具記錄每一次命中。
import { strict as assert } from "node:assert";
import test from "node:test";
import job from "../ro-survivors-frontend-2026-12-02/extensions/content/jobs/kagerou.js";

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

test("male and female names differ", () => {
  assert.equal(job.names.m.zh, "影狼");
  assert.equal(job.names.f.zh, "朧");
});

test("swirling petal: every lap hits and the last is doubled", () => {
  const s = stage({ count: 7 });
  job.skills.swirling_petal.cast(s.ctx); s.flush();
  assert.deepEqual(s.hits.map(h => h.ratio), [1, 1, 1, 1, 1, 1, 2]);
});

test("recasting spirit charm replaces the old charms instead of stacking", () => {
  const s = stage({ duration: 12 });
  job.skills.spirit_charm.cast(s.ctx);
  s.flush(105);
  const early = s.hits.length;
  s.game.time = 105;
  job.skills.spirit_charm.cast(s.ctx); s.flush();
  assert.equal(early, 1 + 2);
  assert.equal(s.hits.length - early, 1 + 6);
  assert.ok(s.buffs.some(([b, o]) => b.haste && o.party));
});

test("kunai pierce one enemy and stop in the second", () => {
  const s = stage({ count: 8, radius: 290, enemies: [{ x: 60, y: 0 }, { x: 120, y: 0 }, { x: 180, y: 0 }] });
  job.skills.kunai_splash.cast(s.ctx); s.flush();
  assert.deepEqual(s.hits.map(h => h.e.x), [60, 120]);
});

test("a cross wound marks and makes the next cross stronger", () => {
  const s = stage();
  job.skills.cross_slash.cast(s.ctx); s.flush();
  assert.deepEqual(s.hits.map(h => h.ratio), [1, 1]);
  assert.equal(s.hits[0].extra.mark, 0.08);
  job.skills.cross_slash.cast(s.ctx); s.flush();
  assert.equal(s.hits[2].ratio, 1.3);
  s.game.time += 6;
  job.skills.cross_slash.cast(s.ctx);
  assert.equal(s.hits[4].ratio, 1, "wound expired");
});

test("Kagerou's shadow focuses one enemy, Oboro's hits the group; both keep attacking", () => {
  const enemies = [{ x: 60, y: 0 }, { x: 80, y: 20 }];
  const [m, f] = ["m", "f"].map(gender => { const s = stage({ gender, enemies, duration: 8 }); job.skills.shadow_warrior.cast(s.ctx); s.flush(); return s; });
  assert.equal(new Set(m.hits.map(h => h.e)).size, 1);
  assert.equal(new Set(f.hits.map(h => h.e)).size, 2);
  assert.equal(m.hits.length, 3 * 5);
  // 單體總傷害要相近，性別不影響強弱。
  const single = s => s.hits.filter(h => h.e === s.foes[0]).reduce((a, h) => a + h.ratio, 0);
  assert.ok(Math.abs(single(m) / single(f) - 1) < 0.15);
});
