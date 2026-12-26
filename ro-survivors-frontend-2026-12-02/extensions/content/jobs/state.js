// 三轉的資料與規則。不碰畫面、不匯入遊戲主程式，所以單元測試可以直接載入。
//
// 三轉疊在原本的角色上：character.job 與 advancedJob 都不變，另外存一格
//   character.thirdJob = { id, level, exp, talents }
// 轉職條件見 thirdRequirements 與 ../progress.js，之後靠 Job 經驗升級，每級 1 點天賦；三個分支可以混搭，隨時免費重置。
// 裝備限制、圖集、存檔驗證與連線協定因此照舊可用，沒有這一格的舊存檔也不受影響。
import { glastAdvancement, hasGlastAdvancement } from "../../../standalone-glast-heim-story.js";
import { progress } from "../progress.js";
import { stylesOf } from "./styles.js";

export const LEVEL_CAP = 70, ROW_POINTS = 5, SKILL_PREFIX = "third_";
// 進階二轉之後的第一張遠征；做到這裡的舊角色可以直接轉職。
export const DEFAULT_STAGE = "geffen_dungeon";

const defs = new Map(), nodes = new Map();
export const thirdDefs = defs;
/** 這場有沒有某個三轉的專屬機制：本人就是這個職業，或從技能星圖點亮了它的技能。 */
export const hasThirdKit = (game, job) => game.stats.ext.thirdJob === job || !!game.stats.ext.starFree?.jobs?.has(job);
export const thirdNode = id => nodes.get(id);
export const isThirdSkill = id => typeof id === "string" && id.startsWith(SKILL_PREFIX);

/** 共用天賦（p0～p8）中會提高輸出的種類；職業檔可用 passive: [分支0, 分支1, 分支2] 調整倍率。 */
const OFFENSE = new Set(["dmg", "haste", "crit", "critDmg", "boss", "double", "area", "pierce"]);

/** 把 jobs.json 的一筆職業資料與 <job>.js 合成一份定義。 */
export function defineJob(id, data, layout, module = {}) {
  const names = module.talents ?? [];
  const def = {
    id, zh: data.zh, en: data.en, from: data.from, stage: DEFAULT_STAGE, hp: 0, ready: !!module.skills,
    ...module.requires, outfit: module.outfit, names: module.names, grants: module.grants ?? [], hooks: module.hooks ?? {},
    skills: new Map(), branches: [], nodes: [],
  };
  for (const [key, wiki] of Object.entries(data.skills)) {
    const own = module.skills?.[key];
    if (module.skills && !own) throw Error(`${id}: missing skill ${key}`);
    def.skills.set(key, { ...wiki, ...own, key, job: id, id: SKILL_PREFIX + key });
  }
  for (const key of Object.keys(module.skills ?? {})) if (!def.skills.has(key)) throw Error(`${id}: unknown skill ${key}`);
  data.branches.forEach((branch, index) => {
    const own = [];
    for (const [key, en, icon, maxRank, kind, base, secs] of branch.nodes) {
      const value = key[0] === "p" && OFFENSE.has(kind) ? Math.round(base * (module.passive?.[index] ?? 1) * 1e4) / 1e4 : base;
      const [row, col] = layout[key], path = /^s\d[ab]/.test(key) ? key.slice(0, 3) : null;
      const skill = key[0] === "s" ? def.skills.get(branch.skills[key[1] - 1]) : null;
      own.push(Object.freeze({
        id: `${id}.${index}.${key}`, job: id, branch: index, key, row, col, icon, maxRank, kind, value, secs, path, skill,
        en, zh: names[index]?.[key] ?? (kind === "learn" ? skill.zh : en),
        requires: /^s\d[ab]1$/.test(key) ? `${id}.${index}.${key.slice(0, 2)}` : null,
      }));
    }
    for (const key of Object.keys(names[index] ?? {})) if (!layout[key]) throw Error(`${id}: unknown talent ${index}.${key}`);
    def.branches.push({ zh: branch.zh, en: branch.en, paths: branch.paths, nodes: own,
      skills: branch.skills.map(key => def.skills.get(key)) });
    def.nodes.push(...own);
  });
  return def;
}

