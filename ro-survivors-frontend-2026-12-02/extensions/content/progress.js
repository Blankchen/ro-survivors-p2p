// 關卡與轉職的進度規則，主程式與三轉共用。
export const progress = {
  /** 劇情一律不用打：關卡直接進一般遠征，二轉、覺醒、進階二轉在角色的天賦頁籤直接轉。 */
  skipStory: true,
  /** 測試期間：全部關卡開放，轉職不看等級。正式玩時改成 false，就恢復「打完前一關」與職業等級條件。 */
  openAll: true,
};
/** 不測試時，二轉、覺醒與進階二轉需要的職業等級。 */
export const CHANGE_JOB_LEVEL = 50;
export const canChangeJob = character => progress.openAll || (character.jobLevel ?? 1) >= CHANGE_JOB_LEVEL;
