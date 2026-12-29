// 招式是幾轉的，以及各轉招式的底子。同一轉的招式跨職業一樣強，三轉 ＞ 二轉 ＞ 一轉。純資料，不匯入主程式。
import { TREES } from "../../ro-survivors-frontend-2026-12-02/extensions/content/tree/data.js";

/** 各轉招式該有的底子，以一轉為 1。wheel-power.js 的倍率照這個比例量出來（tests/tier-tune.mjs）。 */
export const TIER_BASE = Object.freeze({ 1: 1, 2: 1.4, 3: 1.9 });
/** 1 一轉、2 二轉（含進階職業）、3 三轉。擴充職業的 third_ 招式都算三轉；超級初心者沒有二轉，一般招式照二轉算。 */
export const tierOf = (job, skill) => skill.startsWith("third_") ? 3 : job === "super_novice" ? 2 : TREES[job]?.skills.find(row => row[2] === skill)?.[1] ?? 1;
