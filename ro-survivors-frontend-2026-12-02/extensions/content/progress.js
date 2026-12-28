// 關卡與轉職的進度規則，主程式與三轉共用。
export const progress = {
  /** 劇情一律不用打：關卡直接進一般遠征，二轉、覺醒、進階二轉在角色的天賦頁籤直接轉。 */
  skipStory: true,
  /** 改成 true 就全部不看等級：轉職、星盤、技能星圖與昇華。平常是 false：第一章一轉、第二三章二轉、第四章起三轉。 */
  openAll: false,
  /** 關卡擋不擋裝備分數與職業等級；false 只當建議，照章節順序就能進。 */
  gates: false,
  /** 關卡照章節解鎖（stages/chapters.js）；改成 true 就全部開放。 */
  openStages: false,
};
/**
 * 分段以前就建立的角色，星盤、技能星圖與昇華照舊全開，已經點好的不會被收回；轉過的職業也都留著。
 * 之後的新角色照等級拿點數。沒有建立時間的是查看別人資料用的副本，一樣不擋。
 */
export const STAGED_SINCE = Date.UTC(2026, 11, 28, 4);
export const fullyOpen = character => progress.openAll || !(character?.createdAt >= STAGED_SINCE);
/** 二轉、覺醒與進階二轉需要的職業等級；三轉要把原職業練滿。 */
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
