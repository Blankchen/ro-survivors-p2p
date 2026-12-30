// 帶進場的招式：全部在場外配好（天賦星盤帶的招、舊星盤點亮的、技能星圖帶著的）。一般遠征開場只有第一招，其餘靠場內選卡一招一招解鎖。純邏輯，不匯入主程式。
/** 一般遠征與深淵：小強化自動給，只有關鍵選擇才停下來。對戰、公會戰、世界王、討伐與無盡有自己的升級規則。 */
export const keyChoices = game => !game.pvp && !game.guildWar && !game.endless && !game.wbRun && !game.raid && !game.isStory && !game.isSkillTest;

/** 沒有星盤的職業要帶的招：自己點亮的排前面，空格依序補上推薦的、會攻擊的、其他會用的。plan 是 towerSkillSelection 的結果。 */
export function fullStart(plan, { recommended = [], attack = () => true, tier = () => 0, usable = () => true } = {}) {
  if (plan.lit) return plan.equipped;
  const rest = plan.pool.filter(usable), order = [...recommended.filter(id => rest.includes(id)), ...rest.filter(attack).sort((a, b) => tier(b) - tier(a)), ...rest];
  return [...new Set([...plan.equipped, ...order])].slice(0, plan.max);
}

const carried = game => (game.weapons ?? []).map(w => w.id).filter(id => id !== game.basicAttack);
/** 身上的招式，投入最多的排前面；第一個攻擊招就是主招。 */
export const ownSkills = game => game.loadout?.lit?.length ? game.loadout.lit : carried(game);
/** 用星盤的技能格數就是帶的招數；不是星盤職業傳回 0。 */
export const runSlots = game => game.loadout?.lit?.length ?? 0;

// ───── 場內解鎖 ─────
const locks = new WeakMap();
/** 還沒解鎖的招式，照解鎖順序。 */
export const lockedSkills = game => locks.get(game) ?? [];
/** 進場：只留一招會攻擊的，其餘先鎖著，攻擊招排前面。天賦送的招已經在身上，就不再多給。own 是玩家指定的順序，照給不換。傳回開場要給的。 */
export function lockSkills(game, start, attack = () => true, own = []) {
  const owned = carried(game), rest = start.filter(id => !owned.includes(id)), auto = rest.filter(id => !own.includes(id)), order = [...own.filter(id => rest.includes(id)), ...auto.filter(attack), ...auto.filter(id => !attack(id))];
  const first = own.length ? owned.includes(own[0]) : owned.some(attack);
  const given = first ? [] : order.splice(0, 1);
  locks.set(game, order);
  return given;
}
/** 學會一招：強化程度跟上身上其他招的平均，太晚學也用得上。 */
export function learnSkill(game, id) {
  const left = lockedSkills(game);
  if (!left.includes(id)) return false;
  locks.set(game, left.filter(other => other !== id));
  const ranks = game.weapons.filter(w => w.id !== game.basicAttack && w.id !== id).map(w => w.rank), made = game.weapons.find(w => w.id === id);
  const goal = ranks.length ? Math.ceil(ranks.reduce((sum, n) => sum + n, 0) / ranks.length) : 1;
  while (made && made.rank < goal) { const up = made.rollUpgrade(game); if (!up) break; made.applyUpgrade(up); }
  return true;
}
/** 續玩時還原；身上已經有的、認不得的都不算。 */
export function restoreLocks(game, saved) {
  const own = carried(game);
  locks.set(game, Array.isArray(saved) ? [...new Set(saved.filter(id => typeof id === "string" && !own.includes(id) && game.skillDef?.(id)))] : []);
}

/** 續玩：改版前存的進度可能還沒學齊、或學了別招，換成場外配好的那一組，強化程度跟上。 */
export function resumeRun(game) {
  const lit = game.loadout?.lit;
  if (!lit?.length || !keyChoices(game)) return;
  const old = game.weapons.filter(w => w.id !== game.basicAttack), extra = old.filter(w => !lit.includes(w.id)), missing = lit.filter(id => !old.some(w => w.id === id) && !lockedSkills(game).includes(id));
  if (!extra.length && !missing.length) return;
  const goal = old.length ? Math.ceil(old.reduce((sum, w) => sum + w.rank, 0) / old.length) : 1;
  for (const w of extra) w.destroy?.(game);
  game.weapons = game.weapons.filter(w => !extra.includes(w));
  game.slots = game.slots.filter(id => !extra.some(w => w.id === id));
  for (const id of missing) {
    game.addWeapon(id);
    const made = game.weapons.find(w => w.id === id);
    while (made && made.rank < goal) { const up = made.rollUpgrade(game); if (!up) break; made.applyUpgrade(up); }
  }
  game.recomputeStats();
}
