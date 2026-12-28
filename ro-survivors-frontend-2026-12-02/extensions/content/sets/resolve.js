// 由身上的裝備與卡片，算出哪些套裝階段與特殊能力生效。純函式，不碰遊戲物件。
import { isMvpCard } from "../data/card-tags.js";
export function countSet(set, owned) {
  if (set.pairs) return { count: set.pairs.filter(pair => pair.every(id => owned.has(id))).length, total: set.pairs.length };
  if (set.groups) {
    const has = list => list.some(id => owned.has(id));
    const best = Math.max(...set.groups.map(group => Number(has(group.a)) + Number(has(group.b))));
    return { count: best, total: 2 };
  }
  return { count: set.pieces.filter(options => options.some(id => owned.has(id))).length, total: set.pieces.length };
}

// 生效的階段。replaces 的階段會取代前面的；need 指定那一階一定要有的卡。
export function tiersOf(set, count, owned) {
  let tiers = [];
  for (const tier of set.tiers) {
    if (count < tier.n || (set.need?.[tier.n] && !owned.has(set.need[tier.n]))) continue;
    tiers = tier.replaces ? [tier] : [...tiers, tier];
  }
  return tiers;
}

export function membersOf(set) {
  if (set.pairs) return set.pairs.map(pair => pair[1]);
  if (set.groups) return set.groups.flatMap(group => [...group.a, ...group.b]);
  return set.pieces.flat();
}

/** 整組都是 MVP 卡的套裝：MVP 卡一人只能裝一張，所以身上有其中一張時，其餘放在卡冊也算。 */
export const fromAlbum = set => set.kind === "card" && set.pieces?.length > 2 && set.pieces.every(options => options.every(isMvpCard));

/** equipped 每筆是一件裝備 { item, cards }；另外可以有一筆帶 album（卡冊裡有的卡號）。 */
export function resolve({ specials, sets }, equipped) {
  const items = new Set(equipped.map(entry => entry.item));
  const cards = new Set(equipped.flatMap(entry => entry.cards).filter(Boolean));
  const album = new Set([...cards, ...equipped.flatMap(entry => entry.album ?? [])]), found = [];
  for (const set of sets) {
    const owned = set.kind === "gear" ? items : fromAlbum(set) && set.pieces.flat().some(id => cards.has(id)) ? album : cards;
    const { count, total } = countSet(set, owned);
    if (count) found.push({ set, count, total, tiers: tiersOf(set, count, owned) });
  }
  // 同一張卡插幾張都只計一次；英雄版與原版同時插著時只計英雄版。
  const replaced = new Set([...cards].map(id => specials[id]?.of).filter(Boolean));
  const abilities = new Map();
  for (const id of cards) if (specials[id] && !replaced.has(id)) abilities.set(id, specials[id].parts);

  const mods = { power: new Map(), again: new Map(), chance: new Map(), count: new Map(), cost: new Map(), summon: 0 };
  const rules = [];
  const multiply = (map, id, x) => map.set(id, (map.get(id) ?? 1) * x);
  for (const { set, tiers } of found) {
    const own = membersOf(set);
    for (const tier of tiers) for (const [at, part] of tier.parts.entries()) {
      if (!part.mod) {
        const of = part.of === "pair" ? { of: set.groups.filter(g => [g.a, g.b].every(list => list.some(id => cards.has(id)))).flatMap(g => g.of) } : null;
        rules.push({ key: `${set.id}.${tier.n}.${at}`, card: own.find(id => cards.has(id)) ?? own[0], from: set.name, members: own, part: of ? { ...part, ...of } : part });
        continue;
      }
      if (part.mod === "upgrade") { if (abilities.has(part.id)) abilities.set(part.id, part.parts); continue; }
      if (part.mod === "summon") { mods.summon += part.add; continue; }
      const targets = part.pairs ? set.pairs.filter(pair => pair.every(id => cards.has(id))).map(pair => pair[1]) : part.ids ?? own;
      for (const id of targets) {
        if (part.mod === "again") mods.again.set(id, { chance: part.chance, x: part.x });
        else if (part.mod === "cost") mods.cost.set(id, part.x);
        else multiply(mods[part.mod], id, part.x);
      }
    }
  }
  for (const [id, parts] of abilities) {
    const cost = mods.cost.get(id) ?? 1;
    for (const [at, part] of parts.entries()) {
      const scaled = scaleCost(part, cost);
      if (scaled) rules.push({ key: `c${id}.${at}`, card: id, from: specials[id].name, part: scaled });
    }
  }
  if (!rules.length && !found.some(entry => entry.tiers.length)) return null;
  return { sets: found, abilities: [...abilities.keys()], rules, mods };
}

const scaleNumbers = (row, x) => Object.fromEntries(Object.entries(row).map(([key, value]) =>
  [key, typeof value === "number" && !["secs", "delay"].includes(key) ? value * x : value]));
// 「代價」部分乘上倍率；0 代表取消。
export function scaleCost(part, x) {
  if (x === 1) return part;
  if (part.cost) {
    if (!x) return null;
    return part.stat ? { ...part, stat: scaleNumbers(part.stat, x) } : { ...part, ...scaleNumbers(Object.fromEntries(["dmg", "taken"].filter(k => part[k]).map(k => [k, part[k]])), x) };
  }
  if (!part.do?.some(act => act.cost)) return part;
  return { ...part, do: part.do.filter(act => x || !act.cost).map(act => act.cost ? scaleNumbers(act, x) : act) };
}

const ADD = { hpMult: "maxHpPct" };
export function applyStats(stats, active) {
  for (const { part } of active.rules) {
    if (!part.stat) continue;
    for (const [key, value] of Object.entries(part.stat)) {
      if (key === "regenMult") stats.regen *= 1 + value;
      else stats[ADD[key] ?? key] += value;
    }
  }
}
