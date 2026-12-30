// 單人關卡：怪物改少改強。一隻抵三隻，出怪上限、經驗、擊殺數與掉落都照三隻算。
// 強怪會先在地上畫出預告，再衝撞或重擊；離開預告範圍就不會受傷，打死牠也會取消。
// 組隊、無限塔、劇情與競技場維持原樣：組隊協定沒有這個欄位，其他玩法自己控制怪物數。
export const PACK = Object.freeze({ size: 3, hp: 2.2, damage: 1.3, scale: 1.2 });
export const HEAVY = Object.freeze({
  every: .35, first: 1.5, cooldown: 5, near: 60, far: 300,
  charge: { windup: .85, width: 58, reach: 90, speed: 900 },
  slam: { windup: 1, radius: 105 },
  damage: 1.6, active: 3,
});

export const packable = enemy => !!enemy && !enemy.dead && !enemy.elite && !enemy.merged && !enemy.def.boss && !enemy.def.t3 &&
  !enemy.def.sprout && !enemy.def.hatch && !enemy.def.fuse && !enemy.def.flee && !enemy.trap;

// 開場只有兩個預告，之後每兩分鐘多一個，最多三個。
export const activeLimit = time => Math.min(HEAVY.active, 2 + Math.floor(time / 120));

export function heavyShape(enemy, player) {
  const dx = player.x - enemy.x, dy = player.y - enemy.y, distance = Math.hypot(dx, dy);
  if (distance < HEAVY.near || distance > HEAVY.far) return null;
  if (distance < HEAVY.slam.radius) return { kind: "circle", x: enemy.x, y: enemy.y, r: HEAVY.slam.radius };
  return { kind: "line", x: enemy.x, y: enemy.y, ang: Math.atan2(dy, dx), len: distance + HEAVY.charge.reach, w: HEAVY.charge.width };
}

export function createPacks({ warn, random = Math.random }) {
  let wait = HEAVY.every;
  const dashes = [], casting = new Set();

  function strike(game, enemy, shape) {
    const seconds = shape.kind === "line" ? HEAVY.charge.windup : HEAVY.slam.windup;
    enemy.heavyAt = game.time + HEAVY.cooldown * (.8 + random() * .4);
    enemy.busyUntil = game.time + seconds;
    enemy.face(game.player.x - enemy.x, game.player.y - enemy.y);
    const cast = { enemy, until: game.time + seconds + .1 };
    casting.add(cast);
    const stopped = () => enemy.dead || enemy.stopped(game.time);
    warn(game, enemy, shape, seconds * 1000,
      () => { if (!stopped()) game.hurtPlayer(Math.round(enemy.damage * HEAVY.damage * (game.stats?.ext?.heavyTaken ?? 1)), enemy); },
      () => {
        casting.delete(cast);
        if (stopped()) return;
        enemy.setState("attack");
        enemy.attackCd = Math.max(enemy.attackCd, 1);
        if (shape.kind === "line") dashes.push({ enemy, angle: shape.ang, left: shape.len });
      });
  }

  return {
    size: PACK.size,
    // 回傳這隻怪算幾隻，出怪額度照這個數字扣。
    pack(enemy, game) {
      if (!packable(enemy)) return 1;
      enemy.merged = PACK.size;
      enemy.maxHp = enemy.hp = Math.max(1, Math.round(enemy.maxHp * PACK.hp));
      enemy.damage = Math.round(enemy.damage * PACK.damage);
      enemy.sprite.scale.set(enemy.sprite.scale.x * PACK.scale, enemy.sprite.scale.y * PACK.scale);
      enemy.heavyAt = game.time + HEAVY.first + random() * HEAVY.cooldown;
      return PACK.size;
    },
    update(game, dt) {
      for (let i = dashes.length - 1; i >= 0; i--) {
        const dash = dashes[i], { enemy } = dash, step = Math.min(dash.left, HEAVY.charge.speed * dt);
        dash.left -= step;
        if (enemy.dead || enemy.removed || enemy.stopped(game.time)) { dashes.splice(i, 1); continue; }
        const x = enemy.x + Math.cos(dash.angle) * step, y = enemy.y + Math.sin(dash.angle) * step;
        [enemy.x, enemy.y] = game.walk ? game.walk.resolveSwept(enemy.x, enemy.y, x, y) : [x, y];
        if (dash.left <= 0) dashes.splice(i, 1);
      }
      if ((wait -= dt) > 0) return;
      wait = HEAVY.every;
      // 被打死或時間到的預告要讓出名額。
      for (const cast of casting) if (cast.enemy.dead || cast.enemy.removed || game.time > cast.until) casting.delete(cast);
      if (game.state !== "playing" || game.player.dead || game.hiddenUntil > game.time || casting.size >= activeLimit(game.time)) return;
      let chosen = null, seen = 0;
      for (const enemy of game.enemies) {
        if (!(enemy.heavyAt <= game.time) || enemy.dead || enemy.def.ranged || !enemy.def.speed || !(enemy.def.damage > 0) || enemy.stopped(game.time) ||
          enemy.busyUntil > game.time || enemy.blindUntil > game.time || enemy.hiddenUntil > game.time) continue;
        const shape = heavyShape(enemy, game.player);
        if (!shape || game.walk && !game.walk.lineClear(enemy.x, enemy.y, game.player.x, game.player.y)) continue;
        if (random() * ++seen < 1) chosen = [enemy, shape];
      }
      if (chosen) strike(game, ...chosen);
    },
    // 本體照一般擊殺給獎勵；其餘隻數也照樣結算，但經驗石與錢幣合成一顆，畫面上不會多出一堆。
    settle(game, enemy, quiet) {
      const others = enemy.merged - 1, { dropGem, dropPickup } = game;
      const own = ["dropGem", "dropPickup"].filter(name => Object.hasOwn(game, name));
      let gems = 0, zeny = 0;
      enemy.merged = 1;
      game.dropGem = (x, y, value) => { gems += value; };
      game.dropPickup = function (kind, x, y, value, ...rest) {
        if (kind === "zeny") zeny += value; else return dropPickup.call(this, kind, x, y, value, ...rest);
      };
      try {
        for (let i = 0; i < others; i++)
          game.killEnemy(Object.create(enemy, { killed: { value: false, writable: true }, setState: { value() {} } }), quiet);
      } finally {
        for (const [name, value] of Object.entries({ dropGem, dropPickup })) own.includes(name) ? game[name] = value : delete game[name];
      }
      if (gems > 0) game.dropGem(enemy.x, enemy.y, gems);
      if (zeny > 0) game.dropPickup("zeny", enemy.x + 8, enemy.y, zeny);
    },
  };
}
