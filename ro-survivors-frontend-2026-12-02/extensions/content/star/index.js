// 星盤在主程式裡的掛勾：結算掉珠寶、出發前的提醒、跨職業招式的傷害算法，以及大星給的增益與治療倍率。
import { treeState } from "../jobs/state.js";
import { litSkills } from "../tree/chart.js";
import { styleBuffTime, styleHeal } from "../tree/styles.js";
import { jewelLine, jewelSpare } from "../board/jewels.js";
import { addJewel, configureJewels, jewelCount, jewelIcon, jewelOf, jewelRank, rollJewel } from "./jewels.js";

let text = (en, zh) => zh;
/** 不是自己職業本來就會的招式，用自己最高的一種攻擊力計算。 */
export function freePower(weapon, stats, scaled) {
  if (!["physical", "magic", "hybrid"].some(tag => weapon.has(tag))) return 1;
  const best = scaled ? Math.max(stats.powerMelee * stats.skillMelee, stats.powerRanged * stats.skillRanged, stats.powerMagic * stats.skillMagic)
    : Math.max(stats.powerMelee, stats.powerRanged, stats.powerMagic);
  return weapon.has("area") ? best * (1 + stats.areaSkillDmg) : best;
}
export const starChart = Object.freeze({
  /** materials() 是共用倉庫的材料，珠寶數量記在裡面。 */
  load(native) { text = native.text; configureJewels(native.materials); },
  /** 結算：打贏關卡可能掉一顆珠寶，直接放進 stash；回傳結算畫面要的資料，沒掉是 null。 */
  dropJewel(stash, run) {
    const id = rollJewel(stash.materials, run);
    if (!id) return null;
    addJewel(stash, id);
    const jewel = jewelOf(id), count = jewelCount(stash.materials, id), rank = jewelRank(count);
    return { icon: jewelIcon(jewel), name: text(jewel.en, jewel.zh), count, rank, up: rank > jewelRank(count - 1), line: jewelLine(id, rank, text).replace(/[。.]$/, "") };
  },
  /** 戰鬥中查「這招是不是跨職業的」，連同傷害算法一起交給武器。 */
  free: (ids, jobs) => Object.assign(new Set(ids), { power: freePower, jobs: new Set(jobs) }),
  /** 出發前還缺什麼；都配好就是空陣列。 */
  missing(character) {
    const tree = treeState(character);
    return !tree ? [] : [!litSkills(tree).length ? text("no skill is lit on the star chart", "星盤還沒點亮任何技能") : tree.left > 0 && text(`${tree.left} star points unspent`, `星盤還有 ${tree.left} 點沒點`), jewelSpare(character) && text("a star jewel is not set", "有珠寶還沒嵌")].filter(Boolean);
  },
  buffSeconds: styleBuffTime, healAmount: styleHeal,
});
