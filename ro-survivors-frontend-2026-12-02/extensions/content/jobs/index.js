// 三轉的進入點：主程式的每個掛勾都只呼叫 thirdJobs 的一個方法。
import * as state from "./state.js";
import { applyThird, installEffects, describeNode } from "./effects.js";
import { installRules } from "./rules.js";
import { TREES } from "../tree/data.js";
import { battleSkills } from "../tree/chart.js";
import { defaultKit } from "../board/save.js";
import { installStyles } from "../tree/styles.js";
import { installCores } from "../tree/cores.js";
import { applyTree } from "../tree/effects.js";
import { wornJewels } from "../board/jewels.js";
import { activeBonds, bondsOf } from "../tree/bonds.js";
import { describeRule } from "./rules.js";
import { applyBalance } from "./balance.js";
import { fullyOpen } from "../progress.js";
import { createThirdSkills, cardMultiplier } from "./skills.js";
import { separateBuffs } from "../../../standalone-stealth.js";
import { createFx } from "./fx.js";
import { createPanel, THIRD_TAB } from "./panel.js";

const at = path => new URL(path, import.meta.url).href;
let kit, third, board, opening;
/** 星盤頁的狀態：現在是誰的、「更換技能」有沒有打開。畫面本身等打開星盤頁才載入。 */
const view = { hero: null, kit: false };
function openPanel(options) {
  opening = options;
  options.board.innerHTML = `<p class="muted" role="status">${text("Opening the star chart…", "星盤打開中…")}</p>`;
  import("../board/panel.js").then(m => { board ??= m.createBoardPanel({ ...kit, text, third }, view); if (opening.board.isConnected && state.treeOn(opening.hero())) board.render(opening); })
    .catch(error => { console.error("[board]", error); options.board.innerHTML = `<p class="req" role="alert">${text("The star chart did not load. Check your connection and open this page again.", "星盤沒有載入成功。檢查網路後，再開一次這一頁。")}</p>`; });
  return true;
}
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
  third = createPanel({ ...native, text });
}

export const thirdJobs = Object.freeze({
  ...state, load, describeNode, TAB: THIRD_TAB,
  /** 職業名稱；沒有三轉時回傳 undefined，讓原本的名稱照舊。 */
  name(character) { return title(state.thirdState(character)?.def, character?.look); },
  lookName(look) { return title(state.thirdOfLook(look), look); },
  loadout(character, parts) { applyThird(character, { ...parts, text }); applyTree(state.treeState(character), { ...parts, text }, id => kit?.skills[id]?.name ?? id, wornJewels(character)); applyBalance(character, parts); },
  /** 身上的聖物和點亮的招式搭配時多出來的打法；items 是聖物的底材代號。 */
  bond(character, items, stats) { const rules = activeBonds(state.treeState(character), items).flatMap(b => b.rules); if (rules.length) stats.push(s => { s.ext.rules = [...s.ext.rules ?? [], ...rules]; }); },
  /** 聖物說明用：每個搭配一句。 */
  bondLines: item => kit ? bondsOf(item).filter(([job]) => state.thirdDefs.has(job)).map(([job, , b]) => { const def = state.thirdDefs.get(job), name = id => kit.skills[id]?.name ?? id; return `${title(def)} · ${text(b.en, b.zh)}${text(": ", "：")}${b.rules.map(r => describeRule(r, text, name)).join(" ")}`; }) : [],
  /** 查看隊友資料時帶過去的三轉狀態。 */
  profile(character) { const s = state.thirdState(character); return { ...(s ? { thirdJob: character.thirdJob } : {}), ...(character.board ? { board: character.board } : {}) }; },
  /** 職業星盤點亮的技能，沒用星盤是 null。這時只有點亮的技能能帶、也只會出現它們的升級卡。 */
  lit(character) { const s = state.treeState(character); return s && battleSkills(s); },
  /** 自由練習：自己走哪條流派、能試哪幾條；tryPath 傳回只換掉星盤的角色副本，不動存檔。 */
  paths(character) { const s = state.treeState(character), routes = s?.graph.data.routes; return s && { own: routes.find(r => r.key === s.wheel.path), list: routes, free: true }; },
  /** 自由練習：把整條流派帶齊的角色副本；沒有這條流派就照原樣。 */
  onPath(character, key) {
    const paths = key ? this.paths(character) : null;
    // 自己那條流派照自己選的招。
    if (!paths?.list.some(r => r.key === key) || key === paths.own?.key) return character;
    return this.tryRun(character, defaultKit(state.boardLine(character), key));
  },
  /** 臨時換一組招 [[技能, 終點]…]，傳回角色副本。 */
  tryRun(character, run) { const copy = { ...character }; state.openBoard(copy, false); copy.board = { ...copy.board, run }; return copy; },
  /** 最上面那一列的「更換技能」按鈕與玩家自己換過的招；沒用三轉星盤時是 null／空的。 */
  picker(character) {
    if (!kit || !state.treeOn(character)) return null;
    const open = view.hero === character.id && view.kit;
    return { open, toggle() { if (view.hero !== character.id && board) Object.assign(view, { hero: character.id, node: null, zoom: 0, at: null, undo: null, find: "" }); view.hero = character.id; view.kit = !open; return THIRD_TAB; } };
  },
  /** 自己換過的招（和推薦路線的不同），標「你選的」。 */
  chosen(character) { const s = state.treeState(character), base = s && defaultKit(s.line, s.wheel.path).map(([id]) => id); return s ? s.kit.map(([id]) => id).filter(id => !base.includes(id)) : []; },
  hasTab: tab => tab === THIRD_TAB,
  tabs: (character, active, html) => state.treeOn(character) ? "" : html,
  /** 整個星盤頁只有這一張星盤。 */
  render: options => !!kit && state.treeOn(options.hero()) && (board ? board.render(options) : openPanel(options)),
});
