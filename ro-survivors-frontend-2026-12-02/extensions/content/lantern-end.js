// 燈籠節已結束：不能再進場，但沒開的扭蛋、碎片與香都還能用完。主持人只在還有東西可以處理時出現。
// 碎片原本只能做香，香只能在燈籠節裡點；收掉之後改成照原本的價格做回扭蛋。純邏輯，不匯入主程式。
export const LANTERN_STAGE = "louyang";
export const LANTERN_BALLS = Object.freeze([
  Object.freeze({ ball: 25761, fragment: 22682, cost: 20 }), // 節慶扭蛋
  Object.freeze({ ball: 25764, fragment: 6481, cost: 10 }), // 白素貞扭蛋
  Object.freeze({ ball: 25759, fragment: 11723, cost: 5 }), // 蛇王扭蛋
]);
export const INCENSE = 7555;
/** 香原本保證遇到蛇王，所以 1 支換 1 顆蛇王扭蛋。 */
export const INCENSE_ROW = -1;
const have = (materials, id) => Math.max(0, Math.floor(materials?.[id] ?? 0));
/** 這一列最多可以換幾顆。row：0～2 是碎片，INCENSE_ROW 是香。 */
export const canMake = (materials, row) => row === INCENSE_ROW ? have(materials, INCENSE) : LANTERN_BALLS[row] ? Math.floor(have(materials, LANTERN_BALLS[row].fragment) / LANTERN_BALLS[row].cost) : 0;
/** 還有沒有東西可以處理：沒開的扭蛋、香，或湊得滿一顆的碎片。 */
export const lanternLeft = materials => [INCENSE_ROW, 0, 1, 2].some(row => canMake(materials, row) > 0) || LANTERN_BALLS.some(({ ball }) => have(materials, ball) > 0);
/** 換完之後的素材；不夠就回傳 null，原本的不動。 */
export function makeBalls(materials, row, count) {
  if (!Number.isSafeInteger(count) || count < 1 || count > canMake(materials, row)) return null;
  const [from, paid, to] = row === INCENSE_ROW ? [INCENSE, count, LANTERN_BALLS[2].ball] : [LANTERN_BALLS[row].fragment, LANTERN_BALLS[row].cost * count, LANTERN_BALLS[row].ball];
  return { ...materials, [from]: materials[from] - paid, [to]: have(materials, to) + count };
}
