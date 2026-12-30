// 大星盤的存檔：從角色算出目前的星盤與帶進場的招，以及第一次把舊的天賦、星盤換成大星盤。不碰畫面、不匯入主程式。
// character.board = { v: 1, nodes, path, kit?, kitTier?, start?, jewels? }，kitTier 是選招當時幾轉；舊的 talents、starChart、thirdJob.tree、runSkills 一個字都不動，刪掉 board 就能還原。
import { isAwakened } from "../../../standalone-awakening.js";
import { arrowKit } from "../tree/cores.js";
import { endOf, litSkills, makeState, routeOf, treeGraph } from "../tree/chart.js";
import { TREES } from "../tree/data.js";
import { cleanKit, kitNodes, pathKit, unpackKit, WHEELS } from "../tree/wheel.js";
import { boardCores, boardGraph, boardPath, boardRoute, boardState, DUEL, STARTS } from "./board.js";
import { growOf } from "./tune.js";

/** 還沒三轉的職業借用哪條職業路線的招式與推薦路線。兩個二轉都能走的一轉先用前面那條，招式本來就一樣。 */
export const LINES = Object.freeze({ swordsman: "rune_knight", merchant: "mechanic", thief: "guillotine_cross", archer: "ranger", mage: "warlock", acolyte: "arch_bishop", ninja: "kagerou", gunslinger: "rebellion", taekwon: "star_emperor" });
const SECOND = Object.freeze({ knight: "rune_knight", crusader: "royal_guard", blacksmith: "mechanic", alchemist: "genetic", assassin: "guillotine_cross", rogue: "shadow_chaser", hunter: "ranger", bard: "minstrel", wizard: "warlock", sage: "sorcerer", priest: "arch_bishop", monk: "sura", star_gladiator: "star_emperor", soul_linker: "soul_reaper" });
/** 這個角色走哪條路線、現在幾轉、那一轉的職業等級。third 是三轉狀態（沒有是 null）。不能用星盤的職業是 null。 */
export function lineOf(character, third) {
  if (third) return { id: third.def.id, tier: 3, level: third.level };
  const level = Number.isInteger(character?.jobLevel) ? Math.max(1, character.jobLevel) : 1, second = Object.hasOwn(SECOND, character?.job) && SECOND[character.job];
  if (second) return { id: second, tier: 2, level, advanced: !!character.advancedJob };
  return Object.hasOwn(LINES, character?.job) ? { id: LINES[character.job], tier: isAwakened(character) ? 2 : 1, level } : null;
}

// ───── 招式 ─────
/** 幾轉能帶幾招。 */
export const SLOTS = Object.freeze({ 1: 4, 2: 5, 3: 6 });
/** 招式是幾轉的；忍者、槍手與超級初心者的資料少一階，看代號才準。 */
export const skillTier = row => row[2].startsWith("third_") ? 3 : row[1];
const NATIVE = [1, 1, 5, 10, 15, 20], HIGH = [50, 50, 53, 56, 59, 62];
const opened = new Map();
/** 每一招幾轉、幾級自動學會 { 技能: [轉, 等級] }。一轉的招一開始就會；推薦路線用到的排前面。 */
export function learnAt(id) {
  if (opened.has(id)) return opened.get(id);
  const { skills, routes } = TREES[id], use = skill => { const i = routes.findIndex(r => r.targets.some(t => t.startsWith(`${skill}.`))); return i < 0 ? 9 : i; };
  const out = {}, rank = list => list.map(row => row[2]).sort((a, b) => use(a) - use(b));
  for (const row of skills) out[row[2]] = [skillTier(row), 1];
  const two = skills.filter(row => skillTier(row) === 2);
  rank(two.filter(row => !row[2].startsWith("advanced_"))).forEach((skill, i) => { out[skill] = [2, NATIVE[i] ?? 20]; });
  rank(two.filter(row => row[2].startsWith("advanced_"))).forEach((skill, i) => { out[skill] = [2, HIGH[i] ?? 62]; });
  opened.set(id, out);
  return out;
}
export const knows = ({ id, tier, level, advanced }, skill) => { const at = learnAt(id)[skill]; return !!at && (tier === 3 || at[0] < tier || at[0] === tier && level >= at[1] && (!skill.startsWith("advanced_") || advanced)); };

/** 推薦路線帶的招：三轉照流派的組合；一二轉先放同一條路線用得到的，再補會攻擊的（階級高的先），最多一招不攻擊的。 */
export function defaultKit(line, path) {
  const size = SLOTS[line.tier], full = pathKit(line.id, path);
  if (line.tier === 3) return full;
  const { skills, routes } = TREES[line.id], row = id => skills.find(r => r[2] === id), route = routes.find(r => r.key === path) ?? routes[0], lane = row(route.targets[0].slice(0, -2))[0];
  const hits = r => r[3].includes("d"), can = skills.filter(r => knows(line, r[2])), kit = full.filter(([id]) => can.some(r => r[2] === id));
  const own = kit.filter(([id]) => hits(row(id))), aid = kit.filter(([id]) => !hits(row(id))).slice(0, 1);
  const rest = can.filter(r => hits(r) && !own.some(k => k[0] === r[2])).sort((a, b) => skillTier(b) - skillTier(a) || (b[0] === lane) - (a[0] === lane)).map(r => [r[2], "a"]);
  return [...own, ...aid, ...rest].slice(0, size);
}

