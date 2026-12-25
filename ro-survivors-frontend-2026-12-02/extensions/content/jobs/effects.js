// 天賦效果。jobs.json 的每個節點只有 [種類, 每級數值, 秒數]，這裡把種類變成實際作用與說明，
// 所以新職業不必寫任何天賦程式。數值與一、二轉的天賦樹同一套尺度（例如標記每級 5%、流血每級 15%），不需換算。
import { thirdNode, thirdState } from "./state.js";

const pct = (n, digits = 1) => `${Math.round(n * 100 * 10 ** digits) / 10 ** digits}%`;
const num = n => `${Math.round(n * 100) / 100}`;
const STATS = {
  haste: ["haste", v => `冷卻加速 +${pct(v)}`, v => `+${pct(v)} haste`],
  dmg: ["damageMult", v => `所有傷害 +${pct(v)}`, v => `+${pct(v)} damage`],
  crit: ["critChance", v => `暴擊率 +${pct(v)}`, v => `+${pct(v)} critical chance`],
  critDmg: ["critMult", v => `暴擊傷害 +${pct(v)}`, v => `+${pct(v)} critical damage`],
  hp: ["maxHpPct", v => `最大 HP +${pct(v)}`, v => `+${pct(v)} max HP`],
  area: ["areaMult", v => `所有技能範圍 +${pct(v)}`, v => `+${pct(v)} area`],
  guard: ["damageReduction", v => `受到傷害 −${pct(v)}`, v => `-${pct(v)} damage taken`],
  armor: ["armor", v => `護甲 +${num(v)}`, v => `+${num(v)} armor`],
  flee: ["flee", v => `閃避 +${pct(v)}`, v => `+${pct(v)} flee`],
  speed: ["speedMult", v => `移動速度 +${pct(v)}`, v => `+${pct(v)} movement speed`],
  boss: ["bossEliteMult", v => `對首領與菁英傷害 +${pct(v)}`, v => `+${pct(v)} damage to bosses and elites`],
  pierce: ["pierceChance", v => `投射物貫穿率 +${pct(v)}`, v => `+${pct(v)} pierce chance`],
  double: ["doubleChance", v => `攻擊技能連續施放兩次的機率 +${pct(v)}`, v => `+${pct(v)} chance to cast twice`],
};
const MODS = {
  skillHaste: ["cd", v => `冷卻加速 +${pct(v)}`, v => `+${pct(v)} haste`],
  skillDmg: ["dmg", v => `傷害 +${pct(v)}`, v => `+${pct(v)} damage`],
  skillArea: ["area", v => `範圍 +${pct(v)}`, v => `+${pct(v)} area`],
  skillCount: ["count", v => `攻擊次數 +${v}`, v => `+${v} hits`],
  skillTime: ["duration", v => `持續時間 +${pct(v)}`, v => `+${pct(v)} duration`],
};
const HITS = {
  mark: [v => ({ mark: v, markTime: 4 }), v => `命中後 4 秒內，目標受到的傷害 +${pct(v)}`, v => `targets take +${pct(v)} damage for 4 s`],
  critHit: [v => ({ critDmg: v }), v => `暴擊時傷害再 +${pct(v)}`, v => `criticals deal +${pct(v)} damage`],
  bleed: [v => ({ bleed: v }), v => `3 秒內追加本招傷害 ${pct(v)} 的流血`, v => `bleeds for ${pct(v)} of its damage over 3 s`],
  slow: [v => ({ slow: v }), v => `緩速 ${num(v)} 秒`, v => `slows for ${num(v)} s`],
  blind: [v => ({ blind: v }), v => `致盲 ${num(v)} 秒`, v => `blinds for ${num(v)} s`],
  stun: [v => ({ stun: 1, stunChance: v }), v => `${pct(v)} 機率暈眩 1 秒`, v => `${pct(v)} chance to stun for 1 s`],
  weaken: [v => ({ weaken: v, weakenTime: 5 }), v => `5 秒內目標造成的傷害 −${pct(v)}`, v => `targets deal ${pct(v)} less damage for 5 s`],
};
const BUFFS = { buffDmg: ["damage", "傷害", "damage"], buffSpeed: ["speed", "移動速度", "movement speed"], buffCrit: ["crit", "暴擊率", "critical chance"] };
// 終極天賦。mod 直接改技能本身；其餘由下面的監聽器處理。
const FINALS = {
  heavy: { mod: { dmg: 1.2, area: 0.3 }, zh: "傷害 +120%、範圍 +30%", en: "+120% damage and +30% area" },
  quick: { mod: { cd: 0.6 }, zh: "冷卻加速 +60%", en: "+60% haste" },
  echo: { mod: { double: 1 }, zh: "每次都會連續施放兩次", en: "always casts twice" },
  long: { mod: { duration: 1 }, zh: "持續時間加倍", en: "lasts twice as long" },
  more: { mod: { count: 3 }, zh: "攻擊次數 +3", en: "+3 hits" },
  control: { hit: { stun: 1, stunChance: 1 }, zh: "命中必定暈眩一般敵人 1 秒", en: "always stuns regular enemies for 1 s" },
  field: { zh: "命中處留下 4 秒的餘波，每秒造成該次傷害的 15%", en: "leaves a 4 s zone dealing 15% of the hit each second" },
  chain: { zh: "每次命中彈向另一名敵人，造成一半傷害", en: "each hit bounces to another enemy for half damage" },
  execute: { zh: "直接擊倒 HP 低於 20% 的一般敵人", en: "finishes regular enemies below 20% HP" },
  refresh: { zh: "擊倒敵人時立刻冷卻完成（每秒最多一次）", en: "a kill recharges it at once (once a second)" },
  leech: { zh: "回復所造成傷害的 10% HP", en: "heals you for 10% of its damage" },
  empower: { zh: "施放後 5 秒內傷害 +15%", en: "casting grants +15% damage for 5 s" },
  auto: { zh: "普通攻擊命中時有 12% 機率免費施放，威力 60%", en: "basic hits have a 12% chance to cast it free at 60% power" },
};
const flag = (kind, skill) => `third.${kind}.${skill}`;
export const EFFECT_KINDS = Object.freeze({ stats: STATS, mods: MODS, hits: HITS, buffs: BUFFS, finals: FINALS });

