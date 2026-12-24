// 精煉規則：失敗只消耗礦石，裝備、卡片、寶石與等級都不變。
// 每失敗一次，這件裝備的下次成功率 +10 個百分點，成功後歸零；次數記在裝備的 refineFails，舊存檔沒有這個欄位就當 0。
export const RATES = Object.freeze([100, 100, 100, 100, 90, 80, 60, 40, 30, 20]); // +1～+10 的基本成功率（%）
export const PITY = 10;
const MAX_FAILS = 9;

export const fails = item => Number.isInteger(item?.refineFails) ? Math.min(MAX_FAILS, Math.max(0, item.refineFails)) : 0;
/** 精煉到 level 的實際成功率；failed 是已經連續失敗的次數。 */
export const chance = (level, failed = 0) => Math.min(100, (RATES[level - 1] ?? 0) + PITY * failed);
/** 最多還要幾次一定成功（含必成的那一次）。 */
export const triesLeft = (level, failed = 0) => 1 + Math.max(0, Math.ceil((100 - chance(level, failed)) / PITY));
/** 平均要幾次。 */
export function averageTries(level, failed = 0) {
  let total = 0, reach = 1;
  for (let k = failed; reach > 1e-9; k++) { total += reach; reach *= 1 - chance(level, k) / 100; }
  return total;
}

/** 精煉一次並直接改 item；回傳是否成功。能不能精煉、扣礦石由呼叫端處理。 */
export function attempt(item, random = Math.random) {
  const level = (item.refine ?? 0) + 1, failed = fails(item), success = random() * 100 < chance(level, failed);
  if (success) { item.refine = level; delete item.refineFails; }
  else item.refineFails = failed + 1;
  return success;
}
