// 星盤節點的作用與說明。數值加成走 loadout（和天賦同一套），需要看戰況的走主程式的監聽器。
// 接在三轉之後，技能加成一律相加，不會蓋掉天賦給的效果。
import { NODES, jewelAt, jewelRange, starState } from "./chart.js";
import { treeState } from "../jobs/state.js";
import { litSkills } from "../tree/chart.js";

const pct = (n, digits = 1) => `${Math.round(n * 100 * 10 ** digits) / 10 ** digits}%`;
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));

/** 小點看的來源：[中文, 英文]。數量由主程式的 starSources 算好傳進來；skill 是場內等級，戰鬥中才知道。 */
export const SOURCES = {
  refine: ["武器強化每 +1", "per weapon upgrade level"], armorRefine: ["防具與飾品強化每 +1（加總）", "per upgrade level of your other gear"],
  stars: ["全身強化每 +1（加總）", "per upgrade level of all gear"], cards: ["裝備上每張卡片", "per card in your gear"],
  sets: ["每個生效的套裝階段", "per active set tier"], rare: ["每件聖物或極品裝備", "per relic or prime item"],
  bans: ["每個放逐的技能", "per banished skill"], level: ["每 10 級角色等級", "per 10 base levels"],
  skill: ["主修技能場內每 1 級", "per main skill level in the run"],
};
/** 作用：[中文, 英文, stats 欄位或 null, 主修技能欄位]。 */
export const GAINS = {
  hp: ["最大 HP", "max HP", "maxHpPct"], guard: ["減傷", "damage reduction", "damageReduction"], armor: ["護甲", "armor", "armor"],
  dmg: ["所有傷害", "all damage", "damageMult"], crit: ["暴擊率", "critical chance", "critChance"], critDmg: ["暴擊傷害", "critical damage", "critMult"],
  cast: ["詠唱速度", "cast speed", "castHaste"], flee: ["閃避", "flee", "flee"], speed: ["移動速度", "movement speed", "speedMult"],
  dot: ["持續傷害", "damage over time", "dotDmg"], discovery: ["稀有裝備機率", "discovery", "discovery"], heal: ["受到的治療", "healing received", null],
  mainDmg: ["主修技能傷害", "main skill damage", null, "dmg"], mainArea: ["主修技能範圍", "main skill area", null, "area"], mainCd: ["主修技能冷卻加速", "main skill haste", null, "cd"],
};
const amount = (key, v) => key === "armor" ? `+${Math.round(v * 100) / 100}` : `+${pct(v, 2)}`;

