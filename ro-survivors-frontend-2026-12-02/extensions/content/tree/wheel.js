// 天賦星盤（施法風格）：起點在正中央，外面一圈核心星，再往外六條風格分支。只決定怎麼打，不決定帶哪些招——招式在場內升級時選。
// 存在 character.thirdJob.tree.style = { nodes: [星星代號…], path: 愛用的流派 }；原本的職業星盤 tree.nodes 原封不動留著，tree.classic === true 時換回去用。
// 星星的格式和 chart.js 一樣，所以走路、花費、退點都共用那邊的規則。純資料與計算，不碰畫面。
import { CORES, coreKey } from "./cores.js";
import { TREES, pointsAt } from "./data.js";
import { STYLES } from "./styles.js";

/** 用這張星盤的職業：六條分支，以及每條流派建議先點哪幾條。 */
export const WHEELS = Object.freeze({
  guillotine_cross: { arms: ["crit", "stun", "counter", "area", "dot", "double"], picks: { blade: ["area", "counter", "crit", "double"], execute: ["crit", "stun", "double", "area"], venom: ["dot", "area", "double", "counter"], soul: ["crit", "double", "stun", "area"] } },
  warlock: { arms: ["cast", "double", "area", "dot", "freeze", "counter"], picks: { comet: ["area", "cast", "double", "dot"], sphere: ["double", "cast", "area", "dot"], frost: ["freeze", "counter", "area", "double"], thunder: ["double", "area", "cast", "dot"] } },
});
export const hasWheel = id => Object.hasOwn(WHEELS, id);

const SIZE = 1110, MID = SIZE / 2, STEPS = [["1", 158], ["2", 204], ["a", 256], ["3", 306], ["b", 356], ["4", 404], ["k", 458]];
const graphs = new Map();
export function wheelGraph(id) {
  if (!hasWheel(id)) return null;
  if (graphs.has(id)) return graphs.get(id);
  const { arms } = WHEELS[id], nodes = new Map(), links = new Map(), edges = [];
  const add = node => { nodes.set(node.id, Object.freeze(node)); links.set(node.id, []); };
  const join = (a, b) => { edges.push([a, b]); links.get(a).push(b); links.get(b).push(a); };
  const at = (turn, r) => ({ x: Math.round(MID + Math.sin(turn) * r), y: Math.round(MID - Math.cos(turn) * r) });
  add({ id: "start", type: "start", x: MID, y: MID });
  Object.entries(CORES).forEach(([key, { color, zh, en }], i, all) => { add({ id: `core.${key}`, type: "core", core: key, color, zh, en, ...at((i + .5) / all.length * Math.PI * 2, 98) }); join("start", `core.${key}`); });
  arms.forEach((tag, i) => {
    const { color, small, zh, en, a, b, k } = STYLES[tag], turn = i / arms.length * Math.PI * 2, rows = { a, b, k };
    let last = "start";
    STEPS.forEach(([key, r], n) => {
      const row = rows[key], bend = turn + (n % 2 ? .07 : -.07) * (key === "k" ? 0 : 1);
      add({ id: `${tag}.${key}`, type: key === "k" ? "key" : row ? "big" : "mote", tag, color, zh: row?.zh ?? zh, en: row?.en ?? en, gain: row ?? { stats: small[(Number(key) - 1) % small.length], fx: {} }, ...at(bend, r) });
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

/** 招式組合：[[技能, 終點或 null]…] 換成職業星盤的星星，點滿三顆小星。沒有場內升級的模式與說明都用流派的四招。 */
export const kitNodes = kit => kit.flatMap(([skill, end]) => [skill, `${skill}.1`, `${skill}.2`, `${skill}.3`, ...end ? [`${skill}.${end}`] : []]);
export const pathKit = (id, key) => (TREES[id].routes.find(r => r.key === key) ?? TREES[id].routes[0]).targets.map(target => { const [, skill, end] = target.match(/^(.*)\.(\w)$/); return [skill, /[ab]/.test(end) ? end : null]; });
/** 存檔或別人給的組合只留下真的有的招。 */
export const cleanKit = (id, kit) => { const known = new Set(TREES[id].skills.map(row => row[2])), seen = new Set(); return (Array.isArray(kit) ? kit : []).filter(row => Array.isArray(row) && known.has(row[0]) && !seen.has(row[0]) && seen.add(row[0])).map(([skill, end]) => [skill, end === "a" || end === "b" ? end : null]); };
