// 三轉的進入點：主程式的每個掛勾都只呼叫 thirdJobs 的一個方法。
import * as state from "./state.js";
import { applyThird, installEffects, describeNode } from "./effects.js";
import { applyAscend, applyStyle, ascendRows, ascendState, installAscend, styleRow, toggleAscend } from "./ascend.js";
import { stylesOf } from "./styles.js";
import { applyBalance } from "./balance.js";
import { progress } from "../progress.js";
import { createThirdSkills, cardMultiplier } from "./skills.js";
import { separateBuffs } from "../../../standalone-stealth.js";
import { createFx } from "./fx.js";
import { createPanel, THIRD_TAB } from "./panel.js";

const at = path => new URL(path, import.meta.url).href;
let kit, panel;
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
  installAscend(native.listeners, native);
  native.listeners.damageMult.push((game, enemy, hit) => cardMultiplier(game, hit, state.isThirdSkill));
  panel = createPanel({ ...native, text, ascend: { state: hero => ascendState(hero, progress.openAll), rows: def => ascendRows(def, text), toggle: (hero, key) => toggleAscend(hero, key, progress.openAll) },
    styles: { list: def => stylesOf(def.id), row: (state, style) => styleRow(state.def, style, state.level, progress.openAll, text), set: (hero, key) => state.setStyle(hero, key, native.pool) } });
}

export const thirdJobs = Object.freeze({
  ...state, load, describeNode, TAB: THIRD_TAB,
  /** 職業名稱；沒有三轉時回傳 undefined，讓原本的名稱照舊。 */
  name(character) { return title(state.thirdState(character)?.def, character?.look); },
  lookName(look) { return title(state.thirdOfLook(look), look); },
  loadout(character, parts) { applyThird(character, { ...parts, text }); applyStyle(character, { ...parts, text }, progress.openAll); applyAscend(character, { ...parts, text }, progress.openAll); applyBalance(character, parts); },
  /** 查看隊友資料時帶過去的三轉狀態。 */
  profile(character) { const s = state.thirdState(character); return s ? { thirdJob: character.thirdJob } : {}; },
  hasTab: tab => tab === THIRD_TAB,
  tabs: (character, active, html) => panel ? panel.tabs(character, active, html) : html,
  render: options => !!panel && options.job === THIRD_TAB && panel.render(options),
});
