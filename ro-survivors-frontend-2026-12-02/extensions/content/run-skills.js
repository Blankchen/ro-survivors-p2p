// 開場技能：出發前先選好技能，開場直接佔滿格子；之後升級的卡片自動選。
// 角色存檔欄位：runSkills = 技能代號（依選擇順序），runAuto = false 表示升級時自己選卡。

/** 三轉比其他階段多帶兩招。 */
export const THIRD_SLOTS = 2;
export const extraSlots = third => third ? THIRD_SLOTS : 0;

export const savedSkills = character => Array.isArray(character?.runSkills) ? character.runSkills.filter(id => typeof id === "string") : [];
export const autoCards = character => character?.runAuto !== false;

/** 進場時要給的技能與是否自動選卡。沒選過的角色照舊，從空格子開始。plan 是 towerSkillSelection 的結果。 */
export function runStart(character, plan) {
  if (!plan.chosen.length) return null;
  return { skills: plan.equipped, auto: autoCards(character) };
}

/** 自動選卡：先看玩家指定的，再補滿空格，其餘挑稀有度最高的；同分隨機。 */
export function pickLevelCard(cards, focused, random = Math.random) {
  const wanted = cards.find(card => focused.has(card.id));
  if (wanted) return wanted;
  const worth = card => card.isNew ? 100 : card.rarity ?? 0;
  const top = Math.max(...cards.map(worth)), best = cards.filter(card => worth(card) === top);
  return best[Math.floor(random() * best.length)];
}
