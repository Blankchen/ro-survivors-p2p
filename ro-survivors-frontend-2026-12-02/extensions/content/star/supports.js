// 輔助寶石：嵌在主修技能上，改變那一招的打法，多半有代價。存在 starChart.supports = [id…]，隨時免費更換。
// 不匯入主程式，單元測試可以直接載入。
export const BASE_SLOTS = 2, THIRD_SLOTS = 3;

/** more 是主修傷害倍率；cd 是冷卻倍率；mod、hit 是主程式的技能欄位；needs 是這招要有的特性；not 是不能同時嵌的。 */
export const SUPPORTS = Object.freeze([
  { id: "multi", icon: "ac_double", zh: "多重施放", en: "Multiple", needs: "count", mod: { count: 2 }, more: .55, dzh: "攻擊次數（或目標、投射物）+2", den: "+2 hits, targets or projectiles", czh: "傷害 −45%", cen: "45% less damage" },
  { id: "chain", icon: "wz_jupitel", zh: "連鎖", en: "Chain", needs: "attack", more: .85, dzh: "命中後再彈向最多 2 名敵人，各造成 40% 傷害（每 0.15 秒最多一次）", den: "hits bounce to up to 2 more enemies for 40% (once every 0.15 s)", czh: "傷害 −15%", cen: "15% less damage" },
  { id: "wide", icon: "wz_estimation", zh: "擴大範圍", en: "Wide", needs: "area", not: "focus", mod: { area: .6 }, more: .9, dzh: "範圍 +60%", den: "+60% area", czh: "傷害 −10%", cen: "10% less damage" },
  { id: "focus", icon: "sm_fatalblow", zh: "集中威力", en: "Concentrated", needs: "area", not: "wide", mod: { area: -.35 }, more: 1.35, dzh: "傷害 +35%", den: "35% more damage", czh: "範圍 −35%", cen: "35% less area" },
  { id: "twice", icon: "pf_doublecasting", zh: "雙重施放", en: "Repeat", needs: "repeat", not: "heavy", mod: { double: 1 }, cd: 1.6, dzh: "每次都連續施放兩次", den: "always casts twice", czh: "冷卻時間 +60%", cen: "60% longer cooldown" },
  { id: "swift", icon: "bs_adrenaline", zh: "快速施放", en: "Swift", needs: "", not: "heavy", cd: .78, more: .95, dzh: "冷卻時間 −22%", den: "22% shorter cooldown", czh: "傷害 −5%", cen: "5% less damage" },
  { id: "heavy", icon: "lk_aurablade", zh: "蓄力重擊", en: "Heavy", needs: "attack", not: "swift", more: 1.7, cd: 1.5, dzh: "傷害 +70%", den: "70% more damage", czh: "冷卻時間 +50%", cen: "50% longer cooldown" },
  { id: "burst", icon: "asc_breaker", zh: "擊殺爆炸", en: "Detonate", needs: "attack", dzh: "擊倒的敵人會爆炸，對周圍造成牠最大 HP 10% 的傷害", den: "enemies it kills explode for 10% of their max HP", czh: "對頭目傷害 −10%", cen: "10% less damage to bosses" },
  { id: "cull", icon: "as_sonicblow", zh: "處決", en: "Culling", needs: "attack", dzh: "對 HP 低於 35% 的敵人傷害 +50%，低於 10% 的一般敵人直接擊倒", den: "+50% damage below 35% HP; finishes regular enemies below 10%", czh: "對滿血敵人傷害 −20%", cen: "20% less damage to full-HP enemies" },
  { id: "drain", icon: "al_heal", zh: "生命偷取", en: "Life Leech", needs: "attack", more: .92, dzh: "造成傷害的 4% 轉為 HP（與吸血共用每秒上限）", den: "4% of its damage heals you (shares the lifesteal cap)", czh: "傷害 −8%", cen: "8% less damage" },
  { id: "bleed", icon: "as_venomknife", zh: "撕裂傷口", en: "Lacerate", needs: "attack", hit: { bleed: .45 }, more: .85, dzh: "3 秒內追加該次傷害 45% 的流血", den: "bleeds for 45% of the hit over 3 s", czh: "直接傷害 −15%", cen: "15% less direct damage" },
  { id: "vengeance", icon: "kn_autocounter", zh: "受擊反擊", en: "Cast when Hit", needs: "attack", more: .9, dzh: "受到傷害時免費施放一次，威力 70%（每 1.5 秒最多一次）", den: "casts free at 70% power when you are hit (every 1.5 s)", czh: "傷害 −10%", cen: "10% less damage" },
  { id: "lasting", icon: "pr_gloria", zh: "持久", en: "Lasting", needs: "duration", mod: { duration: .6 }, cd: 1.1, dzh: "持續時間 +60%", den: "60% longer duration", czh: "冷卻時間 +10%", cen: "10% longer cooldown" },
]);
const byId = new Map(SUPPORTS.map(s => [s.id, s]));
export const supportOf = id => byId.get(id);

const rules = { traits: () => new Set(), third: () => false, main: () => null };
/** traits(技能) 回傳這招的特性集合：attack、count、area、duration；third(character) 是有沒有三轉。 */
export const configureSupports = own => Object.assign(rules, own);