// ───── 狀態 ─────
const plain = v => !!v && typeof v === "object" && !Array.isArray(v);
/** 和 ../tree/chart.js 同一種外觀：owned 是帶進場的招（點滿），wheel 是玩家在點的大星盤。 */
export function boardChart(line, board, run) {
  const { id, tier, level } = line, path = TREES[id].routes.some(r => r.key === board.path) ? board.path : likePath(id, board.nodes); // 轉職後換成新職業裡最像的
  // 決鬥：外圈與基石不算，空出來的點照推薦路線補滿。
  const duel = line.duel ? DUEL : null, nodes = duel ? followPath({ id, ...DUEL }, { nodes: board.nodes, path, start: board.start }) : board.nodes;
  const wheel = boardState({ job: id, tier, level, nodes, start: board.start, path, ...duel }), cores = boardCores(wheel.owned).map(key => `core.${key}`);
  const own = (Array.isArray(run) ? cleanKit(id, run) : unpackKit(id, board.kit)).filter(([skill]) => knows(line, skill)), base = own.length ? own.slice(0, SLOTS[tier]) : defaultKit(line, path);
  // 轉職後多出來的格子照推薦的補上，自己選的招都留著。
  if (own.length && !Array.isArray(run) && (board.kitTier ?? 3) < tier) for (const row of defaultKit(line, path)) if (base.length < SLOTS[tier] && !base.some(k => k[0] === row[0])) base.push(row);
  const kit = arrowKit(base, new Set(cores), SLOTS[tier]);
  return { graph: treeGraph(id), owned: new Set(["start", ...cores, ...kitNodes(kit)]), points: wheel.points, spent: wheel.spent, left: wheel.left, wheel, kit, line, grow: growOf(line), size: SLOTS[tier] };
}

/** 照推薦路線往下點，點到點數用完；已經點的不動。 */
export function followPath(line, { nodes = [], path, start }) {
  let own = [...nodes];
  for (const id of boardRoute(line.id, path, start)) {
    const state = boardState({ job: line.id, tier: line.tier, level: line.level, nodes: own, start, keys: line.keys });
    if (!state.left) break;
    const way = boardPath(state, id);
    if (way) own = [...own, ...way.slice(0, state.left)];
  }
  return own;
}

// ───── 舊資料換過來 ─────
/** 和點過的星最像的推薦路線；換職業路線時用。 */
export function likePath(id, nodes) {
  const own = new Set(nodes), { routes } = TREES[id];
  return routes.map(r => [r.key, boardRoute(id, r.key).filter(n => own.has(n)).length]).sort((a, b) => b[1] - a[1])[0][0];
}
const usesOf = (route, skills) => route.targets.reduce((n, t) => n + (skills.includes(t.replace(/\.\w$/, "")) ? 1 : 0), 0);
/** 從舊的三轉星盤、能力星盤、帶著的技能看出玩家走哪條流派，點好同一條的大星盤。只讀不寫。 */
export function convertBoard(character, line) {
  const { id, tier } = line, { routes } = TREES[id], tree = tier === 3 && plain(character.thirdJob?.tree) ? character.thirdJob.tree : null, picked = Array.isArray(character.runSkills) ? character.runSkills.filter(s => typeof s === "string") : [];
  let path, kit;
  if (tree) {
    const old = makeState(id, line.level, tree.nodes), own = tree.classic !== true && routes.find(r => r.key === tree.style?.path)?.key;
    path = own || routeOf(old)?.key;
    kit = own ? unpackKit(id, tree.style.kit) : litSkills(old).map(skill => [skill, endOf(old, skill) ?? "a"]).slice(0, SLOTS[3]);
  } else {
    const used = [character.starChart?.main, ...picked].filter(Boolean), best = routes.map(r => [r.key, usesOf(r, used)]).sort((a, b) => b[1] - a[1])[0];
    if (best[1]) path = best[0];
    kit = picked.filter(skill => knows(line, skill)).map(skill => [skill, "a"]).slice(0, SLOTS[tier]);
  }
  path ??= routes.some(r => r.key === character.thirdJob?.style) ? character.thirdJob.style : routes[0].key;
  // 沒帶滿的照推薦的補齊。
  if (kit.length) for (const row of defaultKit(line, path)) if (kit.length < SLOTS[tier] && !kit.some(k => k[0] === row[0])) kit.push(row);
  return { v: 1, nodes: followPath(line, { path }), path, ...(kit.length ? { kit: kit.map(row => row.join(".")), kitTier: tier } : {}) };
}
export const validBoard = board => plain(board) && Array.isArray(board.nodes);
export { boardGraph, STARTS, WHEELS };
