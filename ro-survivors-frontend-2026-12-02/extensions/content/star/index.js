// 星盤的進入點：主程式的每個掛勾都只呼叫 starChart 的一個方法。
import * as chart from "./chart.js";
import { treeOn, treeState } from "../jobs/state.js";
import { applyStar, installStar, starCards, hasEffect, cooldownFactor, buffSeconds, healAmount, mainSkill, noCrit } from "./effects.js";
import { configureSky, freePower, starSkills } from "./sky.js";
import { activeSupports, applySupports, configureSupports, installSupports, slotsOf, supportCooldown } from "./supports.js";
import { litSkills } from "../tree/chart.js";
import { jewelLine, jewelSpare } from "../tree/wheel-jewels.js";
import { createPanel, STAR_TAB } from "./panel.js";
import { addJewel, describeJewel, jewelCount, jewelIcon, jewelOf, jewelRank, rollJewel } from "./jewels.js";

let panel, text = (en, zh) => zh, stage = () => 3;
export const starChart = Object.freeze({
  /** native 與三轉用同一份，另外多 { rules, sources, pool, cardName, cardInfo, wornCards }。 */
  load(native) {
    text = native.text;
    stage = native.stage;
    chart.configure({ ...native.rules, styled: treeOn });
    configureSky(native.skyRules);
    const known = new Map();
    configureSupports({ main: hero => treeOn(hero) ? null : mainSkill(hero), third: native.hasThird, traits: id => {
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
  /** 結算：打贏關卡可能掉一顆珠寶，直接放進 stash；回傳結算畫面要的資料，沒掉是 null。 */
  dropJewel(stash, run, character) {
    const id = rollJewel(stash.materials, run);
    if (!id) return null;
    addJewel(stash, id);
    const jewel = jewelOf(id), count = jewelCount(stash.materials, id), rank = jewelRank(count);
    return { icon: jewelIcon(jewel), name: text(jewel.en, jewel.zh), count, rank, up: rank > jewelRank(count - 1), line: treeOn(character) ? jewelLine(id, rank, text).replace(/[。.]$/, "") : describeJewel(jewel, rank, text).line };
  },
  cards: starCards,
  skills: character => { const tree = treeState(character); return tree ? litSkills(tree) : starSkills(character); },
  /** 戰鬥中查「這招是不是外職技能」，連同傷害算法一起交給武器。 */
  free: (ids, jobs) => Object.assign(new Set(ids), { power: freePower, jobs: new Set(jobs) }),
  /** 神兵讓飾品失效。 */
  skips: (character, slot) => (slot === "acc1" || slot === "acc2") && hasEffect(character, "masterpiece"),
  points: character => chart.starState(character)?.left ?? 0,
  /** 出發前還缺什麼：沒點完的星盤、沒選主修、空的輔助寶石格。都配好就是空陣列。 */
  missing(character) {
    const state = chart.starState(character), tree = treeState(character);
    if (tree) return [!litSkills(tree).length ? text("no skill is lit on the star chart", "星盤還沒點亮任何技能") : tree.left > 0 && text(`${tree.left} star points unspent`, `星盤還有 ${tree.left} 點沒點`), jewelSpare(character) && text("a star jewel is not set", "有珠寶還沒嵌")].filter(Boolean);
    if (!state || stage(character) < 2) return [];
    const jewels = Object.keys(state.jewels), bare = [...state.owned].filter(id => chart.NODES.get(id).type === "socket").length - jewels.length;
    const spare = bare > 0 && chart.ownedJewels().filter(row => row.count).length > jewels.length;
    const main = mainSkill(character), free = main ? slotsOf(character) - activeSupports(character).length : 0;
    return [state.left > 0 && text(`${state.left} star points unspent`, `星盤還有 ${state.left} 點沒點`), !main && text("no main skill chosen (Star chart has one-tap builds)", "還沒選主修技能（星盤的「推薦流派」可以一鍵配好）"),
      spare && text("a star socket has no jewel", "星位還沒嵌珠寶"),
      free > 0 && stage(character) > 2 && text(`${free} empty support gem slots`, `輔助寶石還有 ${free} 格空著`)].filter(Boolean);
  },
  /** 最上面那一列的「更換技能」按鈕；這個角色不能挑時是 null。用三轉星盤的角色由 thirdJobs 處理。 */
  picker: (character, active) => panel && !treeOn(character) ? panel.picker(character, active) : null,
  hasTab: tab => tab === STAR_TAB,
  tabs: (character, active, html) => panel ? panel.tabs(character, active, html) : html,
  render: options => !!panel && options.job === STAR_TAB && panel.render(options),
  cooldownFactor: (game, weapon) => cooldownFactor(game, weapon) * supportCooldown(game, weapon),
  buffSeconds, healAmount, noCrit,
});
