// 遠征勳章：每場遠征結算都會拿到，用來衝裝、升星與打洞。概念參考漢斯版（一般關卡掉勳章、打孔要存勳章），數量是自己定的。
// 記在共用倉庫的 materials 裡，所以存檔、匯出與雲端備份不用另外處理。
export const MEDAL = "medal";
export const REFINE_COST = Object.freeze([2, 2, 2, 2, 5, 5, 5, 10, 10, 10]); // 衝到 +1～+10，每試一次的枚數
export const SOCKET_COST = 100;
export const FULL_RUN = 600; // 打滿幾秒才拿全額，免得一直開短場

export const held = stash => Math.max(0, Math.floor(stash?.materials?.[MEDAL] ?? 0));

/** 一場遠征的勳章數。tier 是關卡階級，loot 是難度的戰利品倍率。 */
export function runMedals({ win, time, tier = 1, loot = 1 }) {
  const full = (10 + tier) * loot * Math.min(1, Math.max(0, time) / FULL_RUN);
  if (win) return Math.max(5, Math.round(full));
  return time < 60 ? 0 : Math.max(1, Math.floor(full / 2));
}
export const floorMedals = cleared => 3 * Math.max(0, Math.floor(cleared) || 0);

export function add(stash, count) {
  if (count > 0) stash.materials = { ...stash.materials, [MEDAL]: held(stash) + count };
}
/** 扣勳章；不夠就回傳 false，不改倉庫。 */
export function spend(stash, count) {
  const left = held(stash) - count;
  if (left < 0) return false;
  stash.materials = { ...stash.materials, [MEDAL]: left };
  if (!left) delete stash.materials[MEDAL];
  return true;
}