export const slotsOf = character => rules.third(character) ? THIRD_SLOTS : BASE_SLOTS;
export const fits = (support, skill) => !support.needs || rules.traits(skill).has(support.needs);
const clash = (a, b) => a.not === b.id || b.not === a.id;
/** 目前生效的輔助：對主修沒用的、互斥的、超出格數的都略過，但存檔保留，換回主修就恢復。 */
export function activeSupports(character, main = rules.main(character)) {
  if (!main || !character || character.pvpWeapon || character.warTalentIds || character.id === "inspect") return [];
  const saved = character.starChart?.supports, out = [];
  for (const id of new Set(Array.isArray(saved) ? saved : [])) {
    const s = byId.get(id);
    if (s && out.length < slotsOf(character) && fits(s, main) && !out.some(o => clash(o, s))) out.push(s);
  }
  return out;
}
/** 不能嵌的原因：null 表示可以。 */
export function supportBlocked(character, id) {
  const main = rules.main(character), s = byId.get(id), now = activeSupports(character, main);
  if (!main) return "main";
  if (!s || !fits(s, main)) return "unfit";
  if (now.includes(s)) return null;
  if (now.some(o => clash(o, s))) return "clash";
  return now.length >= slotsOf(character) ? "full" : null;
}
export function toggleSupport(character, id) {
  if (supportBlocked(character, id)) return false;
  const now = activeSupports(character).map(s => s.id);
  character.starChart = { ...character.starChart, v: 1, supports: now.includes(id) ? now.filter(x => x !== id) : [...now, id] };
  return true;
}

export function applySupports(character, { mods, texts, stats, emptyMod, text }) {
  const main = rules.main(character), list = activeSupports(character, main);
  if (!list.length) return;
  const mod = mods[main] ??= emptyMod();
  for (const s of list) {
    for (const [key, v] of Object.entries(s.mod ?? {})) mod[key] += v;
    for (const [key, v] of Object.entries(s.hit ?? {})) mod.hit[key] = (mod.hit[key] ?? 0) + v;
    (texts[main] ??= []).push({ name: text(s.en, s.zh), text: text(`${s.den}; ${s.cen}`, `${s.dzh}；${s.czh}`) });
  }
  const gems = Object.freeze({ main, on: new Set(list.map(s => s.id)), more: list.reduce((n, s) => n * (s.more ?? 1), 1), cd: list.reduce((n, s) => n * (s.cd ?? 1), 1) });
  stats.push(s => { s.ext.gems = gems; });
}

const last = new WeakMap(), chained = new WeakMap();
const gemsOf = game => game.pvp || game.guildWar ? null : game.stats?.ext.gems;
export const supportCooldown = (game, weapon) => { const gems = gemsOf(game); return gems?.main === weapon.id ? gems.cd : 1; };

export function installSupports(listeners) {
  listeners.damageMult.push((game, enemy, hit) => {
    const gems = gemsOf(game);
    if (!gems || hit.src !== gems.main || hit.final) return 1;
    let x = gems.more;
    if (gems.on.has("burst") && enemy.def?.boss) x *= .9;
    if (gems.on.has("cull")) x *= enemy.hp < enemy.maxHp * .35 ? 1.5 : enemy.hp >= enemy.maxHp ? .8 : 1;
    return x;
  });
  listeners.hit.push((game, enemy, dealt, hit) => {
    const gems = gemsOf(game);
    if (!gems || hit.src !== gems.main || hit.part || !(dealt > 0)) return;
    const near = r => game.enemiesInRadius(enemy.x, enemy.y, r).filter(e => e !== enemy && !e.dead);
    if (gems.on.has("drain")) game.stealLife(dealt * .04);
    if (gems.on.has("chain") && game.time - (chained.get(game) ?? -99) >= .15) {
      const next = near(240).slice(0, 2);
      if (next.length) chained.set(game, game.time), game.schedule(.12, () => { for (const e of next) if (!e.dead) game.damageEnemy(e, dealt * .4, { src: gems.main, part: "Rebote", final: true }); });
    }
    if (gems.on.has("burst") && enemy.hp <= 0) {
      const all = near(130), blast = enemy.maxHp * .1;
      if (all.length) game.schedule(.08, () => { for (const e of all) if (!e.dead) game.damageEnemy(e, blast, { src: gems.main, part: "Estallido", final: true }); });
    }
    if (gems.on.has("cull") && !enemy.dead && !enemy.def.boss && enemy.hp > 0 && enemy.hp < enemy.maxHp * .1) game.damageEnemy(enemy, enemy.maxHp * 3, { src: gems.main, part: "Remate" });
  });
  listeners.hurt.push((game, damage) => {
    const gems = gemsOf(game);
    if (!gems?.on.has("vengeance") || !(damage > 0) || game.time - (last.get(game) ?? -99) < 1.5) return damage;
    last.set(game, game.time);
    const weapon = game.weapons.find(w => w.id === gems.main);
    // 等這次受傷結算完再反擊。
    if (weapon) game.schedule(.02, () => { const aim = weapon.isCasting() ? null : weapon.aim(game); if (aim) weapon.fireBoosted(game, aim, .7); });
    return damage;
  });
}
