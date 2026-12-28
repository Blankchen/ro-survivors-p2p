// 星星：強化等級的其中一半（另一半是 refine.js 的精煉），兩項合成一個等級的規則在 upgrade.js。
// 打洞功能已移除；以前打好的孔（item.holes）與鑲著的卡片照舊有效。
// 舊存檔沒有這些欄位就當 0。

export const STAR_POWER = 1.05; // 每星 ×1.05，逐星相乘，再和精煉倍率相乘
/** 第 1～10 星每試一次的勳章數；成功率在 refine.js。 */
export const STARS = Object.freeze([5, 5, 5, 5, 10, 10, 10, 20, 20, 20].map(medals => ({ medals })));
export const MAX_HOLES = 6;

const whole = (value, max) => Number.isInteger(value) ? Math.min(max, Math.max(0, value)) : 0;
export const stars = item => whole(item?.star, STARS.length);
export const holes = item => whole(item?.holes, MAX_HOLES);
export const starPower = item => STAR_POWER ** stars(item);
