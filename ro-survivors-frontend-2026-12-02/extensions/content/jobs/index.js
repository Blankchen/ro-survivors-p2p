// 三轉的進入點：主程式的每個掛勾都只呼叫 thirdJobs 的一個方法。
import * as state from "./state.js";
import { applyThird, installEffects, describeNode } from "./effects.js";
import { applyAscend, ascendRows, ascendState, toggleAscend } from "./ascend.js";
import { installRules } from "./rules.js";
import { TREES } from "../tree/data.js";
import { battleSkills, routeNodes, routeOf } from "../tree/chart.js";
import { pathKit } from "../tree/wheel.js";
import { installStyles } from "../tree/styles.js";
import { installCores } from "../tree/cores.js";
import { applyTree } from "../tree/effects.js";
import { wornJewels } from "../tree/wheel-jewels.js";
import { createTreePanel } from "../tree/panel.js";
import { activeBonds, bondsOf } from "../tree/bonds.js";
import { describeRule } from "./rules.js";
import { applyBalance } from "./balance.js";
import { fullyOpen } from "../progress.js";
import { createThirdSkills, cardMultiplier } from "./skills.js";
import { separateBuffs } from "../../../standalone-stealth.js";
import { createFx } from "./fx.js";
import { createPanel, THIRD_TAB } from "./panel.js";

const at = path => new URL(path, import.meta.url).href;
let kit, panel, tree;
const text = (en, zh) => kit ? kit.text(en, zh) : zh;
const title = (def, look) => { const t = def && state.jobTitle(def, look?.gender); return t && text(t.en, t.zh); };

async function load(native) {
  const data = await (await fetch(at("../data/jobs.json"))).json();
  const register = createThirdSkills({ ...native, fx: createFx(native.fx) });
  kit = native;
  // 一個職業檔壞掉只會少那個職業，不影響其他職業與開場。
  await Promise.all(Object.entries(data.jobs).map(async ([id, job]) => {
    try {
      const module = (await import(at(`./${id}.js`))).default;
      if (!module.skills) return;
      const def = state.defineJob(id, job, data.layout, module);
      const staged = {};
      for (const skill of def.skills.values()) register(staged, skill);
      Object.assign(native.skills, staged);
      for (const id of Object.keys(staged)) separateBuffs(id, ["damage", "speed", "crit", "reduction"]);
      state.registerJob(def);
      for (const [event, run] of Object.entries(def.hooks)) native.listeners[event].push(run);
    } catch (error) { console.error(`[jobs] ${id} disabled`, error); }
  }));
  installEffects(native.listeners, state.isThirdSkill, { decal: native.decal, basic: native.basic });
  const used = [...new Set(Object.keys(TREES).filter(id => state.thirdDefs.has(id)).flatMap(id => TREES[id].skills.map(row => row[2])))];
  installRules(native.listeners, native, used);
  installCores(native.listeners, native, used);
  installStyles(native.listeners, native);
  native.listeners.damageMult.push((game, enemy, hit) => cardMultiplier(game, hit, state.isThirdSkill));
  tree = createTreePanel({ ...native, text });
  panel = createPanel({ ...native, text, ascend: { state: hero => ascendState(hero, fullyOpen(hero)), rows: def => ascendRows(def, text), toggle: (hero, key) => toggleAscend(hero, key, fullyOpen(hero)) },
    offer: tree.offer });
}

export const thirdJobs = Object.freeze({
  ...state, load, describeNode, TAB: THIRD_TAB,
  /** 職業名稱；沒有三轉時回傳 undefined，讓原本的名稱照舊。 */
  name(character) { return title(state.thirdState(character)?.def, character?.look); },
  lookName(look) { return title(state.thirdOfLook(look), look); },
  loadout(character, parts) { applyThird(character, { ...parts, text }); applyTree(state.treeState(character), { ...parts, text }, id => kit?.skills[id]?.name ?? id, wornJewels(character)); applyAscend(character, { ...parts, text }, fullyOpen(character)); applyBalance(character, parts); },
  /** 身上的聖物和點亮的招式搭配時多出來的打法；items 是聖物的底材代號。 */
  bond(character, items, stats) { const rules = activeBonds(state.treeState(character), items).flatMap(b => b.rules); if (rules.length) stats.push(s => { s.ext.rules = [...s.ext.rules ?? [], ...rules]; }); },
  /** 聖物說明用：每個搭配一句。 */
  bondLines: item => kit ? bondsOf(item).filter(([job]) => state.thirdDefs.has(job)).map(([job, , b]) => { const def = state.thirdDefs.get(job), name = id => kit.skills[id]?.name ?? id; return `${title(def)} · ${text(b.en, b.zh)}${text(": ", "：")}${b.rules.map(r => describeRule(r, text, name)).join(" ")}`; }) : [],
  /** 查看隊友資料時帶過去的三轉狀態。 */
  profile(character) { const s = state.thirdState(character); return s ? { thirdJob: character.thirdJob } : {}; },
  /** 職業星盤點亮的技能，沒用星盤是 null。這時只有點亮的技能能帶、也只會出現它們的升級卡。 */
  lit(character) { const s = state.treeState(character); return s && battleSkills(s); },
  /** 自由練習：自己走哪條流派、能試哪幾條；tryPath 傳回只換掉星盤的角色副本，不動存檔。 */
  paths(character) { const s = state.treeState(character); if (s?.wheel) { const { routes } = s.graph.data; return { own: routes.find(r => r.key === s.wheel.path), list: routes, free: true }; } return s && { own: routeOf(s), list: s.graph.data.routes.filter(r => r !== routeOf(s)) }; },
  tryPath(character, key) {
    const s = state.treeState(character), nodes = s && routeNodes(s.graph.id, key, state.thirdState(character).level);
    return nodes && { ...character, thirdJob: { ...character.thirdJob, tree: { v: 1, on: true, nodes: [...[...s.owned].filter(id => id.startsWith("core.")), ...nodes] } } };
  },
  /** 自由練習：把整條流派帶齊的角色副本；沒有這條流派就照原樣。 */
  onPath(character, key) {
    const paths = key ? this.paths(character) : null;
    // 自己那條流派照自己選的招。
    if (!paths?.list.some(r => r.key === key) || key === paths.own?.key) return character;
    return paths.free ? this.tryRun(character, pathKit(state.thirdState(character).def.id, key)) : this.tryPath(character, key) || character;
  },
  /** 天賦星盤的職業臨時換一組招 [[技能, 終點]…]，傳回角色副本。 */
  tryRun: (character, run) => ({ ...character, thirdJob: { ...character.thirdJob, tree: { ...character.thirdJob.tree, v: 1, on: true, run } } }),
  /** 最上面那一列的「更換技能」按鈕與玩家自己換過的招；沒用三轉星盤時是 null／空的。 */
  picker(character) { const own = tree && state.treeOn(character) ? tree.picker(character) : null; return own && { open: own.open, toggle: () => { own.toggle(); return THIRD_TAB; } }; },
  chosen: character => tree && state.treeOn(character) ? tree.chosen(character) : [],
  hasTab: tab => tab === THIRD_TAB,
  tabs: (character, active, html) => state.treeOn(character) ? "" : panel ? panel.tabs(character, active, html) : html,
  /** 用職業星盤時整個天賦頁只有這一張圖。 */
  render: options => !!panel && (state.treeOn(options.hero()) ? tree.render(options) : options.job === THIRD_TAB && panel.render(options)),
});
