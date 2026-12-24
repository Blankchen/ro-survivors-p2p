// 三轉的資料與規則。不碰畫面、不匯入遊戲主程式，所以單元測試可以直接載入。
//
// 三轉疊在原本的角色上：character.job 與 advancedJob 都不變，另外存一格
//   character.thirdJob = { id, level, exp, spec, talents }
// 裝備限制、圖集、存檔驗證與連線協定因此照舊可用，沒有這一格的舊存檔也不受影響。
import { glastAdvancement, hasGlastAdvancement } from "../../../standalone-glast-heim-story.js";

export const LEVEL_CAP = 70, ROW_POINTS = 5, SKILL_PREFIX = "third_";
// 進階二轉之後的第一張遠征；做到這裡的舊角色可以直接轉職。
export const DEFAULT_STAGE = "geffen_dungeon";

const defs = new Map(), nodes = new Map();
export const thirdDefs = defs;
export const thirdNode = id => nodes.get(id);
export const isThirdSkill = id => typeof id === "string" && id.startsWith(SKILL_PREFIX);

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
    for (const [key, en, icon, maxRank, kind, value, secs] of branch.nodes) {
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

/** 已轉職時回傳 { def, level, exp, spec, talents, points }，否則 null。資料一律重新驗證。 */
export function thirdState(character) {
  const saved = character?.thirdJob;
  if (!saved || typeof saved !== "object" || typeof saved.id !== "string") return null;
  const def = defs.get(saved.id);
  if (!def?.ready || !def.from.includes(character.job) || character.warTalentIds) return null;
  const level = Number.isInteger(saved.level) ? Math.max(1, Math.min(LEVEL_CAP, saved.level)) : 1;
  const spec = def.branches[saved.spec] ? saved.spec : null;
  const talents = cleanTalents(def, spec, level, saved.talents);
  const spent = total(talents);
  return { def, level, exp: Number.isFinite(saved.exp) && saved.exp > 0 ? saved.exp : 0, spec, talents, spent, points: level - spent };
}

const total = talents => Object.values(talents).reduce((sum, rank) => sum + rank, 0);
const above = (branch, row, talents) => branch.nodes.reduce((sum, n) => n.row < row ? sum + (talents[n.id] ?? 0) : sum, 0);
export const rowOpen = (def, node, talents) => above(def.branches[node.branch], node.row, talents) >= node.row * ROW_POINTS;
/** 同一招的 a、b 兩條路線只能走一條；回傳是否已被另一條擋住。 */
export const pathClosed = (def, node, talents) => !!node.path && def.branches[node.branch].nodes.some(n =>
  n.path && n.path !== node.path && n.path[1] === node.path[1] && (talents[n.id] ?? 0) > 0);
const requirementMet = (node, talents) => !node.requires || (talents[node.requires] ?? 0) >= nodes.get(node.requires).maxRank;

export function canAdd(state, node) {
  const { def, spec, talents, points } = state;
  return points > 0 && node.job === def.id && node.branch === spec && (talents[node.id] ?? 0) < node.maxRank
    && rowOpen(def, node, talents) && requirementMet(node, talents) && !pathClosed(def, node, talents);
}

export function canRemove(state, node) {
  const { def, spec, talents } = state;
  if (node.job !== def.id || node.branch !== spec || !(talents[node.id] > 0)) return false;
  const next = { ...talents, [node.id]: talents[node.id] - 1 };
  return def.branches[spec].nodes.every(n => !(next[n.id] > 0) || rowOpen(def, n, next) && requirementMet(n, next));
}

/** 竄改或舊版的配點只留下依規則點得出來的部分。 */
function cleanTalents(def, spec, level, saved) {
  if (spec === null || !saved || typeof saved !== "object") return {};
  const kept = {};
  let points = level;
  for (const node of [...def.branches[spec].nodes].sort((a, b) => a.row - b.row)) {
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
  const list = [
    { zh: `${"Job"} Lv ${cap}`, en: `Job Lv ${cap}`, met: (character.jobLevel ?? 1) >= cap },
    { zh: `通過 ${adapter.stageName(stage)}`, en: `Clear ${adapter.stageName(stage)}`, met: (character.stagesCleared ?? []).includes(stage) },
  ];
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
  const { def, level, exp, spec, talents } = thirdState(character);
  character.thirdJob = { id: def.id, level, exp, ...(spec === null ? {} : { spec }), talents: { ...talents }, ...change };
};
export function chooseSpec(character, spec) {
  const state = thirdState(character);
  if (!state || state.spec !== null || !state.def.branches[spec]) return false;
  edit(character, { spec });
  return true;
}
export function addTalent(character, node, delta) {
  const state = thirdState(character);
  if (!state || !(delta > 0 ? canAdd(state, node) : canRemove(state, node))) return false;
  const talents = { ...state.talents, [node.id]: (state.talents[node.id] ?? 0) + Math.sign(delta) };
  if (!talents[node.id]) delete talents[node.id];
  edit(character, { talents });
  return true;
}
export const resetTalents = character => thirdState(character) && edit(character, { talents: {} });
export function resetSpec(character) {
  if (!thirdState(character)) return;
  edit(character, { talents: {} });
  delete character.thirdJob.spec;
}

// ───── 經驗 ─────

/** 原職業 Job 滿級後，整場的 Job 經驗改給三轉。曲線與進階二轉的 Job 31～100 級相同。 */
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
