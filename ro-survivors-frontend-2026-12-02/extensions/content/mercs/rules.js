// The rules of the mercenary system. No DOM and no engine here, so they can be tested.
import data from "../data/mercs.js";

export const HIRE_COST = data.hireCost, SWAP_COST = data.swapCost, SLOTS = data.slots;
export const STANCES = ["guard", "hunt"];

// first/second: the job whose attributes, gear and outfit it uses before and after its
// employer's second job. attrs: how it spends the same attribute points a player has.
// dmg/cd: one basic hit, before the character sheet is applied. share: its part of the
// 35-50% damage band (the healer trades some of it for healing).
const FIGHTERS = {
  warrior: { first: "swordsman", second: "knight", look: { gender: "m", hair: 3, hairColor: 0, cloth: 0 }, attrs: { str: 5, vit: 3, agi: 2 },
    dmg: 20, cd: 1, range: 92, hp: 1.2, share: 1, skill: { name: ["Whirlwind", "旋風斬"], cd: 7, dmg: 1.7, radius: 135, self: true } },
  mage: { first: "mage", second: "wizard", look: { gender: "f", hair: 4, hairColor: 5, cloth: 0 }, attrs: { int: 5, dex: 4, vit: 1 },
    dmg: 17, cd: 1.35, range: 330, splash: 75, magic: true, hp: .85, share: 1, skill: { name: ["Frost Burst", "霜爆"], cd: 8, dmg: 1.8, radius: 130, slow: 2 } },
  archer: { first: "archer", second: "hunter", look: { gender: "f", hair: 6, hairColor: 3, cloth: 0 }, attrs: { dex: 5, agi: 4, luk: 1 },
    dmg: 18, cd: .95, range: 370, hp: .9, share: 1, skill: { name: ["Falling Arrows", "落箭"], cd: 8, dmg: 1.6, radius: 120 } },
  thief: { first: "thief", second: "assassin", look: { gender: "m", hair: 7, hairColor: 6, cloth: 0 }, attrs: { agi: 5, str: 3, luk: 3 },
    dmg: 12, cd: .6, range: 80, hp: .95, share: 1, skill: { name: ["Flurry", "疾刺"], cd: 6, dmg: 5 } },
  priest: { first: "acolyte", second: "priest", look: { gender: "f", hair: 1, hairColor: 4, cloth: 0 }, attrs: { int: 5, vit: 3, dex: 2 },
    dmg: 13, cd: 1.25, range: 250, magic: true, hp: 1, share: .7, heal: { cd: 8, below: .85, amount: .05 } },
};
export const KINDS = Object.freeze(Object.fromEntries(Object.entries(data.kinds).map(([id, wiki]) => [id, Object.freeze({ id, ...wiki, ...FIGHTERS[id] })])));

// What a save may hold. Unknown kinds (or a damaged entry) count as not hired.
export function mercenaryOf(hero) {
  const saved = hero?.mercenary, kind = typeof saved?.kind === "string" && Object.hasOwn(KINDS, saved.kind) ? saved.kind : null;
  if (!kind) return null;
  const equipped = {};
  for (const slot of SLOTS) if (typeof saved.equipped?.[slot] === "string") equipped[slot] = saved.equipped[slot];
  return { v: 1, kind, stance: STANCES.includes(saved.stance) ? saved.stance : "guard", active: saved.active !== false, equipped };
}

export const isPromoted = (hero, rank) => !!hero.promotion || rank >= 2;
export const jobOf = (kind, promoted) => KINDS[kind][promoted ? "second" : "first"];

// Always raise the attribute furthest behind its share, as far as the points go.
export function attributes(kind, level, pointsLeft) {
  const stats = { str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 }, open = new Map(Object.entries(KINDS[kind].attrs));
  while (open.size) {
    const [next] = [...open].sort(([a, x], [b, y]) => stats[a] / x - stats[b] / y)[0];
    stats[next]++;
    if (stats[next] > 99 || pointsLeft(level, stats) < 0) { stats[next]--; open.delete(next); }
  }
  return stats;
}

// Why a piece can't be lent, or null. `deps` are the game's own gear rules.
export function refusal(hero, kind, item, slot, { defs, canWear, wornBy }) {
  const def = item && defs[item.itemId];
  if (!def || def.slot !== (slot === "acc1" ? "acc" : slot)) return "slot";
  if (item.owner || def.starter) return "bound";
  if (item.unid) return "unknown";
  if (slot === "weapon" && !KINDS[kind].weapons.includes(def.wtype)) return "weapon";
  if (!canWear(def)) return "job";
  if (wornBy(item.uid)) return "worn";
  return null;
}

