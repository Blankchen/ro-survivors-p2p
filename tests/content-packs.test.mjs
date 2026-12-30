import assert from "node:assert/strict";
import test from "node:test";
import { PACK, HEAVY, activeLimit, createPacks, heavyShape, packable } from "../ro-survivors-frontend-2026-12-02/extensions/content/stages/packs.js";

const mob = (more = {}) => ({
  x: 0, y: 0, hp: 100, maxHp: 100, damage: 10, attackCd: 0, dead: false, def: { speed: 50, damage: 10 },
  sprite: { scale: { x: 1, y: 1, set(x, y) { this.x = x; this.y = y; } } },
  face() {}, setState(state) { this.state = state; }, stopped: () => false, ...more,
});
const world = (enemies, more = {}) => ({ time: 10, state: "playing", enemies, player: { x: 200, y: 0, dead: false }, hits: [],
  hurtPlayer(damage) { this.hits.push(damage); }, ...more });
function setup(more) {
  const casts = [], packs = createPacks({ random: () => 0, warn: (game, enemy, shape, ms, hit, end) => casts.push({ enemy, shape, ms, hit, end }) });
  const enemy = mob(more), game = world([enemy]);
  packs.pack(enemy, game);
  enemy.heavyAt = 0;
  return { packs, casts, enemy, game };
}

test("一隻抵三隻：血量、傷害與出怪額度一起調整", () => {
  const { enemy } = setup();
  assert.equal(enemy.merged, PACK.size);
  assert.equal(enemy.maxHp, Math.round(100 * PACK.hp));
  assert.equal(enemy.damage, Math.round(10 * PACK.damage));
});

test("菁英、首領、特殊怪與沒生出來的怪不合併，額度算一隻", () => {
  const packs = createPacks({ warn() {} }), game = world([]);
  for (const enemy of [null, mob({ elite: true }), mob({ def: { boss: "mvp" } }), mob({ def: { fuse: {} } }), mob({ def: { flee: {} } }), mob({ merged: 2 })]) {
    assert.equal(packable(enemy), false);
    assert.equal(packs.pack(enemy, game), 1);
  }
});

test("擊殺照三隻給獎勵，經驗石與錢幣合成一顆", () => {
  const { packs, enemy } = setup();
  const drops = [];
  const game = {
    kills: 0,
    dropGem(x, y, value) { drops.push(["gem", value]); },
    dropPickup(kind, x, y, value) { drops.push([kind, value]); },
    killEnemy(target) {
      if (target.killed) return;
      if (target.merged > 1) packs.settle(this, target);
      target.killed = true; this.kills++;
      this.dropGem(0, 0, 5); this.dropPickup("zeny", 0, 0, 2); this.dropPickup("loot", 0, 0, 0);
    },
  };
  const { dropGem } = game;
  game.killEnemy(enemy);
  assert.equal(game.kills, 3);
  const sum = kind => drops.filter(d => d[0] === kind).reduce((n, d) => n + d[1], 0);
  assert.deepEqual([sum("gem"), sum("zeny"), drops.filter(d => d[0] === "loot").length], [15, 6, 3]);
  assert.equal(drops.filter(d => d[0] === "gem").length, 2);
  assert.equal(game.dropGem, dropGem);
  game.killEnemy(enemy);
  assert.equal(game.kills, 3);
});

test("招式先預告再命中，預告時站住；離開範圍不會被打到", () => {
  const { packs, casts, enemy, game } = setup();
  packs.update(game, 1);
  assert.equal(casts.length, 1);
  assert.equal(casts[0].shape.kind, "line");
  assert.ok(casts[0].ms >= 800, "預告要夠久才閃得掉");
  assert.ok(enemy.busyUntil > game.time);
  assert.equal(game.hits.length, 0);
  casts[0].end(); // 沒有呼叫 hit＝玩家已離開
  assert.equal(game.hits.length, 0);
  casts[0].hit();
  assert.deepEqual(game.hits, [Math.round(enemy.damage * HEAVY.damage)]);
});

test("被暈住或打死的怪不會命中，也不會衝出去", () => {
  const { packs, casts, enemy, game } = setup();
  packs.update(game, 1);
  enemy.stopped = () => true;
  casts[0].hit(); casts[0].end(); packs.update(game, .1);
  assert.equal(game.hits.length, 0);
  assert.equal(enemy.x, 0);
});

test("衝撞沿著預告線走完，不會多走", () => {
  const { packs, casts, enemy, game } = setup();
  packs.update(game, 1);
  casts[0].end();
  for (let i = 0; i < 60; i++) { game.time += 1 / 60; enemy.heavyAt = 1e9; packs.update(game, 1 / 60); }
  assert.ok(Math.abs(enemy.x - casts[0].shape.len) < .01, String(enemy.x));
});

test("同時的預告數有上限，隨時間增加", () => {
  assert.deepEqual([0, 119, 120, 360, 900].map(activeLimit), [2, 2, 3, 3, 3]);
  const enemies = Array.from({ length: 12 }, () => mob()), game = world(enemies), casts = [];
  const packs = createPacks({ random: () => 0, warn: (...args) => casts.push(args) });
  for (const enemy of enemies) { packs.pack(enemy, game); enemy.heavyAt = 0; }
  for (let i = 0; i < 8; i++) packs.update(game, 1);
  assert.equal(casts.length, 2);
  casts[0][1].dead = true;
  packs.update(game, 1);
  assert.equal(casts.length, 3);
});

test("近距離用圓形重擊，太近或太遠不出招", () => {
  const at = x => heavyShape(mob(), { x, y: 0 });
  assert.equal(at(80).kind, "circle");
  assert.equal(at(200).kind, "line");
  assert.equal(at(30), null);
  assert.equal(at(500), null);
});

test("一轉盜賊被衝撞只受一半，其他人照舊", () => {
  const { packs, casts, enemy, game } = setup(), full = enemy.damage * HEAVY.damage;
  packs.update(game, 1); casts[0].hit();
  game.stats = { ext: { heavyTaken: .5 } }; casts[0].hit();
  assert.deepEqual(game.hits, [Math.round(full), Math.round(full * .5)]);
});
