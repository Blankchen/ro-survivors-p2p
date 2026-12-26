// 章節：關卡的順序、解鎖與難度曲線。前三章好上手；第四章起要靠裝備、星盤、輔助寶石與昇華配起來才打得過。
// 難度用 tests/content-balance.mjs 量：「配好」是同階裝備 +7、升星 5、星盤與輔助都有選；「沒配」是低一階 +4、什麼都沒選。
//
// power：頭目血量、小頭目血量、怪物與頭目傷害、小怪血量的倍率（相對關卡原本的設定）。前三章沿用 fairness.js 的舊規則。
// score：[這一章開頭, 結尾] 的建議裝備分數，中間按順序推算，只提醒不擋人。
export const CHAPTERS = Object.freeze([
  { zh: "南門冒險", en: "South Gate", score: [0, 165], stages: ["prontera", "sewer", "sunken", "byalan", "payon", "payon_cave", "prt_castle"] },
  { zh: "魔物王國", en: "Monster Kingdoms", score: [280, 460], stages: ["geffen", "goblin_camp", "goblin_throne", "pyramid", "orc_village", "labyrinth", "glast_heim"] },
  { zh: "古城暗影", en: "Shadows of Glast Heim", score: [490, 850], stages: ["geffen_dungeon", "clock_tower", "biolab_b1", "gl_knt01", "gl_prison1", "c2_glast", "c2_nif"] },
  { zh: "神魔祭典", en: "Festival of Gods", score: [1000, 1400], power: { mvp: 2.2, mini: 1.2, dmg: .8, mob: 1.2 }, stages: ["c3_amatsu", "c3_gefenia", "c3_thor", "c3_thanatos"] },
  { zh: "失落科技", en: "Lost Machines", score: [1500, 1750], power: { mvp: 3.2, mini: 1.5, dmg: .9, mob: 1.3 }, stages: ["c4_juperos", "c4_kiel", "c4_biolab", "c4_biolab3"], side: ["c4f_dongzhi", "c4f_newyear"] },
  { zh: "魔王甦醒", en: "The Demon Wakes", score: [1800, 2000], power: { mvp: 3.6, mini: 1.7, dmg: 1, mob: 1.4 }, stages: ["c5_sograt", "c5_anthell", "c5_sphinx", "c5_rift"], side: ["c5f_frost", "c5f_lunar"] },
  { zh: "迷途之海", en: "Lost Seas", score: [2050, 2200], power: { mvp: 4.2, mini: 1.8, dmg: 1.1, mob: 1.4 }, stages: ["bd1_ma_fild", "bd1_ma_buwaya", "bd1_ma_turtle", "bd1_ma_hosp", "bd1_ma_lake"] },
  { zh: "幽冥盡頭", en: "The Last Realm", score: [2220, 2400], power: { mvp: 3.2, mini: 1, dmg: 1.2, mob: 1.3 }, stages: ["bd1_lava_f1", "bd1_lava_b", "bd1_marsh_f1", "bd1_marsh_b", "bd1_relic_f1", "bd1_relic_b", "bd1_phant_f1", "bd1_phant_b"] },
]);
/** 主線順序；支線（side）不擋後面的路。 */
export const ORDER = Object.freeze(CHAPTERS.flatMap(chapter => chapter.stages));
const at = new Map(CHAPTERS.flatMap((chapter, index) => [...chapter.stages, ...chapter.side ?? []].map(id => [id, index])));

/** 第幾章，從 0 開始；祭典、討伐與無限塔沒有章節，回傳 -1。 */
export const chapterIndex = id => at.get(id) ?? -1;
export const chapterOf = id => CHAPTERS[at.get(id)] ?? null;
export const powerOf = id => chapterOf(id)?.power ?? null;

/** 走到主線第幾關：打過的最遠那一關。cleared(id) 回傳那一關打過沒有。 */
export const progressAt = cleared => ORDER.findLastIndex(cleared);
/** 能不能進：打過的最遠那關以前都開著，再加下一關。支線要先打完那一章的最後一關。 */
export function stageOpen(id, cleared, skipped = () => false) {
  const index = chapterIndex(id);
  if (index < 0) return true;
  const reached = progressAt(cleared);
  if (!ORDER.includes(id)) return cleared(id) || reached >= ORDER.indexOf(CHAPTERS[index].stages.at(-1));
  let next = reached + 1;
  while (skipped(ORDER[next])) next++;
  return ORDER.indexOf(id) <= next;
}
/** 要先打贏哪一關；已經能進就是 null。 */
export function lockedBy(id, cleared, skipped = () => false) {
  if (stageOpen(id, cleared, skipped)) return null;
  const chapter = chapterOf(id);
  if (!ORDER.includes(id)) return chapter.stages.at(-1);
  let before = ORDER.indexOf(id) - 1;
  while (skipped(ORDER[before])) before--;
  return ORDER[before];
}
/** 這一章打過幾關、共幾關（不含支線）。 */
export function chapterProgress(index, cleared, skipped = () => false) {
  const stages = CHAPTERS[index].stages.filter(id => !skipped(id));
  return { done: stages.filter(cleared).length, total: stages.length };
}
/** 建議裝備分數；沒有章節回傳 0。 */
export function recommendedScore(id) {
  const chapter = chapterOf(id);
  if (!chapter) return 0;
  const [from, to] = chapter.score, index = chapter.stages.indexOf(id), step = index < 0 ? 1 : index / Math.max(1, chapter.stages.length - 1);
  return Math.round((from + (to - from) * step) / 10) * 10;
}
