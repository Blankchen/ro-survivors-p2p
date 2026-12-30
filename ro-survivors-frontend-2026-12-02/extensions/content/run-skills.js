// 場內技能：舊天賦在「技能星圖」點亮的招式（存檔欄位 runSkills，依選擇順序）就是這一場要帶的招，空格自動補滿（run-jobs.js 的 fullStart）。

import { lockedSkills } from "./run-jobs.js";

/** 三轉比其他階段多帶兩招。 */
export const THIRD_SLOTS = 2;
export const extraSlots = third => third ? THIRD_SLOTS : 0;

const strings = list => Array.isArray(list) ? [...new Set(list.filter(id => typeof id === "string"))] : [];
export const savedSkills = character => strings(character?.runSkills);
/** 進場時要給的技能；沒有就傳回 null，從空格子開始。plan 是 towerSkillSelection 的結果。 */
export const runStart = plan => plan.chosen.length || plan.lit ? plan.equipped : null;

/** 自動選技能，以及組隊時一次補很多級的前面幾級：先看玩家指定的，再補滿空格，其餘挑稀有度最高的；同分隨機。 */
export function pickLevelCard(cards, focused, random = Math.random) {
  const wanted = cards.find(card => focused.has(card.id));
  if (wanted) return wanted;
  const worth = card => (card.isNew ? 100 : 0) + (card.rarity ?? 0);
  const top = Math.max(...cards.map(worth)), best = cards.filter(card => worth(card) === top);
  return best[Math.floor(random() * best.length)];
}

// ───── 職業星盤的場內升級 ─────
// 用星盤時帶的招式開場就齊了，升級只剩強化可挑，所以格數、卡片與放逐另外算。lit 是點亮的技能代號。
/** 沒買過事蹟獎勵也有的基本次數；買得更多就用買的，關掉的不給。 */
export const CHART_PERKS = Object.freeze({ reroll: 3, reroll_card: 3, banish: 1, banish_up: 2, focus: 1 });
export const chartPerks = (perks, lit, enabled = () => true) => lit?.length ? Object.fromEntries(Object.entries(perks).map(([id, n]) => [id, enabled(id) ? Math.max(n, CHART_PERKS[id] ?? 0) : n])) : perks;
/** 普通攻擊不佔升級卡。 */
export const skipsCard = (game, id) => !!game.loadout.lit?.length && id === game.basicAttack;
/** 至少留兩招還能升級，才不會放逐到沒卡可選；還沒解鎖的招不能放逐。 */
export const canBanishSkill = (game, id) => !lockedSkills(game).includes(id) && (!game.loadout.lit?.length || id.startsWith("battle:") || game.weapons.some(w => w.id === id) && (!game.loadout.lit.includes(id) || game.weapons.filter(w => game.loadout.lit.includes(w.id) && !game.banished.has(w.id)).length > 2));
/** 招式太少湊不滿三張時，同一招給不同的強化。 */
export function fillCards(game, cards, size = 3) {
  if (!game.loadout.lit?.length) return cards;
  const list = game.weapons.filter(w => !skipsCard(game, w.id) && !game.banished.has(w.id));
  for (let tries = 0; list.length && cards.length < size && tries < 40; tries++) {
    const weapon = list[tries % list.length], upgrade = weapon.rollUpgrade(game);
    if (upgrade && !cards.some(c => c.id === weapon.id && c.upgrade?.aspect === upgrade.aspect)) cards.push({ id: weapon.id, rank: weapon.rank + 1, isNew: false, rarity: upgrade.rarity, upgrade });
  }
  return cards;
}