/** 依性別的職業名稱；多數職業男女同名，不必寫 names。 */
export const jobTitle = (def, gender) => def.names?.[gender] ?? def;

export function registerJob(def) {
  defs.set(def.id, def);
  for (const node of def.nodes) nodes.set(node.id, node);
}

// ───── 角色狀態 ─────

/** 這個角色的職業可以走的三轉（只列已完成的）。 */
export const thirdOptions = character => [...defs.values()].filter(def => def.ready && def.from.includes(character?.job));

/** 已選流派時回傳 styles.js 的那一筆，否則 null。對戰配置不使用流派。 */
export const styleOf = character => thirdState(character)?.style ?? null;

/** 已轉職時回傳 { def, level, exp, talents, spent, points, style }，否則 null。資料一律重新驗證。選了流派時原本的配點不生效，視為沒有點數。 */
export function thirdState(character) {
  const saved = character?.thirdJob;
  if (!saved || typeof saved !== "object" || typeof saved.id !== "string") return null;
  const def = defs.get(saved.id);
  if (!def?.ready || !def.from.includes(character.job) || character.warTalentIds) return null;
  const level = Number.isInteger(saved.level) ? Math.max(1, Math.min(LEVEL_CAP, saved.level)) : 1;
  const style = !character.pvpWeapon && stylesOf(def.id).find(s => s.key === saved.style) || null;
  const talents = style ? {} : cleanTalents(def, level, saved.talents), spent = total(talents);
  return { def, level, exp: Number.isFinite(saved.exp) && saved.exp > 0 ? saved.exp : 0, talents, spent, points: style ? 0 : level - spent, style };
}

const total = talents => Object.values(talents).reduce((sum, rank) => sum + rank, 0);
const above = (branch, row, talents) => branch.nodes.reduce((sum, n) => n.row < row ? sum + (talents[n.id] ?? 0) : sum, 0);
export const rowOpen = (def, node, talents) => above(def.branches[node.branch], node.row, talents) >= node.row * ROW_POINTS;
/** 同一招的 a、b 兩條路線只能走一條；回傳是否已被另一條擋住。 */
export const pathClosed = (def, node, talents) => !!node.path && def.branches[node.branch].nodes.some(n =>
  n.path && n.path !== node.path && n.path[1] === node.path[1] && (talents[n.id] ?? 0) > 0);
const requirementMet = (node, talents) => !node.requires || (talents[node.requires] ?? 0) >= nodes.get(node.requires).maxRank;

export function canAdd(state, node) {
  const { def, talents, points } = state;
  return points > 0 && node.job === def.id && (talents[node.id] ?? 0) < node.maxRank
    && rowOpen(def, node, talents) && requirementMet(node, talents) && !pathClosed(def, node, talents);
}

export function canRemove(state, node) {
  const { def, talents } = state;
  if (node.job !== def.id || !(talents[node.id] > 0)) return false;
  const next = { ...talents, [node.id]: talents[node.id] - 1 };
  return def.branches[node.branch].nodes.every(n => !(next[n.id] > 0) || rowOpen(def, n, next) && requirementMet(n, next));
}

/** 竄改或舊版的配點只留下依規則點得出來的部分。 */
function cleanTalents(def, level, saved) {
  if (!saved || typeof saved !== "object") return {};
  const kept = {};
  let points = level;
  for (const node of [...def.nodes].sort((a, b) => a.row - b.row)) {
    const want = saved[node.id];
    if (!Number.isInteger(want) || want <= 0 || pathClosed(def, node, kept)) continue;
    if (!rowOpen(def, node, kept) || !requirementMet(node, kept)) continue;
    const rank = Math.min(want, node.maxRank, points);
    if (rank > 0) { kept[node.id] = rank; points -= rank; }
  }
  return kept;
}

