// 關卡與轉職的進度規則，主程式與三轉共用。
export const progress = {
  /** 劇情一律不用打：關卡直接進一般遠征，二轉、覺醒、進階二轉在角色的天賦頁籤直接轉。 */
  skipStory: true,
  /** 測試期間：轉職、星盤與昇華不看等級，關卡不擋裝備分數。正式玩時改成 false。 */
  openAll: true,
  /** 關卡照章節解鎖（stages/chapters.js）；改成 true 就全部開放。 */
  openStages: false,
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
