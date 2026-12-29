// 天賦星盤（施法風格）：起點在正中央，外面一圈核心星，再往外六條風格分支。決定怎麼打；帶進場的招式另外在同一頁選，進場就齊。
// 存在 character.thirdJob.tree.style = { nodes: [星星代號…], path: 愛用的流派, kit: 自己選的招 ["技能.終點"…]，沒改過就沒有這一欄 }；原本的職業星盤 tree.nodes 原封不動留著，tree.classic === true 時換回去用。
// 星星的格式和 chart.js 一樣，所以走路、花費、退點都共用那邊的規則。純資料與計算，不碰畫面。
import { CORES, coreKey, coresFor } from "./cores.js";
import { TREES, SKILL_LIMIT, pointsAt } from "./data.js";
import { skillsInRule } from "../jobs/rules.js";
import { boosted, STYLES } from "./styles.js";

/** 用這張星盤的職業：六條分支，以及每條流派建議先點哪幾條。 */
export const WHEELS = Object.freeze({
  guillotine_cross: { arms: ["crit", "stun", "counter", "area", "dot", "double"], picks: { blade: ["area", "counter", "crit", "double"], execute: ["crit", "stun", "double", "area"], venom: ["dot", "area", "double", "counter"], soul: ["crit", "double", "stun", "area"] } },
  warlock: { arms: ["cast", "double", "area", "dot", "freeze", "counter"], picks: { comet: ["area", "cast", "double", "dot"], sphere: ["double", "cast", "area", "dot"], frost: ["freeze", "counter", "area", "double"], thunder: ["double", "area", "cast", "dot"] } },
  rune_knight: { arms: ["area", "crit", "double", "counter", "stun", "dot"], picks: { spear: ["crit", "double", "stun", "area"], rune: ["area", "double", "crit", "stun"], dragon: ["counter", "area", "dot", "stun"], wind: ["area", "double", "counter", "crit"] } },
  ranger: { arms: ["crit", "double", "area", "summon", "freeze", "stun"], picks: { rain: ["double", "area", "crit", "stun"], trap: ["area", "freeze", "stun", "double"], warg: ["summon", "crit", "double", "area"], sharp: ["crit", "double", "stun", "area"] } },
  arch_bishop: { arms: ["cast", "area", "double", "counter", "crit", "dot"], picks: { light: ["area", "cast", "double", "crit"], judge: ["double", "crit", "cast", "area"], grove: ["counter", "area", "cast", "double"], exorcist: ["area", "dot", "cast", "double"] } },
  sura: { arms: ["crit", "double", "area", "stun", "counter", "cast"], picks: { web: ["area", "double", "counter", "crit"], tiger: ["stun", "crit", "double", "area"], ki: ["double", "area", "crit", "stun"], asura: ["crit", "stun", "cast", "double"] } },
  royal_guard: { arms: ["counter", "crit", "area", "double", "stun", "cast"], picks: { lance: ["crit", "double", "area", "stun"], shield: ["counter", "stun", "area", "double"], holy: ["area", "cast", "double", "crit"], martyr: ["double", "crit", "counter", "area"] } },
  mechanic: { arms: ["area", "crit", "double", "counter", "stun", "summon"], picks: { cannon: ["area", "double", "crit", "stun"], turret: ["summon", "double", "crit", "area"], armor: ["counter", "area", "stun", "double"], axe: ["area", "crit", "double", "stun"] } },
  genetic: { arms: ["dot", "area", "double", "summon", "stun", "crit"], picks: { cart: ["area", "stun", "double", "crit"], acid: ["dot", "double", "crit", "area"], plant: ["summon", "dot", "area", "double"], spore: ["area", "dot", "double", "stun"] } },
  sorcerer: { arms: ["cast", "summon", "area", "freeze", "dot", "double"], picks: { spirit: ["summon", "freeze", "cast", "double"], storm: ["area", "cast", "double", "summon"], field: ["dot", "area", "cast", "double"], bolt: ["double", "cast", "freeze", "area"] } },
  shadow_chaser: { arms: ["crit", "dot", "double", "area", "stun", "counter"], picks: { menace: ["crit", "dot", "double", "stun"], trick: ["area", "counter", "stun", "double"], copy: ["double", "area", "crit", "dot"], shot: ["double", "crit", "area", "stun"] } },
  minstrel: { arms: ["area", "double", "cast", "stun", "crit", "summon"], picks: { rain: ["area", "double", "cast", "crit"], echo: ["stun", "area", "cast", "double"], song: ["crit", "double", "cast", "area"], vulcan: ["double", "crit", "area", "summon"] } },
  kagerou: { arms: ["double", "crit", "area", "counter", "freeze", "summon"], picks: { huuma: ["area", "counter", "double", "crit"], kunai: ["double", "area", "crit", "freeze"], shadow: ["crit", "summon", "double", "counter"], magic: ["freeze", "double", "area", "summon"] } },
  rebellion: { arms: ["crit", "double", "area", "stun", "dot", "counter"], picks: { dance: ["area", "double", "crit", "counter"], hunt: ["crit", "stun", "double", "area"], blast: ["area", "dot", "stun", "double"], chain: ["double", "crit", "area", "stun"] } },
  star_emperor: { arms: ["area", "crit", "double", "stun", "counter", "cast"], picks: { sun: ["area", "counter", "double", "crit"], moon: ["crit", "double", "stun", "area"], star: ["area", "stun", "cast", "double"], lunar: ["double", "crit", "area", "stun"] } },
  soul_reaper: { arms: ["summon", "dot", "area", "cast", "double", "crit"], picks: { esper: ["area", "summon", "double", "cast"], curse: ["dot", "area", "double", "summon"], reap: ["crit", "dot", "double", "cast"], arrow: ["double", "summon", "cast", "area"] } },
  super_novice: { arms: ["double", "area", "crit", "cast", "counter", "summon"], picks: { blade: ["crit", "double", "counter", "area"], spell: ["area", "cast", "double", "summon"], tools: ["area", "double", "crit", "summon"], magnum: ["area", "counter", "double", "crit"] } },
});
export const hasWheel = id => Object.hasOwn(WHEELS, id);