/** 節點在指定級數的說明。text(en, zh) 由介面傳入。 */
export function describeNode(node, rank, text) {
  const at = Math.max(1, rank), v = node.value * at;
  const name = node.skill && text(node.skill.en, node.skill.zh);
  if (node.kind === "learn") return text(`Unlocks ${name} in level-up cards.`, `學會「${name}」，遠征升級時會出現這張技能卡。`);
  if (STATS[node.kind]) return text(STATS[node.kind][2](v), STATS[node.kind][1](v));
  if (node.kind === "skillDmg" && !node.skill.damage) return text(`${name}: +${pct(v)} potency`, `「${name}」效果 +${pct(v)}`);
  if (MODS[node.kind]) return text(`${name}: ${MODS[node.kind][2](v)}`, `「${name}」${MODS[node.kind][1](v)}`);
  if (HITS[node.kind]) return text(`${name} ${HITS[node.kind][2](v)}`, `「${name}」${HITS[node.kind][1](v)}`);
  if (BUFFS[node.kind]) {
    const [, zh, en] = BUFFS[node.kind];
    return text(`Casting ${name} grants +${pct(v)} ${en} for ${node.secs} s`, `施放「${name}」後 ${node.secs} 秒內${zh} +${pct(v)}`);
  }
  return text(`${name}: ${FINALS[node.kind].en}`, `「${name}」${FINALS[node.kind].zh}`);
}

/** 把配點加進 yg() 正在組的 loadout。mods、texts、stats、learned 都是它的區域資料。 */
export function applyThird(character, { mods, texts, stats, learned, emptyMod, text, talents: tree }) {
  const state = thirdState(character);
  if (!state && !tree) return;
  const def = state?.def, talents = tree ?? state.talents;
  // 沒有進階二轉的職業（忍者、神槍手、拳聖、悟靈士）在這裡補上同等的體質。
  if (def) {
    stats.push(s => { s.ext.advancedJob = true; s.ext.thirdJob = def.id; if (def.hp) s.maxHpPct += def.hp; });
    learned.push(...def.grants);
  }
  for (const [id, rank] of Object.entries(talents)) {
    const node = thirdNode(id), v = node.value * rank, skill = node.skill?.id;
    if (node.kind === "learn") { learned.push(skill); continue; }
    if (STATS[node.kind]) { stats.push(s => { s[STATS[node.kind][0]] += v; }); continue; }
    const mod = mods[skill] ??= emptyMod(), final = FINALS[node.kind];
    if (MODS[node.kind]) mod[MODS[node.kind][0]] += v;
    if (HITS[node.kind] || final?.hit) Object.assign(mod.hit, final?.hit ?? HITS[node.kind][0](v));
    if (BUFFS[node.kind]) stats.push(s => { s.ext[flag(node.kind, skill)] = v; s.ext[flag(node.kind, skill) + ".secs"] = node.secs; });
    for (const [key, value] of Object.entries(final?.mod ?? {})) mod[key] += value;
    if (final && !final.mod && !final.hit) stats.push(s => { s.ext[flag(node.kind, skill)] = 1; });
    (texts[skill] ??= []).push({ name: text(node.en, node.zh), text: describeNode(node, rank, text) });
  }
}

