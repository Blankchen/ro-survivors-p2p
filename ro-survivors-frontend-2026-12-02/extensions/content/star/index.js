// 星盤的進入點：主程式的每個掛勾都只呼叫 starChart 的一個方法。
import * as chart from "./chart.js";
import { applyStar, installStar, starCards, hasEffect, cooldownFactor, buffSeconds, healAmount, mainSkill, noCrit } from "./effects.js";
import { configureSky, freePower, starSkills } from "./sky.js";
import { applySupports, configureSupports, installSupports, supportCooldown } from "./supports.js";
import { createPanel, STAR_TAB } from "./panel.js";

let panel, text = (en, zh) => zh;
export const starChart = Object.freeze({
  /** native 與三轉用同一份，另外多 { rules, sources, pool, cardName, cardInfo, wornCards }。 */
  load(native) {
    text = native.text;
    chart.configure(native.rules);
    configureSky(native.skyRules);
    const known = new Map();
    configureSupports({ main: mainSkill, third: native.hasThird, traits: id => {
      if (!known.has(id)) {
        const weapon = native.skills[id]?.create?.(), parts = weapon ? weapon.aspects() : [], set = new Set(parts);
        if (weapon && parts.includes("dmg") && weapon.type !== "buff" && weapon.type !== "orbit") { set.add("attack"); if (!weapon.noRepeat) set.add("repeat"); }
        known.set(id, set);
      }
      return known.get(id);
    } });
    installSupports(native.listeners);
    installStar(native.listeners, native);
    panel = createPanel(native);
  },
  loadout: (character, parts) => { applyStar(character, { ...parts, text }); applySupports(character, { ...parts, text }); },
  cards: starCards,
  skills: starSkills,
  /** 戰鬥中查「這招是不是外職技能」，連同傷害算法一起交給武器。 */
  free: (ids, jobs) => Object.assign(new Set(ids), { power: freePower, jobs: new Set(jobs) }),
  /** 神兵讓飾品失效。 */
  skips: (character, slot) => (slot === "acc1" || slot === "acc2") && hasEffect(character, "masterpiece"),
  points: character => chart.starState(character)?.left ?? 0,
  hasTab: tab => tab === STAR_TAB,
  tabs: (character, active, html) => panel ? panel.tabs(character, active, html) : html,
  render: options => !!panel && options.job === STAR_TAB && panel.render(options),
  cooldownFactor: (game, weapon) => cooldownFactor(game, weapon) * supportCooldown(game, weapon),
  buffSeconds, healAmount, noCrit,
});