/** 轉職條件。adapter 提供 { cap(character), stageName(id) }。 */
export function thirdRequirements(character, def, adapter) {
  const cap = def.jobLevel ?? adapter.cap(character), stage = def.stage;
  const list = [];
  if (!progress.openAll) list.push({ zh: `Job Lv ${cap}`, en: `Job Lv ${cap}`, met: (character.jobLevel ?? 1) >= cap });
  if (!progress.skipStory) list.push({ zh: `通過 ${adapter.stageName(stage)}`, en: `Clear ${adapter.stageName(stage)}`, met: (character.stagesCleared ?? []).includes(stage) });
  // 有進階二轉的職業要先走完，否則 Job 上限停在 50。
  const step = glastAdvancement(character);
  if (step) list.unshift({ zh: `完成進階二轉「${step.zh}」`, en: `Become ${step.en}`, met: hasGlastAdvancement(character) });
  return list;
}

export function changeToThird(character, def, adapter) {
  if (thirdState(character) || !def.ready || !def.from.includes(character.job)) return false;
  if (!thirdRequirements(character, def, adapter).every(r => r.met)) return false;
  character.thirdJob = { id: def.id, level: 1, exp: 0, talents: {} };
  return true;
}

const edit = (character, change) => {
  const { def, level, exp, talents, style } = thirdState(character);
  const { ascend, style: picked, kept, talents: old } = character.thirdJob;
  // 用流派時原本的配點原封不動留著，換回去才接得上。
  character.thirdJob = { id: def.id, level, exp, talents: style ? old ?? {} : talents, ...(ascend ? { ascend } : {}), ...(picked ? { style: picked } : {}), ...(kept ? { kept } : {}), ...change };
};
export const setAscend = (character, ascend) => edit(character, { ascend });
export function addTalent(character, node, delta) {
  const state = thirdState(character);
  if (!state || !(delta > 0 ? canAdd(state, node) : canRemove(state, node))) return false;
  const talents = { ...state.talents, [node.id]: (state.talents[node.id] ?? 0) + Math.sign(delta) };
  if (!talents[node.id]) delete talents[node.id];
  edit(character, { talents });
  return true;
}
export const resetTalents = character => thirdState(character) && edit(character, { talents: {} });

const OLD = "old";
/** 換流派；key 是 null 就換回原本的配點。開場技能跟著換，每個流派各記各的，換回來時是上次自己調過的那組。pool(角色) 回傳目前會的技能。 */
export function setStyle(character, key, pool) {
  const state = thirdState(character), next = key == null ? null : stylesOf(state?.def.id).find(s => s.key === key);
  if (!state || character.pvpWeapon || next === undefined || next === state.style) return false;
  const kept = { ...character.thirdJob.kept, [state.style?.key ?? OLD]: { run: [...character.runSkills ?? []], sky: [...character.starChart?.skills ?? []] } };
  edit(character, { style: next?.key, kept });
  const mine = kept[next?.key ?? OLD], sky = skills => { character.starChart = { ...character.starChart, v: 1, skills }; };
  sky(mine ? [...mine.sky] : []);
  character.runSkills = mine ? [...mine.run] : [...next?.skills ?? []];
  // 專精不同而沒學到的，用技能星圖點亮。
  if (!mine && next) { const known = pool(character); sky(next.skills.filter(id => !known.includes(id))); }
  if (next && character.runBans) character.runBans = character.runBans.filter(id => !character.runSkills.includes(id));
  return true;
}

/** 一鍵配點：把剩下的點數優先給指定分支的兩招、終極天賦與傷害，已經點的不動。path 是兩招優先走的路線（"a" 或 "b"）。 */
export function recommend(character, branch, path) {
  const def = thirdState(character)?.def;
  if (!def?.branches[branch]) return false;
  const weight = n => n.kind === "learn" ? 0 : n.key.endsWith("f") ? 1 : n.path ? 2 : /^(dmg|haste|crit|critDmg|boss|double)$/.test(n.kind) ? 3 : 4;
  let changed = false;
  // 這個分支點滿後，剩下的點數依序補其他分支。
  for (const i of [branch, ...def.branches.keys()]) {
    const order = [...def.branches[i].nodes].sort((a, b) => weight(a) - weight(b) || (path ? (b.path?.[2] === path) - (a.path?.[2] === path) : 0) || a.row - b.row);
    while (order.some(n => addTalent(character, n, 1))) changed = true;
  }
  return changed;
}