/** 大點與基石：mod 是主修技能欄位、stats 是角色欄位、hit 是主修命中附加；其餘看戰況的寫在下面的監聽器。 */
export const BIG = {
  sweep: { mod: { area: .15, dmg: .05 }, zh: "主修技能範圍 +15%、傷害 +5%", en: "Main skill: +15% area and +5% damage" },
  unbent: { stats: { maxHpPct: .08, damageReduction: .04 }, zh: "最大 HP +8%、受到傷害 −4%", en: "+8% max HP and -4% damage taken" },
  refresh: { zh: "主修技能擊倒敵人時立刻冷卻完成（每 2 秒最多一次）", en: "A main skill kill recharges it at once (once every 2 s)" },
  revenge: { zh: "受到傷害後 4 秒內，所有傷害 +8%", en: "+8% damage for 4 s after being hit" },
  grace: { heal: .15, zh: "受到的治療 +15%", en: "+15% healing received" },
  leech: { zh: "主修技能造成傷害的 3% 轉為 HP（與吸血共用每秒上限）", en: "Main skill heals 3% of its damage (shares the lifesteal cap)" },
  field: { zh: "主修技能命中處留下 4 秒的聖域，每秒造成該次傷害的 5%", en: "Main skill leaves a 4 s zone dealing 5% of the hit each second" },
  healthy: { zh: "HP 高於 80% 時，所有傷害 +6%", en: "+6% damage while above 80% HP" },
  resonance: { mod: { double: .12 }, zh: "主修技能有 12% 機率連續施放兩次", en: "Main skill has a 12% chance to cast twice" },
  quicken: { mod: { cd: .12 }, zh: "主修技能冷卻加速 +12%", en: "+12% main skill haste" },
  chain: { zh: "主修技能命中有 20% 機率彈向另一名敵人，造成一半傷害", en: "Main skill hits have a 20% chance to bounce for half damage" },
  empower: { zh: "施放主修技能後 5 秒內，所有傷害 +6%", en: "Casting the main skill grants +6% damage for 5 s" },
  weakness: { hit: { critBonus: .12 }, zh: "主修技能暴擊率 +12%", en: "+12% main skill critical chance" },
  bleed: { hit: { bleed: .15 }, zh: "主修技能命中後 3 秒內，追加該次傷害 15% 的流血", en: "Main skill bleeds for 15% of its damage over 3 s" },
  execute: { zh: "主修技能直接擊倒 HP 低於 10% 的一般敵人", en: "Main skill finishes regular enemies below 10% HP" },
  ambush: { stats: { critMult: .15 }, zh: "暴擊傷害 +15%", en: "+15% critical damage" },
  piercing: { stats: { pierceChance: .15 }, mod: { dmg: .05 }, zh: "投射物貫穿率 +15%、主修技能傷害 +5%", en: "+15% pierce chance and +5% main skill damage" },
  farShot: { zh: "對距離 250 以上的敵人傷害 +8%", en: "+8% damage to enemies at least 250 away" },
  mark: { zh: "主修技能命中後 4 秒內，你對該敵人的傷害 +6%", en: "Main skill marks: you deal +6% to that enemy for 4 s" },
  auto: { zh: "普通攻擊命中時有 8% 機率免費施放主修技能，威力 50%", en: "Basic hits have an 8% chance to cast the main skill free at 50% power" },
  craft: { zh: "每件聖物或極品裝備讓所有傷害 +1.5%（最多 5 件）", en: "+1.5% damage per relic or prime item (up to 5)" },
  fortune: { stats: { zenyMult: .15, discovery: .1 }, zh: "獲得的 Zeny +15%、稀有裝備機率 +10%", en: "+15% zeny and +10% discovery" },
  focus: { zh: "每放逐一招，主修技能傷害 +1%（最多 10 招）", en: "+1% main skill damage per banished skill (up to 10)" },
  ally: { zh: "召喚、陷阱、砲台類技能傷害 +15%", en: "+15% damage from summons, traps and turrets" },

  lastStand: { zh: "HP 低於一半時，所有傷害 +35%", en: "+35% damage below half HP", badZh: "受到的治療減半", badEn: "healing received is halved" },
  bulwark: { zh: "傷害 +15%；每 1 點護甲再 +2%、每 1% 減傷再 +1.5%（合計最多 +50%）", en: "+15% damage, +2% per armor and +1.5% per 1% damage reduction (up to +50%)", badZh: "你的攻擊不會暴擊", badEn: "you never land criticals" },
  overflow: { zh: "滿血時多出來的治療會累積，滿 5% 最大 HP 就在身邊爆發聖光", en: "Healing past full HP builds up and bursts around you", badZh: "普通攻擊傷害減半", badEn: "basic attack damage is halved" },
  trance: { zh: "站定 1 秒後，傷害 +18%、受到傷害 −20%", en: "+18% damage and -20% damage taken after standing still for 1 s", stats: { speedMult: -.15 }, badZh: "移動速度 −15%", badEn: "-15% movement speed" },
  attuned: { zh: "和主修技能同屬性的攻擊傷害 +25%（主修是無屬性時不生效）", en: "+25% damage with the main skill's element (not for neutral)", badZh: "其他屬性的傷害減半", badEn: "other elements deal half damage" },
  twin: { stats: { doubleChance: 1 }, zh: "攻擊技能每次都連續施放兩次", en: "Attack skills always cast twice", badZh: "這些技能的冷卻時間 ×1.7", badEn: "their cooldowns are ×1.7" },
  allIn: { stats: { critMult: .8 }, zh: "暴擊傷害 +80%", en: "+80% critical damage", badZh: "沒有暴擊的傷害 ×0.65", badEn: "non-criticals deal ×0.65" },
  venom: { stats: { dotDmg: 1 }, hit: { bleed: .3 }, zh: "持續傷害加倍，主修技能命中再追加 30% 流血", en: "Damage over time is doubled and the main skill bleeds for 30%", badZh: "所有直接傷害 −10%", badEn: "all direct damage is 10% lower" },
  sniper: { zh: "敵人越遠傷害越高，距離 300 以上 +30%", en: "Up to +30% damage at 300 range", badZh: "敵人越近傷害越低，貼身 −30%", badEn: "down to -30% up close" },
  encore: { zh: "技能給自己的增益時間加倍，身上每種技能增益讓傷害 +6%（最多 4 種）", en: "Self buffs last twice as long; +6% damage per skill buff (up to 4)", badZh: "攻擊技能的冷卻時間 ×1.15", badEn: "attack skill cooldowns are ×1.15" },
  masterpiece: { zh: "武器的攻擊與魔攻 +30%", en: "+30% weapon ATK and MATK", badZh: "兩個飾品完全失效", badEn: "both accessories stop working" },
  handOver: { zh: "召喚、陷阱、砲台類技能傷害 +50%", en: "+50% damage from summons, traps and turrets", badZh: "其他攻擊傷害 −30%", badEn: "other attacks deal 30% less" },
};
/** 召喚、陷阱、砲台類技能。 */
export const COMPANIONS = new Set(["claymore_trap", "blitz_beat", "summon_flora", "call_homunculus", "call_spirits", "marine_sphere", "advanced_sphere_mine",
  "advanced_falcon_assault", "advanced_freezing_trap", "advanced_ankle_snare", "advanced_cultivation", "third_hells_plant", "third_elemental_spirit", "third_summon_spheres",
  "third_cluster_bomb", "third_warg_strike", "third_silver_sniper", "third_shadow_warrior", "third_howling_mine"]);

