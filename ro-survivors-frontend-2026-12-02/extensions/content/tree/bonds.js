// 聖物與職業星盤的搭配：點亮指定的招式並穿上這件聖物，那一招就多一種打法。聖物原本的特效照舊。
// 每條推薦路線一件核心聖物；want 是這條路線該找的詞條與卡片。規則寫法見 ../jobs/rules.js。純資料，不匯入主程式。
import { litSkills } from "./chart.js";

const T = "third_";
const row = (item, skill, zh, en, want, ...rules) => Object.freeze({ item, skill, zh, en, want, rules });
export const BONDS = Object.freeze({
  guillotine_cross: {
    blade: row(2475, T + "rolling_cutter", "風刃步", "Gale Blades", ["範圍、冷卻、最大 HP", "area, cooldown, max HP"], ["walk", 130, T + "cross_ripper_slasher", .5]),
    execute: row(1291, T + "cross_impact", "分身斬", "Shadow Clone", ["暴擊、穿透、冷卻", "critical, pierce, cooldown"], ["echo", T + "cross_impact", .6, .4]),
    venom: row(1237, T + "poison_smoke", "毒屍爆", "Toxic Remains", ["範圍、冷卻、移動速度", "area, cooldown, movement speed"], ["burst", T + "poison_smoke", .15], ["kill", 1, T + "poison_smoke", "venom_dust", .6]),
  },
  warlock: {
    comet: row(1614, T + "comet", "碎星", "Shattered Star", ["範圍、詠唱、智力", "area, casting, INT"], ["multi", T + "comet", 3, .15]),
    sphere: row(2648, T + "summon_spheres", "元素共鳴", "Elemental Resonance", ["暴擊、冷卻、智力", "critical, cooldown, INT"], ["spread", T + "summon_spheres", 2, .5]),
    frost: row(5548, T + "jack_frost", "血霜", "Bloodfrost", ["範圍、最大 HP、減傷", "area, max HP, damage reduction"], ["hurt", 2, T + "jack_frost", .6]),
  },
});
/** 一條路線的核心聖物，還沒設計的路線是 undefined。 */
export const bondOf = (job, route) => BONDS[job]?.[route];
/** 這件聖物的所有搭配：[職業, 路線, 內容]。 */
export const bondsOf = item => Object.entries(BONDS).flatMap(([job, routes]) => Object.entries(routes).filter(([, b]) => b.item === item).map(([route, b]) => [job, route, b]));
/** 身上的聖物與點亮的招式湊成的規則。 */
export function activeBonds(state, items) {
  if (!state) return [];
  const lit = new Set(litSkills(state)), worn = new Set(items);
  return Object.values(BONDS[state.graph.id] ?? {}).filter(b => worn.has(b.item) && lit.has(b.skill));
}
