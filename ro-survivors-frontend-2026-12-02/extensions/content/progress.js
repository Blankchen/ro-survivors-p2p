// 關卡與轉職的進度規則，主程式與三轉共用。
export const progress = {
  /** 劇情一律不用打：關卡直接進一般遠征，二轉、覺醒、進階二轉在角色的天賦頁籤直接轉。 */
  skipStory: true,
  /** 測試期間：全部關卡開放，轉職不看等級。正式玩時改成 false，就恢復「打完前一關」與職業等級條件。 */
  openAll: true,
  /** 大天賦樹與昇華。改成 false 會回到各職業分開的天賦頁（舊配點都還在存檔裡）。 */
  skillTree: true,
};
/** 不測試時，二轉、覺醒與進階二轉需要的職業等級。 */
export const CHANGE_JOB_LEVEL = 50;
export const canChangeJob = character => progress.openAll || (character.jobLevel ?? 1) >= CHANGE_JOB_LEVEL;
/**
 * 過關紀錄（擊敗的關卡頭目）由全部角色共用：把各角色的紀錄合併後寫回每一個角色，刪掉其中一個也不會遺失。
 * 劇情獎勵看的是 stagesCleared，仍然每個角色各算各的。有角色因此改變時回傳 true。
 */
export function shareClears(characters) {
  const heroes = characters.filter(c => c.id !== "dev" && !c.dev);
  const all = [...new Set(heroes.flatMap(c => c.mvpsDefeated ?? []))];
  let changed = false;
  for (const hero of heroes) if ((hero.mvpsDefeated?.length ?? 0) < all.length) { hero.mvpsDefeated = [...all]; changed = true; }
  return changed;
}