/** 節點說明：{ lines, now, bad }。sources 是目前角色的來源數量。 */
export function describeStar(node, sources, text) {
  if (node.type === "start") return { lines: [`${text(...[GAINS[node.to][1], GAINS[node.to][0]])} ${amount(node.to, node.value)}`] };
  if (node.type === "socket") return { lines: [text("Holds one star jewel, which changes the stars around it, and one card from your album. Neither is used up.", "可以嵌一顆珠寶，改變附近星點的效果；另外再放一張卡冊裡的卡片。兩種都不會消耗。同名卡片已經插在裝備上時不重複計算。")] };
  if (node.type !== "small") {
    const row = BIG[node.effect];
    return { lines: [text(row.en, row.zh)], bad: row.badZh && text(row.badEn, row.badZh) };
  }
  const [zh, en] = SOURCES[node.src], [toZh, toEn] = GAINS[node.to], have = Math.min(node.cap, sources?.[node.src] ?? 0);
  return { lines: [text(`${toEn} ${amount(node.to, node.per)} ${en} (up to ${amount(node.to, node.per * node.cap)})`, `${zh}，${toZh} ${amount(node.to, node.per)}（最多 ${amount(node.to, node.per * node.cap)}）`)],
    now: node.src === "skill" ? text("Grows during the run.", "進場後隨主修技能升級增加。") : text(`Now ${amount(node.to, node.per * have)}`, `現在 ${amount(node.to, node.per * have)}`) };
}
export const starName = (node, text) => node.type === "small" ? text(GAINS[node.to][1], GAINS[node.to][0]) : node.type === "start" ? text("Start", "起點")
  : node.type === "socket" ? text("Star socket", "星位") : text(node.en, node.zh);

