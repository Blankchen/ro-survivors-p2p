// 星星：強化等級的其中一半（另一半是 refine.js 的精煉），兩項合成一個等級的規則在 upgrade.js。
// 打洞功能已移除；以前打好的孔（item.holes）與鑲著的卡片照舊有效。
// 舊存檔沒有這些欄位就當 0。

export const STAR_POWER = 1.05; // 每星 ×1.05，逐星相乘，再和精煉倍率相乘
/** 第 1～10 星：基本成功率（%）與每試一次的勳章數。 */
export const STARS = Object.freeze([
  ...[100, 100, 100, 100].map(rate => ({ rate, medals: 5 })),
  ...[90, 80, 60].map(rate => ({ rate, medals: 10 })),
  ...[40, 30, 20].map(rate => ({ rate, medals: 20 })),
]);
export const MAX_HOLES = 6;

const whole = (value, max) => Number.isInteger(value) ? Math.min(max, Math.max(0, value)) : 0;
export const stars = item => whole(item?.star, STARS.length);
export const holes = item => whole(item?.holes, MAX_HOLES);
export const starFails = item => whole(item?.starFails, 9);
export const starPower = item => STAR_POWER ** stars(item);
