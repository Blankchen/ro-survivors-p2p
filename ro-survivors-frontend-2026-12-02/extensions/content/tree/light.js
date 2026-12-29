// 第三章起，星盤在場內依序點亮：進場時還沒亮，每升一級照點的順序亮起來，升到 FULL 級全亮。
// 場內升級換來的成長也看點了多少星：點滿的照原本的，一顆都沒點的升級加的最大 HP 剩一小部分，
// 而且場內越後面輸出打折越多（戰場卡與招式升級的成長也算在內），到 FULL 級剩 FLOOR。
// 每週挑戰、深淵、無限塔、對戰與舊的未完成對局一進場就全亮。純計算，不碰畫面。
import { pressureAt } from "../fairness.js";
import { hasWaves } from "../stages/waves.js";

export const FULL = 50, FLOOR = .15;
const gradual = game => hasWaves(game) && pressureAt(game.stageId) !== null;
/** 目前這一場亮了幾成，0～1。 */
export const lightOf = game => gradual(game) ? Math.min(1, Math.max(0, game.level - 1) / (FULL - 1)) : 1;
/** 把有的星按順序留下亮起來的那幾顆。 */
export const litGains = (gains, light = 1) => light >= 1 ? gains : gains.slice(0, Math.floor(gains.length * light + 1e-9));
/** 升級成長打幾折：stars 是 { spent, points }，沒有星盤的職業照原本的。 */
export const growthOf = (game, stars) => !gradual(game) || !stars?.points ? 1 : FLOOR + (1 - FLOOR) * Math.min(1, stars.spent / stars.points);
/** 輸出打幾折：進場時不打折，隨場內等級降到 growthOf 那個比例。 */
export const powerOf = (game, stars) => 1 - (1 - growthOf(game, stars)) * lightOf(game);
/** 場內說明：亮了幾顆、總共幾顆；不適用就是 null。 */
export const lightView = (game, stars) => gradual(game) && stars?.spent ? { lit: Math.floor(stars.spent * lightOf(game) + 1e-9), all: stars.spent } : null;
