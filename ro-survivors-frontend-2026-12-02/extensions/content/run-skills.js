// 開場技能：出發前先選好技能，開場直接佔滿格子；之後升級的卡片自動選。
// 角色存檔欄位：runSkills = 技能代號（依選擇順序），runAuto = false 表示升級時自己選卡，
// runBans = 開場就放逐的技能代號（整場不會出現在升級卡片；同時帶著的就停在 1 級）。

/** 三轉比其他階段多帶兩招。 */
export const THIRD_SLOTS = 2;
export const extraSlots = third => third ? THIRD_SLOTS : 0;

const strings = list => Array.isArray(list) ? [...new Set(list.filter(id => typeof id === "string"))] : [];
export const savedSkills = character => strings(character?.runSkills);
export const savedBans = character => strings(character?.runBans);
/** 用職業星盤的角色預設自己挑戰場卡，另外記在 cardAuto；其他角色照舊預設自動。 */
export const autoCards = (character, lit) => lit ? character?.cardAuto === true : character?.runAuto !== false;

/** 進場時要給的技能與是否自動選卡。沒選過的角色照舊，從空格子開始。plan 是 towerSkillSelection 的結果。 */
export function runStart(character, plan) {
  if (!plan.chosen.length && !plan.lit) return null;
  return { skills: plan.equipped, auto: autoCards(character, plan.lit) };
}

/** 放逐與帶著互不影響：帶著又放逐的技能停在開場等級，升級都給別招。沒開放的技能留在存檔裡但不算數。 */
export const activeBans = (character, plan) => savedBans(character).filter(id => plan.pool.includes(id));

export function toggleBan(character, id) {
  const bans = savedBans(character);
  character.runBans = bans.includes(id) ? bans.filter(key => key !== id) : [...bans, id];
}

/** 自動選卡：先看玩家指定的，再補滿空格，其餘挑稀有度最高的；同分隨機。 */
export function pickLevelCard(cards, focused, random = Math.random) {
  const wanted = cards.find(card => focused.has(card.id));
  if (wanted) return wanted;
  const worth = card => card.isNew ? 100 : card.rarity ?? 0;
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
/** 至少留兩招還能升級，才不會放逐到沒卡可選。 */
export const canBanishSkill = (game, id) => !game.loadout.lit?.length || id.startsWith("battle:") || game.weapons.some(w => w.id === id) && (!game.loadout.lit.includes(id) || game.weapons.filter(w => game.loadout.lit.includes(w.id) && !game.banished.has(w.id)).length > 2);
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
