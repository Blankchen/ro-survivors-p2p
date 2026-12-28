// 強化的成功率：失敗不會爆，但 +10 之後會掉 1 級；沒有保底，也不累積成功率。
// 到了 +10、+15、+18 就站穩了，之後再失敗也不會掉到它們以下。
export const RATES = Object.freeze([100, 100, 100, 100, 100, 100, 100, 100, 80, 70, 60, 55, 50, 45, 40, 40, 35, 30, 25, 20]); // +1～+20（%）
export const HOLDS = Object.freeze([10, 15, 18]);
/** 飾品與頭飾中下段最高 +10，一級抵一般裝備兩級。 */
const HALF_HOLDS = Object.freeze([5, 8, 9]);

/** 強化到 level 的成功率（%）。 */
export const chance = (level, full = true) => RATES[(full ? level : level * 2) - 1] ?? 0;
/** 現在是 level，這次失敗後剩幾級。 */
export const afterFail = (level, full = true) => {
  const holds = full ? HOLDS : HALF_HOLDS;
  return level <= holds[0] || holds.includes(level) ? level : level - 1;
};