export const mainSkill = character => treeState(character) ? litSkills(treeState(character))[0] ?? null : starState(character)?.main ?? (Array.isArray(character.runSkills) ? character.runSkills.find(id => typeof id === "string") : null) ?? null;

/** 星盤目前生效的卡片：卡冊裡還有、裝備上沒有同名卡。 */
export function starCards(character, worn = []) {
  const state = starState(character), seen = new Set(worn);
  return Object.values(state?.cards ?? {}).filter(id => (character.cards?.[id] ?? 0) > 0 && !seen.has(id) && seen.add(id));
}
export const hasEffect = (character, effect) => [...starState(character)?.owned ?? []].some(id => NODES.get(id).effect === effect);

/** 把星盤加進 yg() 正在組的 loadout。weapon 是武器目前的 { atk, matk }。 */
export function applyStar(character, { mods, texts, stats, emptyMod, text, sources, weapon }) {
  const state = starState(character);
  if (!state || state.owned.size < 2 && !NODES.get(state.start).to) return;
  const main = mainSkill(character), on = new Set(), sum = {}, note = [];
  let heal = 0, levels = [];
  const mod = () => mods[main] ??= emptyMod();
  const gain = (to, v) => {
    const [, , stat, own] = GAINS[to];
    if (to === "heal") heal += v;
    else if (stat) sum[stat] = (sum[stat] ?? 0) + v;
    else if (main && v) mod()[own] += v;
  };
  for (const id of state.owned) {
    const node = NODES.get(id), gem = jewelAt(state, id), kind = gem?.jewel.kind, v = gem?.jewel.v[gem.rank - 1];
    if (node.type === "start") gain(node.to, node.value);
    else if (node.type === "small" && kind === "turn") gain(gem.jewel.to, v);
    else if (node.type === "small" && node.src === "skill") levels.push([node.per * (kind === "boost" ? 1 + v : 1), node.cap, kind === "full" ? node.cap * v : 0]);
    else if (node.type === "small") gain(node.to, node.per * (kind === "boost" ? 1 + v : 1) * Math.max(kind === "full" ? node.cap * v : 0, Math.min(node.cap, sources[node.src] ?? 0)));
    else if (node.type === "big" && kind === "boost") continue;
    else if (node.effect) {
      if (node.type === "big" && kind === "facet") { gain("crit", v); gain("critDmg", gem.jewel.crit[gem.rank - 1]); }
      const row = BIG[node.effect];
      on.add(node.effect);
      heal += row.heal ?? 0;
      for (const [stat, v] of Object.entries(row.stats ?? {})) sum[stat] = (sum[stat] ?? 0) + v;
      if (!main) continue;
      for (const [key, v] of Object.entries(row.mod ?? {})) mod()[key] += v;
      for (const [key, v] of Object.entries(row.hit ?? {})) mod().hit[key] = (mod().hit[key] ?? 0) + v;
      if (row.mod || row.hit) note.push({ name: text(node.en, node.zh), text: text(row.en, row.zh) });
    }
  }
  for (const [socket, { jewel, rank }] of Object.entries(state.jewels)) {
    if (jewel.kind === "empty") gain("dmg", jewel.v[rank - 1] * jewelRange(socket).filter(id => !state.owned.has(id)).length);
    if (jewel.kind === "leap") gain("guard", -jewel.v[rank - 1]);
  }
  if (on.has("focus") && main) mod().dmg += .01 * Math.min(10, sources.bans ?? 0);
  if (on.has("craft")) sum.damageMult = (sum.damageMult ?? 0) + .015 * Math.min(5, sources.rare ?? 0);
  if (main && note.length) (texts[main] ??= []).push(...note);
  const star = Object.freeze({ on, main, levels, heal: (1 + heal) * (on.has("lastStand") ? .5 : 1), noCrit: on.has("bulwark") });
  stats.push(s => {
    for (const [stat, v] of Object.entries(sum)) s[stat] += v;
    if (on.has("masterpiece") && weapon) { s.atk += weapon.atk * .3; s.matk += weapon.matk * .3; }
    s.ext.star = star;
  });
}

