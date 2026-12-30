// 星盤的星一進場就全亮。第三章起，場內升級換來的成長也看點了多少星：點滿的照原本的，一顆都沒點的升級加的最大 HP 剩一小部分，
// 而且場內越後面輸出打折越多（戰場卡與招式升級的成長也算在內），到 FULL 級剩 FLOOR。
// 每週挑戰、深淵、無限塔、對戰與舊的未完成對局不打折。純計算，不碰畫面。
import { pressureAt } from "../fairness.js";
import { hasWaves } from "../stages/waves.js";

export const FULL = 50, FLOOR = .15;
const gradual = game => hasWaves(game) && pressureAt(game.stageId) !== null;
/** 折扣走到幾成，隨場內等級 0～1。 */
const lightOf = game => gradual(game) ? Math.min(1, Math.max(0, game.level - 1) / (FULL - 1)) : 1;
/** 升級成長打幾折：stars 是 { spent, points }，沒有星盤的職業照原本的。 */
export const growthOf = (game, stars) => !gradual(game) || !stars?.points ? 1 : FLOOR + (1 - FLOOR) * Math.min(1, stars.spent / stars.points);
/** 輸出打幾折：進場時不打折，隨場內等級降到 growthOf 那個比例。 */
export const powerOf = (game, stars) => 1 - (1 - growthOf(game, stars)) * lightOf(game);
