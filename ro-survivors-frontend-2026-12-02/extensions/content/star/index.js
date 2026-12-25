// 星盤的進入點：主程式的每個掛勾都只呼叫 starChart 的一個方法。
import * as chart from "./chart.js";
import { applyStar, installStar, starCards, hasEffect, cooldownFactor, buffSeconds, healAmount, noCrit } from "./effects.js";
import { createPanel, STAR_TAB } from "./panel.js";

let panel, text = (en, zh) => zh;
export const starChart = Object.freeze({
  /** native 與三轉用同一份，另外多 { rules, sources, pool, cardName, cardInfo, wornCards }。 */
  load(native) {
    text = native.text;
    chart.configure(native.rules);
    installStar(native.listeners, native);
    panel = createPanel(native);
  },
  loadout: (character, parts) => applyStar(character, { ...parts, text }),
  cards: starCards,
  /** 神兵讓飾品失效。 */
  skips: (character, slot) => (slot === "acc1" || slot === "acc2") && hasEffect(character, "masterpiece"),
  points: character => chart.starState(character)?.left ?? 0,
  hasTab: tab => tab === STAR_TAB,
  tabs: (character, active, html) => panel ? panel.tabs(character, active, html) : html,
  render: options => !!panel && options.job === STAR_TAB && panel.render(options),
  cooldownFactor, buffSeconds, healAmount, noCrit,
});