// ───── 戰鬥中 ─────
const memory = new WeakMap();
const recall = game => { if (!memory.has(game)) memory.set(game, { last: {}, marks: new WeakMap(), pool: 0, hurtAt: -99, castAt: -99 }); return memory.get(game); };
const starOf = game => game.pvp || game.guildWar ? null : game.stats?.ext.star;
function ready(game, key, seconds) {
  const { last } = recall(game);
  if (game.time - (last[key] ?? -99) < seconds) return false;
  last[key] = game.time;
  return true;
}
const attacks = weapon => weapon.type !== "buff" && weapon.type !== "orbit";

export const noCrit = game => !!starOf(game)?.noCrit;
/** 冷卻倍率：只影響攻擊技能，增益與環繞技能照舊。雙重詠唱只算真的會連放的技能。 */
export function cooldownFactor(game, weapon) {
  const star = starOf(game);
  if (!star || !attacks(weapon)) return 1;
  return (star.on.has("twin") && !weapon.noRepeat ? 1.7 : 1) * (star.on.has("encore") && weapon.id !== game.basicAttack ? 1.15 : 1);
}
/** 增益時間：只有自己的技能給自己的正面效果。 */
export function buffSeconds(game, effect, value, seconds, skill) {
  return starOf(game)?.on.has("encore") && value > 0 && effect !== "slow" && effect !== "silence" && game.weapons.some(w => w.id === skill) ? seconds * 2 : seconds;
}
/** 治療：先套用治療倍率，滿血多出來的部分交給聖光滿溢。 */
export function healAmount(game, value) {
  const star = starOf(game);
  if (!star || !(value > 0)) return value;
  const healed = value * star.heal;
  if (star.on.has("overflow")) recall(game).pool += Math.max(0, game.hp + healed - game.stats.maxHp);
  return healed;
}
const skillBuffs = game => {
  const found = new Set();
  for (const buff of game.buffs.values()) if (buff.skill && buff.until > game.time && game.weapons.some(w => w.id === buff.skill)) found.add(buff.skill);
  return Math.min(4, found.size);
};

