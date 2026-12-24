// Optional for new stages, off everywhere else:  merge: { above: 120 }
// When more than `above` monsters are alive, common monsters of one kind that stand
// together outside the screen become one stronger monster. It still counts as all of
// them for the spawn limit, and pays experience, kills and drops for each of them.
// Solo only: the party protocol has no field for it.
export const MERGE = Object.freeze({
  above: 120, // living monsters, counting merged ones in full
  max: 5,     // monsters in one body
  hp: .6,     // health each further monster adds. Less than 1: an area skill that used
              // to hit all of them now lands only once.
  attack: .12, size: .08, reach: 170, every: 1,
});

export const bodies = enemy => enemy.dead || enemy.removed ? 0 : enemy.merged ?? 1;
const plain = (enemy, time) => !enemy.dead && !enemy.removed && !enemy.elite && !enemy.def.boss && !enemy.def.t3 && !enemy.def.sprout && !enemy.def.hatch &&
  !enemy.def.fuse && !enemy.def.flee && !enemy.trap && !(enemy.hiddenUntil > time) && !(enemy.poisonUntil > time) && !(enemy.burnUntil > time) &&
  !(enemy.bleedUntil > time) && !enemy.stopped(time);

export function absorb(host, other, rule = MERGE) {
  const added = other.merged ?? 1;
  host.mergeBase ??= { damage: host.damage, x: host.sprite.scale.x, y: host.sprite.scale.y };
  host.merged = (host.merged ?? 1) + added;
  host.maxHp = Math.round(host.maxHp + other.maxHp * rule.hp);
  host.hp = Math.min(host.maxHp, Math.round(host.hp + other.hp * rule.hp));
  host.damage = Math.round(host.mergeBase.damage * (1 + rule.attack * (host.merged - 1)));
  const size = 1 + rule.size * (host.merged - 1);
  host.sprite.scale.set(host.mergeBase.x * size, host.mergeBase.y * size);
  // Leaves without dying: no reward, no death effects. The battle removes it.
  other.killed = other.removed = true;
  other.state = "dead";
  other.view.visible = false;
}

export function mergeCrowd(game, rule) {
  let alive = game.enemies.reduce((n, enemy) => n + bodies(enemy), 0), merges = 0;
  if (alive <= rule.above) return 0;
  let excess = alive - rule.above;
  const groups = new Map();
  for (const enemy of game.enemies) if (plain(enemy, game.time) && (enemy.merged ?? 1) < rule.max && !game.onScreen(enemy.x, enemy.y)) {
    const group = groups.get(enemy.def);
    group ? group.push(enemy) : groups.set(enemy.def, [enemy]);
  }
  for (const group of groups.values()) for (const host of group) {
    if (host.removed) continue;
    for (const other of group) {
      if (excess <= 0) return merges;
      if (other === host || other.removed || (host.merged ?? 1) + (other.merged ?? 1) > rule.max || Math.hypot(host.x - other.x, host.y - other.y) > rule.reach) continue;
      absorb(host, other, rule);
      excess--; merges++;
    }
  }
  return merges;
}

export function createMerge(options) {
  const rule = { ...MERGE, ...options === true ? {} : options };
  let wait = rule.every;
  return {
    rule,
    update(game, dt) {
      if ((wait -= dt) > 0) return;
      wait = rule.every;
      mergeCrowd(game, rule);
    },
    // The body itself is paid by the normal kill; pay the others the same way.
    settle(game, enemy, quiet) {
      const others = enemy.merged - 1;
      enemy.merged = 1;
      for (let i = 0; i < others; i++)
        game.killEnemy(Object.create(enemy, { killed: { value: false, writable: true }, setState: { value() {} } }), quiet);
    },
  };
}
