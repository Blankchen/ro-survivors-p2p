// 天賦樹的進入點：主程式的每個掛勾都只呼叫 starChart 的一個方法。
import * as chart from "./chart.js";
import { applyStar, installStar, starCards, hasEffect, cooldownFactor, buffSeconds, healAmount, noCrit } from "./effects.js";
import { allowed, configureSky, freePower, starSkills } from "./sky.js";
import { createPanel, STAR_TAB, ASCEND_TAB } from "./panel.js";

let panel, text = (en, zh) => zh;
export const starChart = Object.freeze({
  /** native 與三轉用同一份，另外多 { rules, skyRules, sources, pool, plan, talent, … }。 */
  load(native) {
    text = native.text;
    configureSky(native.skyRules);
    chart.configure({ ...native.rules, allowed });
    installStar(native.listeners, native);
    panel = createPanel(native);
  },
  loadout: (character, parts) => applyStar(character, { ...parts, text }),
  cards: starCards,
  skills: starSkills,
  /** 天賦樹換算出的 { talents, third }；沒開天賦樹時是 null，照舊制的配點。 */
  talents: chart.talentsOf,
  rank: (character, id) => (chart.talentsOf(character)?.talents ?? character.talents ?? {})[id] ?? 0,
  /** 戰鬥中查「這招是不是樹上點亮的」，連同傷害算法一起交給武器。 */
  free: (ids, jobs) => Object.assign(new Set(ids), { power: freePower, jobs: new Set(jobs) }),
  /** 神兵讓飾品失效。 */
  skips: (character, slot) => (slot === "acc1" || slot === "acc2") && hasEffect(character, "masterpiece"),
  points: character => (chart.starState(character)?.left ?? 0) + (chart.ascendancy(character)?.left ?? 0),
  hasTab: tab => tab === STAR_TAB,
  home: character => chart.starState(character) ? STAR_TAB : character.job,
  /** 昇華用三轉的分頁位置；還沒三轉時仍由三轉的轉職畫面處理。 */
  owns: (character, tab) => tab === ASCEND_TAB && !!chart.starState(character) && !!chart.ascendancy(character),
  tabs: (character, active, html) => panel ? panel.tabs(character, active, html) : html,
  render: options => !!panel && panel.render(options),
  cooldownFactor, buffSeconds, healAmount, noCrit,
});