export function installStar(listeners, { basic, decal, ring, random = Math.random }) {
  listeners.damageMult.push((game, enemy, hit, crit) => {
    const star = starOf(game);
    // final 是由另一次命中換算來的傷害，已經乘過了。
    if (!star || hit.final) return 1;
    const { on, main } = star, own = !!main && hit.src === main, state = recall(game);
    let x = 1;
    if (own && star.levels.length) {
      const rank = game.weapons.find(w => w.id === main)?.rank ?? 0;
      let sum = 1;
      for (const [per, cap, least] of star.levels) sum += per * Math.max(least, Math.min(cap, rank));
      x *= sum;
    }
    if (on.has("revenge") && game.time - state.hurtAt < 4) x *= 1.08;
    if (on.has("healthy") && game.hp > game.stats.maxHp * .8) x *= 1.06;
    if (on.has("empower") && game.time - state.castAt < 5) x *= 1.06;
    if (on.has("mark") && state.marks.get(enemy) > game.time) x *= 1.06;
    if (on.has("lastStand") && game.hp < game.stats.maxHp * .5) x *= 1.35;
    if (on.has("bulwark")) x *= 1 + clamp(.15 + game.stats.armor * .02 + game.stats.damageReduction * 1.5, 0, .5);
    if (on.has("overflow") && basic(hit.src)) x *= .5;
    if (on.has("trance") && game.stillTime > 1) x *= 1.18;
    if (on.has("venom")) x *= .9;
    if (on.has("allIn") && !crit) x *= .65;
    if (on.has("encore")) x *= 1 + .06 * skillBuffs(game);
    if (on.has("ally") && COMPANIONS.has(hit.src)) x *= 1.15;
    if (on.has("handOver")) x *= COMPANIONS.has(hit.src) ? 1.5 : .7;
    if (on.has("attuned") && main && hit.src) {
      const element = game.hitElem.get(main);
      if (element && element !== "neutral") x *= (game.hitElem.get(hit.src) ?? "neutral") === element ? 1.25 : .5;
    }
    if (on.has("sniper") || on.has("farShot")) {
      const far = Math.hypot(enemy.x - game.player.x, enemy.y - game.player.y);
      if (on.has("sniper")) x *= 1 + .3 * clamp((far - 180) / 120, -1, 1);
      if (on.has("farShot") && far >= 250) x *= 1.08;
    }
    return x;
  });
  listeners.cast.push((game, weapon) => { const star = starOf(game); if (star?.main === weapon.id) recall(game).castAt = game.time; });
  listeners.hurt.push((game, damage) => {
    const star = starOf(game);
    if (!star || !(damage > 0)) return damage;
    recall(game).hurtAt = game.time;
    return star.on.has("trance") && game.stillTime > 1 ? Math.max(1, Math.round(damage * .8)) : damage;
  });
  listeners.tick.push(game => {
    const star = starOf(game);
    if (!star?.on.has("overflow")) return;
    const state = recall(game), full = game.stats.maxHp * .05;
    if (state.pool < full || !ready(game, "overflow", 1)) return;
    state.pool = 0;
    const { x, y } = game.player, r = 170 * game.stats.areaMult;
    ring(game, { x, y }, r, 0xffe9a0, 420);
    for (const enemy of game.enemiesInRadius(x, y, r)) if (!enemy.dead) game.damageEnemy(enemy, Math.max(game.stats.atk, game.stats.matk) * 3, { src: "star_overflow", part: "Luz" });
  });
  listeners.hit.push((game, enemy, dealt, hit) => {
    const star = starOf(game);
    if (!star?.main) return;
    const { on, main } = star, weapon = game.weapons.find(w => w.id === main);
    if (on.has("auto") && basic(hit.src) && !hit.part && weapon && random() < .08 && ready(game, "auto", .4)) {
      const aim = weapon.aim(game);
      if (aim) weapon.fireBoosted(game, aim, .5);
    }
    if (hit.src !== main || hit.part || !(dealt > 0)) return;
    if (on.has("mark")) recall(game).marks.set(enemy, game.time + 4);
    if (on.has("leech")) game.stealLife(dealt * .03);
    if (on.has("execute") && !enemy.dead && !enemy.def.boss && enemy.hp > 0 && enemy.hp < enemy.maxHp * .1) game.damageEnemy(enemy, enemy.maxHp * 3, { src: main, part: "Remate" });
    // 施放當下就命中時，主程式接著才會設定冷卻，所以等這次施放結束再縮短。
    if (on.has("refresh") && enemy.hp <= 0 && weapon && ready(game, "refresh", 2)) game.schedule(.02, () => { weapon.timer = Math.min(weapon.timer, .3); });
    if (on.has("chain") && random() < .2) {
      const next = game.enemiesInRadius(enemy.x, enemy.y, 220).find(e => e !== enemy && !e.dead);
      if (next) game.schedule(.12, () => { if (!next.dead) game.damageEnemy(next, dealt * .5, { src: main, part: "Rebote", final: true }); });
    }
    if (on.has("field") && ready(game, "field", .8)) {
      const { x, y } = enemy, r = 80 * game.stats.areaMult;
      decal(game, { kind: "circle", x, y, r }, 0xffe9a0, 4);
      for (let second = 1; second <= 4; second++) game.schedule(second, () => {
        for (const e of game.enemiesInRadius(x, y, r)) if (!e.dead) game.damageEnemy(e, dealt * .05, { src: main, part: "Zona", final: true });
      });
    }
  });
}
