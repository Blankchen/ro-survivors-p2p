// 點亮的技能要不要帶進場：沿用開場技能 runSkills，兩邊看到的是同一份。
import { litSkills } from "./chart.js";
const rules = { tier: () => 0, reached: () => 3, openAll: () => false };
export const configureSky = own => Object.assign(rules, own);

/** 技能階級：1 一轉、2 二轉、3 進階、4 三轉；0 表示不是可以點亮的技能。正式玩時要自己也轉到那一階。 */
export const allowed = (character, id) => { const tier = rules.tier(id); return tier > 0 && (rules.openAll() || tier <= rules.reached(character)); };
export const starSkills = character => litSkills(character).filter(id => rules.tier(id) > 0);

/** plan 是 { pool, equipped, max }。 */
export function carry(character, id, { pool, equipped, max }) {
  if (equipped.includes(id) || equipped.length >= max || !pool.includes(id)) return false;
  character.runSkills = [...equipped, id];
  return true;
}
export function leave(character, id, { equipped }) { character.runSkills = equipped.filter(key => key !== id); }

/** 樹上的技能用自己最高的一種攻擊力計算，法師點劍士技能也打得動。 */
export function freePower(weapon, stats, scaled) {
  if (!["physical", "magic", "hybrid"].some(tag => weapon.has(tag))) return 1;
  const best = scaled ? Math.max(stats.powerMelee * stats.skillMelee, stats.powerRanged * stats.skillRanged, stats.powerMagic * stats.skillMagic)
    : Math.max(stats.powerMelee, stats.powerRanged, stats.powerMagic);
  return weapon.has("area") ? best * (1 + stats.areaSkillDmg) : best;
}
