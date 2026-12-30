// 把點亮的星星加進 loadout，並產生每顆星的說明。說明由資料產生，和實際效果一定一致。
import { describeRule, skillsInRule } from "../jobs/rules.js";
import { battleSkills, endOf } from "./chart.js";
import { CORES, coreRules, coresIn, TRAITS } from "./cores.js";
import { POWER } from "./power.js";
import { give, linesOf } from "./styles.js";
import { boardThemes } from "../board/board.js";
import { boardParts } from "../board/jewels.js";
import { skillTune, tuneOf } from "../board/tune.js";
import { WHEEL_POWER } from "./wheel-power.js";

const pct = v => `${v < 0 ? "−" : "+"}${Math.round(Math.abs(v) * 100)}%`;
/** 小星：[技能欄位, 數值, 中文, 英文] */
export const SMALL = Object.freeze({ d: ["dmg", .4, "傷害", "damage"], c: ["cd", .3, "冷卻加速", "haste"], a: ["area", .2, "範圍", "area"], n: ["count", 1, "攻擊次數", "hits"], t: ["duration", .3, "持續時間", "duration"] });
const STAT = { damageMult: ["所有傷害", "damage"], maxHpPct: ["最大 HP", "max HP"], critChance: ["暴擊率", "critical chance"], critMult: ["暴擊傷害", "critical damage"], damageReduction: ["減傷", "damage reduction"],
  areaMult: ["所有範圍", "area"], bossEliteMult: ["對首領與菁英傷害", "damage to bosses and elites"], speedMult: ["移動速度", "movement speed"], flee: ["閃避", "flee"], dotDmg: ["持續傷害", "damage over time"], haste: ["冷卻加速", "haste"] };

/** 點滿時的最終傷害倍率；沒有傷害的招式是 1。好幾個職業共用的招式終點不同，各職業的倍率另外存成「職業:招式」。 */
export const fullPower = (skill, end, job) => (POWER[`${job}:${skill}`] ?? POWER[skill])?.[end === "b" ? 1 : 0] ?? 1;
/** 天賦星盤裡這一招的倍率，兩種打法各自一個；還沒選打法時用 a 的。 */
export const wheelPower = (job, skill, end) => WHEEL_POWER[`${job}:${skill}`]?.[end === "b" ? 1 : 0] ?? 1;
/** 每顆小星與終點各乘一次同樣的倍率，點滿剛好是 fullPower。還沒選終點時用 a 的倍率算。本來就太強的招式（倍率小於 1）一點亮就打折，不會越點越弱。 */
export const starPower = (skill, end, job) => Math.max(1, fullPower(skill, end, job)) ** .25;
export const powerOf = (state, skill) => { const end = endOf(state, skill), job = state.graph.id; return Math.min(1, fullPower(skill, end, job)) * starPower(skill, end, job) ** ["1", "2", "3", end].filter(k => k && state.owned.has(`${skill}.${k}`)).length; };

/** 星星的說明，一行一句。 */
export function describeNode(state, node, text, name) {
  if (node.type === "start") { const t = TRAITS[state.graph.id]; return t ? [`${text(t.en, t.zh)}${text(": ", "：")}${text(t.line[1], t.line[0])}`] : [text("Your journey starts here.", "從這裡出發。")]; }
  if (node.type === "core") { const c = CORES[node.core]; return [text(c.gain[1], c.gain[0]), text(`Price: ${c.loss[1]}`, `代價：${c.loss[0]}`)]; }
  if (node.gain) return linesOf(node.gain, text);
  if (node.type === "path") return [Object.entries(node.stats).map(([k, v]) => text(`${pct(v)} ${STAT[k][1]}`, `${STAT[k][0]} ${pct(v)}`)).join(text(", ", "、")), text("Leads further down the chart.", "往下走的路。")];
  if (node.type === "end") return node.rules.map(rule => describeRule(rule, text, name));
  const power = starPower(node.skill, endOf(state, node.skill), state.graph.id), final = power > 1.005 ? text(`, final damage ×${power.toFixed(2)}`, `、最終傷害 ×${power.toFixed(2)}`) : "";
  if (node.type === "small") { const [, v, zh, en] = SMALL[node.kind], amount = node.kind === "n" ? `+${v}` : pct(v); return [text(`${name(node.skill)}: ${amount} ${en}${final}`, `「${name(node.skill)}」${zh} ${amount}${final}`)]; }
  return [];
}

export function applyTree(state, { mods, texts, stats, learned, emptyMod, text }, name, jewels) {
  if (!state) return;
  // 一二轉借用同一份招式資料：底子、小星與倍率照職業等級打折（grow），三轉是 1。
  const { graph, owned, grow } = state, tune = tuneOf(state.line), live = [], more = new Map(), form = {}, add = values => stats.push(s => { for (const [k, v] of Object.entries(values)) s[k] += v; });
  add(Object.fromEntries(Object.entries(graph.data.base).map(([k, v]) => [k, v * grow])));
  const skills = battleSkills(state), cores = new Set(coresIn(owned));
  learned.push(...skills);
  for (const id of skills) more.set(id, (powerOf(state, id) * wheelPower(graph.id, id, endOf(state, id))) ** grow * tune * skillTune(state.line, id));
  for (const id of owned) {
    const node = graph.nodes.get(id);
    if (!node) continue; // 天賦星盤專屬的核心星
    if (node.type === "path") add(node.stats);
    if (node.type === "small") { const [field, v] = SMALL[node.kind]; (mods[node.skill] ??= emptyMod())[field] += field === "count" ? grow < .5 ? 0 : v : v * grow; }
    if (node.type === "end") for (const rule of node.rules) {
      if (rule[0] === "skill") for (const [k, v] of Object.entries(rule[2])) (mods[rule[1]] ??= emptyMod())[k] += v;
      else if (rule[0] === "form") form[rule[1]] = rule[2];
      // 舊的職業星盤裡，追加的招式沒點亮時威力跟著出招的這一招成長。
      else live.push(Object.assign([...rule], { owner: node.skill }));
      for (const key of new Set([node.skill, ...skillsInRule(rule)])) (texts[key] ??= []).push({ name: text(node.en, node.zh), text: describeRule(rule, text, name) });
    }
  }
  { const { wheel } = state, { spent, points } = wheel, arms = Object.fromEntries(boardThemes(wheel)), gains = boardParts(wheel, jewels); stats.push(s => { for (const gain of gains) give(s, gain); s.ext.arms = arms; s.ext.stars = { spent, points }; }); }
  // 沒帶但會被追加出來的招式，照它自己的底子算，不跟著出招的那一招放大。
  for (const id of new Set(live.flatMap(rule => skillsInRule(rule)))) if (!more.has(id)) more.set(id, (fullPower(id, "a", graph.id) * wheelPower(graph.id, id, endOf(state, id))) ** grow * tune * skillTune(state.line, id));
  live.push(...coreRules(cores));
  // 病毒散撥的傷害全部來自中毒，不經過命中倍率，威力直接加在招式上。
  if (more.has("venom_dust")) { const mod = mods.venom_dust ??= emptyMod(); mod.dmg = (1 + mod.dmg) * more.get("venom_dust") - 1; }
  stats.push(s => { s.ext.rules = [...s.ext.rules ?? [], ...live]; s.ext.styleMore = more; s.ext.form = form; s.ext.cores = cores; s.ext.trait = graph.id; });
}