const SIZE = 1110, MID = SIZE / 2, STEPS = [["1", 158], ["2", 204], ["a", 256], ["3", 306], ["b", 356], ["4", 404], ["k", 458]];
/** 天賦星盤每顆星的好處一律放大這麼多倍，代價不變；說明讀同一份數字。 */
export const STAR_BOOST = 1.5;
const graphs = new Map();
export function wheelGraph(id) {
  if (!hasWheel(id)) return null;
  if (graphs.has(id)) return graphs.get(id);
  const { arms } = WHEELS[id], nodes = new Map(), links = new Map(), edges = [];
  const add = node => { nodes.set(node.id, Object.freeze(node)); links.set(node.id, []); };
  const join = (a, b) => { edges.push([a, b]); links.get(a).push(b); links.get(b).push(a); };
  const at = (turn, r) => ({ x: Math.round(MID + Math.sin(turn) * r), y: Math.round(MID - Math.cos(turn) * r) });
  add({ id: "start", type: "start", x: MID, y: MID });
  coresFor(id).forEach((key, i, all) => { const { color, zh, en } = CORES[key]; add({ id: `core.${key}`, type: "core", core: key, color, zh, en, ...at((i + .5) / all.length * Math.PI * 2, 98) }); join("start", `core.${key}`); });
  arms.forEach((tag, i) => {
    const { color, small, zh, en, a, b, k } = STYLES[tag], turn = i / arms.length * Math.PI * 2, rows = { a, b, k };
    let last = "start";
    STEPS.forEach(([key, r], n) => {
      const row = rows[key], bend = turn + (n % 2 ? .07 : -.07) * (key === "k" ? 0 : 1);
      add({ id: `${tag}.${key}`, type: key === "k" ? "key" : row ? "big" : "mote", tag, color, zh: row?.zh ?? zh, en: row?.en ?? en, gain: boosted(row ?? { stats: small[(Number(key) - 1) % small.length], fx: {} }, STAR_BOOST), ...at(bend, r) });
      join(last, `${tag}.${key}`);
      last = `${tag}.${key}`;
    });
  });
  // 大點之間有一圈連著，不必回到中央就能換分支。
  arms.forEach((tag, i) => join(`${tag}.a`, `${arms[(i + 1) % arms.length]}.a`));
  const graph = { id, wheel: true, data: TREES[id], arms, nodes, links, edges, bands: [], width: SIZE, height: SIZE };
  graphs.set(id, graph);
  return graph;
}
/** 推薦點法：依流派的順序把分支一條一條走完，點數用完為止。 */
export function wheelNodes(id, path, level) {
  const { picks, arms } = WHEELS[id], order = picks[path] ?? arms, out = [];
  for (const tag of order) for (const [key] of STEPS) if (out.length < pointsAt(level)) out.push(`${tag}.${key}`);
  return out;
}
/** 目前點最多的分支，由多到少。 */
export const wheelArms = ({ graph, owned }) => graph.arms.map(tag => [tag, [...owned].filter(id => id.startsWith(`${tag}.`)).length]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
/** 點亮的星星給的每一格。 */
export const wheelGains = ({ graph, owned }) => [...owned].filter(id => !coreKey(id)).map(id => graph.nodes.get(id).gain).filter(Boolean);

/** 招式組合：[[技能, 終點或 null]…] 換成職業星盤的星星，點滿三顆小星。沒自己選過就是流派推薦的那一組。 */
export const kitNodes = kit => kit.flatMap(([skill, end]) => [skill, `${skill}.1`, `${skill}.2`, `${skill}.3`, ...end ? [`${skill}.${end}`] : []]);
/** 帶幾招進場。 */
export const KIT_SIZE = SKILL_LIMIT;
const kits = new Map();
/** 流派推薦的組合：那條的招先放，空格補上同職業會造成傷害的招（高階的先），打法挑不必靠別招的那一種。 */
export function pathKit(id, key) {
  const { routes, skills } = TREES[id], route = routes.find(r => r.key === key) ?? routes[0], at = `${id} ${route.key}`;
  if (!kits.has(at)) {
    const kit = route.targets.map(target => { const [, skill, end] = target.match(/^(.*)\.(\w)$/); return [skill, end === "b" ? "b" : "a"]; }), has = other => kit.some(row => row[0] === other);
    const spare = skills.filter(row => row[3].includes("d") && !has(row[2])).sort((a, b) => b[1] - a[1]);
    for (const row of spare.slice(0, KIT_SIZE - kit.length)) kit.push([row[2], ["a", "b"].find((end, i) => !row[4 + i].slice(2).some(rule => skillsInRule(rule).some(other => other !== row[2] && !has(other)))) ?? "a"]);
    kits.set(at, kit);
  }
  return kits.get(at).map(row => [...row]);
}
/** 存檔裡的 "技能.終點" 和 [技能, 終點] 互換。 */
export const packKit = kit => kit.map(([skill, end]) => `${skill}.${end}`);
export const unpackKit = (id, list) => Array.isArray(list) ? cleanKit(id, list.filter(row => typeof row === "string").map(row => [row.slice(0, -2), row.slice(-1)])).filter(row => row[1]).slice(0, KIT_SIZE) : [];
/** 存檔或別人給的組合只留下真的有的招。 */
export const cleanKit = (id, kit) => { const known = new Set(TREES[id].skills.map(row => row[2])), seen = new Set(); return (Array.isArray(kit) ? kit : []).filter(row => Array.isArray(row) && known.has(row[0]) && !seen.has(row[0]) && seen.add(row[0])).map(([skill, end]) => [skill, end === "a" || end === "b" ? end : null]); };
