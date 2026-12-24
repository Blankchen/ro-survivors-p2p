// 超級初心者的技能規則：不開瀏覽器，用假的 cast 工具記錄每一次命中。
import { strict as assert } from "node:assert";
import test from "node:test";
import job, { knownFamilies } from "../ro-survivors-frontend-2026-12-02/extensions/content/jobs/super_novice.js";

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

const armed = ids => { const s = stage({ enemies: [{ x: 60, y: 0 }, { x: 90, y: 0 }] }); s.game.weapons = ids.map(id => ({ id })); return s; };
const SIX = ["bash", "firebolt", "double_strafe", "heal", "envenom", "mammonite"];

test("the job grants skills of all six first jobs and is reachable before the castle", () => {
  assert.equal(job.requires.stage, "payon_cave");
  assert.equal(knownFamilies(job.grants).length, 6);
});

test("breakthrough grows with each first job carried, not with duplicates", () => {
  const ratio = ids => { const s = armed(ids); job.skills.sn_breakthrough.cast(s.ctx); s.flush(); return s.hits.map(h => +h.ratio.toFixed(3)); };
  assert.deepEqual(ratio([]), [1, 0.25]);
  assert.equal(ratio(["bash", "magnum"])[0], 1.08);
  assert.equal(ratio(SIX)[0], 1.48);
});

test("limit break adds damage per first job", () => {
  const damage = ids => { const s = armed(ids); job.skills.sn_limit_break.cast(s.ctx); return s.buffs[0][0].damage; };
  assert.equal(damage([]), 0.2);
  assert.ok(Math.abs(damage(SIX) - 0.5) < 1e-9);
});
