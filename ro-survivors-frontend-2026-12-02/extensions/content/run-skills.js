// 開場技能：出發前先選好技能，開場直接佔滿格子；之後升級的卡片自動選。
// 角色存檔欄位：runSkills = 技能代號（依選擇順序），runAuto = false 表示升級時自己選卡，
// runBans = 開場就放逐的技能代號（整場不會出現在升級卡片）。

/** 三轉比其他階段多帶兩招。 */
export const THIRD_SLOTS = 2;
export const extraSlots = third => third ? THIRD_SLOTS : 0;

const strings = list => Array.isArray(list) ? [...new Set(list.filter(id => typeof id === "string"))] : [];
export const savedSkills = character => strings(character?.runSkills);
export const savedBans = character => strings(character?.runBans);
export const autoCards = character => character?.runAuto !== false;

/** 進場時要給的技能與是否自動選卡。沒選過的角色照舊，從空格子開始。plan 是 towerSkillSelection 的結果。 */
export function runStart(character, plan) {
  if (!plan.chosen.length) return null;
  return { skills: plan.equipped, auto: autoCards(character) };
}

/** 一招不能同時帶著又放逐：帶著的優先，天賦給的也不能放逐。沒開放的技能留在存檔裡但不算數。 */
export const activeBans = (character, plan) => savedBans(character).filter(id => plan.pool.includes(id) && !plan.equipped.includes(id));

/** 切換放逐，並從開場技能拿掉；bring 則是改成帶著，同時取消放逐。 */
export function toggleBan(character, id) {
  const bans = savedBans(character), banned = bans.includes(id);
  character.runBans = banned ? bans.filter(key => key !== id) : [...bans, id];
  if (!banned) character.runSkills = savedSkills(character).filter(key => key !== id);
}
export function bring(character, skills) {
  character.runSkills = skills;
  character.runBans = savedBans(character).filter(id => !skills.includes(id));
}

/** 自動選卡：先看玩家指定的，再補滿空格，其餘挑稀有度最高的；同分隨機。 */
export function pickLevelCard(cards, focused, random = Math.random) {
  const wanted = cards.find(card => focused.has(card.id));
  if (wanted) return wanted;
  const worth = card => card.isNew ? 100 : card.rarity ?? 0;
  const top = Math.max(...cards.map(worth)), best = cards.filter(card => worth(card) === top);
  return best[Math.floor(random() * best.length)];
}