const waits = new WeakMap();
function ready(game, key, seconds) {
  if (!waits.has(game)) waits.set(game, new Map());
  const last = waits.get(game);
  if (game.time - (last.get(key) ?? -99) < seconds) return false;
  last.set(key, game.time);
  return true;
}

/** listeners 是主程式的 { hit, cast, … }；fx 見 skills.js。 */
export function installEffects(listeners, isThird, { decal, basic }) {
  const has = (game, kind, id) => game.stats.ext[flag(kind, id)] ?? 0;
  listeners.cast.push((game, weapon) => {
    if (!isThird(weapon.id)) return;
    // 技能自己已經給同一種增益時相加，否則較小的天賦增益會被蓋掉而沒有作用。
    const grant = (buff, value, seconds) => {
      const own = weapon.selfBuffs?.[buff];
      game.addBuff(buff, value + (own?.value ?? 0), Math.max(seconds, own?.seconds ?? 0), weapon.id);
      weapon.selfBuffs = { ...weapon.selfBuffs, [buff]: { value: value + (own?.value ?? 0), seconds: Math.max(seconds, own?.seconds ?? 0) } };
    };
    for (const [kind, [buff]] of Object.entries(BUFFS)) {
      const value = has(game, kind, weapon.id);
      if (value) grant(buff, value, game.stats.ext[flag(kind, weapon.id) + ".secs"]);
    }
    if (has(game, "empower", weapon.id)) grant("damage", 0.15, 5);
  });
  listeners.hit.push((game, enemy, dealt, hit) => {
    const id = hit.src;
    if (basic(id) && !hit.part) {
      for (const weapon of game.weapons) {
        if (!isThird(weapon.id) || !has(game, "auto", weapon.id) || Math.random() >= 0.12 || !ready(game, `auto.${weapon.id}`, 0.4)) continue;
        const aim = weapon.aim(game);
        if (aim) weapon.fireBoosted(game, aim, 0.6);
      }
    }
    if (!isThird(id) || hit.part || !(dealt > 0)) return;
    if (has(game, "leech", id)) game.healPlayer(dealt * 0.1);
    if (has(game, "execute", id) && !enemy.dead && !enemy.def.boss && enemy.hp > 0 && enemy.hp < enemy.maxHp * 0.2)
      game.damageEnemy(enemy, enemy.maxHp * 3, { src: id, part: "Remate" });
    if (has(game, "refresh", id) && enemy.hp <= 0 && ready(game, `refresh.${id}`, 1)) {
      const weapon = game.weapons.find(w => w.id === id);
      // 施放當下就命中時，主程式接著才會設定冷卻，所以等這次施放結束再縮短。
      if (weapon) game.schedule(0.02, () => { weapon.timer = Math.min(weapon.timer, 0.3); });
    }
    if (has(game, "chain", id)) {
      const next = game.enemiesInRadius(enemy.x, enemy.y, 220).find(e => e !== enemy && !e.dead);
      if (next) game.schedule(0.12, () => { if (!next.dead) game.damageEnemy(next, dealt * 0.5, { src: id, part: "Rebote", final: true }); });
    }
    if (has(game, "field", id) && ready(game, `field.${id}`, 0.6)) {
      const spot = { x: enemy.x, y: enemy.y }, r = 80 * game.stats.areaMult;
      decal(game, { kind: "circle", ...spot, r }, game.weapons.find(w => w.id === id)?.skill.color ?? 0xffffff, 4);
      for (let second = 1; second <= 4; second++) game.schedule(second, () => {
        for (const e of game.enemiesInRadius(spot.x, spot.y, r)) if (!e.dead) game.damageEnemy(e, dealt * 0.15, { src: id, part: "Zona", final: true });
      });
    }
  });
}