// The pieces it really has on: they still exist, fit, and nobody else wears them.
export function gearOf(hero, merc, deps) {
  const gear = {};
  for (const [slot, uid] of Object.entries(merc.equipped)) {
    const item = hero.inventory.find(entry => entry.uid === uid);
    if (item && !Object.values(gear).includes(uid) && !refusal(hero, merc.kind, item, slot, deps)) gear[slot] = uid;
  }
  return gear;
}

// Hiring and changing kind. Points are taken by the caller only if this returns a merc.
export function priceOf(hero, kind) {
  const now = mercenaryOf(hero);
  return !now ? HIRE_COST : now.kind === kind ? 0 : SWAP_COST;
}

// --- Battle -------------------------------------------------------------------------
export const REVIVE_SECONDS = 30, REVIVES = 2, REVIVE_HP = .5;
// A run-level grows a player's damage and health; the mercenary follows the same curve.
export const levelGrowth = level => ({ dmg: 1 + .03 * Math.max(0, level - 1), hp: 1 + .005 * Math.max(0, level - 1) });
// Its sheet has no talents, pet or run items, so in full it is about half a player's.
// It can't dodge telegraphed attacks or drink potions, so it takes less from each hit.
export const HP_SHARE = 1, TAKEN = .6;

// A player's damage also comes from the skills picked during the run, which no sheet
// shows. Damage is therefore kept inside a band of what the player really deals:
// at most 50%, at least 35% when its own sheet (gear, attributes) is as good as can be
// expected from half a player, less when it is badly equipped.
export const BAND = { min: .38, max: .5, floor: .4, step: 1.08, fast: 1.2, spare: .15, low: .2, high: 60, every: 2, keep: .85, warmup: 8 };
export function bandFor(kind, sheetRatio) {
  const quality = Math.min(1, Math.max(BAND.floor, (Number.isFinite(sheetRatio) ? sheetRatio : 0) / .5));
  return [BAND.min * quality * KINDS[kind].share, BAND.max * KINDS[kind].share];
}
export function adjustPower(power, player, merc, [low, high]) {
  if (!(player > 0)) return power;
  const share = merc / player;
  // Down quickly, up slowly: a lucky area hit must not carry it above the band for long.
  const next = share > high ? power * Math.max(.8, high / share) : share < low ? power * (share < low * .6 ? BAND.fast : BAND.step) : power;
  return Math.min(BAND.high, Math.max(BAND.low, next));
}

// A lucky area hit stops at the top of the band; a little always gets through.
export const limitHit = (hit, room) => Math.min(hit, Math.max(hit * BAND.spare, room));

export const FIELD = {
  guard: { search: 270, leash: 300, rest: 80 },
  hunt: { search: 480, leash: 560, rest: 200 },
  hurt: { search: 170, leash: 180, rest: 55 },
  lost: 1000,
};
// Where it may look for monsters. A guard pulls in close when the player is hurt.
export const fieldOf = (stance, playerHp) => stance === "hunt" ? FIELD.hunt : playerHp < .4 ? FIELD.hurt : FIELD.guard;

// Guards take the monster most dangerous to the player. Hunters take the one they reach
// first, but leave those right next to the player to the player and clear the outside.
const PLAYERS_OWN = 190;
export function chooseTarget(stance, enemies, player, self, field) {
  let best = null, bestScore = Infinity;
  for (const enemy of enemies) {
    const toPlayer = Math.hypot(enemy.x - player.x, enemy.y - player.y), toSelf = Math.hypot(enemy.x - self.x, enemy.y - self.y);
    if (toPlayer > field.leash) continue;
    const score = (stance === "hunt" ? toSelf + (toPlayer < PLAYERS_OWN ? 400 : 0) : toPlayer + toSelf * .35) * (enemy.def.boss ? .6 : enemy.elite ? .8 : 1);
    if (score < bestScore) { best = enemy; bestScore = score; }
  }
  return best;
}

export function restoreState(saved) {
  const finite = (value, low, high, fallback) => Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : fallback;
  return {
    hp: finite(saved?.hp, 0, 1, 1), down: finite(saved?.down, 0, REVIVE_SECONDS, 0), falls: Math.round(finite(saved?.falls, 0, REVIVES + 1, 0)),
    power: finite(saved?.power, BAND.low, BAND.high, 1), x: finite(saved?.x, -1e6, 1e6, null), y: finite(saved?.y, -1e6, 1e6, null),
  };
}
