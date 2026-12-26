// 技能星圖：全部職業的主動技能都能點亮帶進場，不限自己的職業。
// 點亮的外職技能存在 starChart.skills；要帶哪幾招沿用開場技能 runSkills，兩邊看到的是同一份。
export const SKILL_LIMIT = 12;
const rules = { tier: () => 0, reached: () => 3, openAll: () => false };
export const configureSky = own => Object.assign(rules, own);

const list = value => Array.isArray(value) ? [...new Set(value.filter(id => typeof id === "string"))] : [];
/** 技能階級：1 一轉、2 二轉、3 進階、4 三轉；0 表示不是可以點亮的技能。正式玩時要自己也轉到那一階。 */
export const allowed = (character, id) => { const tier = rules.tier(id); return tier > 0 && (rules.openAll() || tier <= rules.reached(character)); };
export function starSkills(character) {
  if (!character || character.pvpWeapon || character.warTalentIds) return [];
  return list(character.starChart?.skills).filter(id => allowed(character, id)).slice(0, SKILL_LIMIT);
}
/** 點亮並帶上。native 是不靠星圖就會的技能，max 是能帶幾招，carried 是目前真的帶著的。 */
export function light(character, id, { native, carried, max }) {
  if (carried.includes(id) || carried.length >= max || !native.includes(id) && !allowed(character, id)) return false;
  const run = list(character.runSkills).filter(key => carried.includes(key));
  if (!native.includes(id)) {
    // 沒帶著的舊技能讓位，否則點過的技能會一直佔名額。
    const kept = starSkills(character).filter(key => key !== id && (carried.includes(key) || starSkills(character).length < SKILL_LIMIT));
    character.starChart = { ...character.starChart, v: 1, skills: [...kept, id] };
  }
  character.runSkills = [...run, id];
  return true;
}
export function unlight(character, id) {
  character.runSkills = list(character.runSkills).filter(key => key !== id);
  if (character.starChart?.skills) character.starChart = { ...character.starChart, skills: list(character.starChart.skills).filter(key => key !== id) };
}

/** 外職技能用自己最高的一種攻擊力計算，法師點劍士技能也打得動。 */
export function freePower(weapon, stats, scaled) {
  if (!["physical", "magic", "hybrid"].some(tag => weapon.has(tag))) return 1;
  const best = scaled ? Math.max(stats.powerMelee * stats.skillMelee, stats.powerRanged * stats.skillRanged, stats.powerMagic * stats.skillMagic)
    : Math.max(stats.powerMelee, stats.powerRanged, stats.powerMagic);
  return weapon.has("area") ? best * (1 + stats.areaSkillDmg) : best;
}