// ───── 經驗 ─────

/**
 * Base 經驗依怪物等級放大：原本後期一級要刷上百場，等級跟不上關卡；放大後每張圖約 3～6 場就追上怪物等級。
 * 超過怪物等級後仍照原規則每級減半，所以等級由打到哪一關決定，不能停在舊關卡練滿。
 */
export const basePace = monster => Math.max(1, 0.03 * monster * 1.07 ** monster);
/** Job 經驗的等級差寬限：Base 超過怪物 8 級以內不扣，職業等級才不會被追得快的 Base 拖住。 */
export const JOB_GAP = 8;

/** 轉職後，整場的 Job 經驗同時給三轉；原職業還沒滿級（測試期間可以提早轉職）也一樣。曲線與進階二轉的 Job 31～100 級相同。 */
export function gainThirdExp(character, gained, expNeeded) {
  const state = thirdState(character);
  if (!state || !(gained > 0) || state.level >= LEVEL_CAP) return 0;
  let { level, exp } = state;
  for (exp += gained; level < LEVEL_CAP && exp >= expNeeded(level + 30);) exp -= expNeeded(level++ + 30);
  edit(character, { level, exp: level >= LEVEL_CAP ? 0 : Math.floor(exp) });
  return level - state.level;
}

// ───── 外觀 ─────

export const validThirdLook = value => typeof value === "string" && /^[a-z][a-z_]{0,31}$/.test(value) ? value : undefined;
/** 放進 look 給隊友看的職業代號。 */
export const thirdLook = character => thirdState(character)?.def.id;
export const thirdOfLook = look => {
  const def = defs.get(validThirdLook(look?.third));
  return def?.ready && def.from.includes(look.promotion ?? look.job) ? def : undefined;
};

/** 三轉沿用進階二轉的圖集，只轉換 256 色調色盤裡衣服的顏色；膚色與金屬灰不動。 */
export function thirdPalette(id, colors) {
  const outfit = defs.get(id)?.outfit;
  if (!outfit || !colors) return colors;
  const out = new Uint8ClampedArray(colors);
  for (let i = 0; i < out.length; i += 4) {
    const r = out[i] / 255, g = out[i + 1] / 255, b = out[i + 2] / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
    if (d < 0.1) continue;
    let h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
    const s = d / (1 - Math.abs(2 * l - 1) || 1);
    if (h >= 12 && h <= 48 && l > 0.3) continue;
    const hue = (outfit.hue + (outfit.keep ? h * outfit.keep : 0) + 360) % 360;
    const sat = Math.min(1, s * (outfit.saturation ?? 1)), light = Math.min(1, l * (outfit.light ?? 1));
    const c = (1 - Math.abs(2 * light - 1)) * sat, x = c * (1 - Math.abs(hue / 60 % 2 - 1)), m = light - c / 2;
    const [R, G, B] = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][Math.floor(hue / 60) % 6];
    out[i] = (R + m) * 255; out[i + 1] = (G + m) * 255; out[i + 2] = (B + m) * 255;
  }
  return out;
}

// ───── 檢查 ─────

/** 列出對技能不會有任何作用的天賦節點；單元測試要求已完成的職業是空的。 */
export function idleNodes(def) {
  const needs = { skillCount: s => s.count, more: s => s.count, skillArea: s => s.radius || s.width, skillTime: s => s.duration, long: s => s.duration,
    skillDmg: s => s.damage || s.heals || s.type === "buff", heavy: s => s.damage || s.heals || s.type === "buff" };
  const hitKinds = new Set(["mark", "critHit", "slow", "stun", "bleed", "weaken", "blind", "control", "field", "chain", "execute", "refresh", "leech"]);
  return def.nodes.filter(n => needs[n.kind] ? !needs[n.kind](n.skill) : hitKinds.has(n.kind) && !n.skill.damage)
    .map(n => `${n.id}（${n.kind}）對 ${n.skill.key} 沒有作用`);
}
