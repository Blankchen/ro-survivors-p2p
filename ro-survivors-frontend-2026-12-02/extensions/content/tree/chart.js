// 職業星盤的圖與配點規則。不碰畫面、不匯入主程式，單元測試可以直接載入。
//
// 存在 character.thirdJob.tree = { v: 1, on, nodes: [星星代號…] }。每次讀取都重新檢查點數與連線，改壞或改版刪掉的星星會自動退點。
//   start            起點，免費
//   p.<路線>.<n>      路徑點，往下走到二轉、三轉
//   core.<代號>       起點兩旁的核心星，不花點數、最多兩顆（cores.js）
//   <技能>            技能星，點亮才會用；<技能>.1～.3 小星；<技能>.a、<技能>.b 兩個終點只能選一個
import { TREES, SKILL_LIMIT, pointsAt, hasTree } from "./data.js";
import { ARROWS, CORES, coreBlocked, coresFor, coresIn, coreKey, isArrowCore } from "./cores.js";

const LANE = 340, ROW = 214, HEAD = 74, TOP = 132;
/** 右半邊的技能，座標相對於路徑點；左半邊鏡射。 */
const SHAPE = { skill: [62, 0], 1: [112, 22], 2: [134, 62], 3: [112, 100], a: [54, 108], b: [104, 150] };

const graphs = new Map();
export function treeGraph(id) {
  if (!hasTree(id)) return null;
  if (graphs.has(id)) return graphs.get(id);
  const data = TREES[id], nodes = new Map(), links = new Map(), edges = [], bands = [];
  const add = node => { nodes.set(node.id, Object.freeze(node)); links.set(node.id, []); };
  const join = (a, b) => { edges.push([a, b]); links.get(a).push(b); links.get(b).push(a); };
  const width = LANE * data.lanes.length;
  add({ id: "start", type: "start", x: width / 2, y: 52 });
  coresFor(id, true).forEach((key, i) => { const { color, zh, en } = CORES[key]; add({ id: `core.${key}`, type: "core", core: key, color, zh, en, x: width / 2 + (i % 2 ? 1 : -1) * (112 * Math.floor(i / 2 + 1)), y: 46 }); join("start", `core.${key}`); });
  const last = data.lanes.map(() => "start"), step = data.lanes.map(() => 0);
  let top = TOP;
  data.tiers.forEach((name, t) => {
    const lists = data.lanes.map(([lane]) => data.skills.filter(row => row[0] === lane && row[1] === t + 1));
    const rows = Math.max(...lists.map(list => Math.ceil(list.length / 2))), height = HEAD + rows * ROW;
    bands.push({ tier: t + 1, name, y: top - 24, height });
    data.lanes.forEach(([lane, , , color, stats], l) => {
      const own = Math.ceil(lists[l].length / 2), cx = LANE * (l + .5);
      for (let r = 0; r < own; r++) {
        // 技能比較少的路線把間距拉開，三條路線才會一起進到下一階。
        const y = top + HEAD + (own === rows ? r : (r + .5) * rows / own - .5) * ROW, path = `p.${lane}.${step[l] + 1}`;
        add({ id: path, type: "path", lane, tier: t + 1, color, stats: { damageMult: .05, ...stats[step[l] % stats.length] }, x: cx, y });
        join(last[l], path);
        lists[l].slice(r * 2, r * 2 + 2).forEach(([, tier, skill, small, a, b], side) => {
          const at = key => ({ x: cx + SHAPE[key][0] * (side ? 1 : -1), y: y + SHAPE[key][1], lane, tier, color, skill });
          add({ id: skill, type: "skill", ...at("skill") });
          join(path, skill);
          [...small].forEach((kind, i) => { add({ id: `${skill}.${i + 1}`, type: "small", kind, ...at(i + 1) }); join(i ? `${skill}.${i}` : skill, `${skill}.${i + 1}`); });
          [["a", a], ["b", b]].forEach(([key, [zh, en, ...rules]]) => { add({ id: `${skill}.${key}`, type: "end", end: key, zh, en, rules, ...at(key) }); join(`${skill}.3`, `${skill}.${key}`); });
        });
        last[l] = path; step[l]++;
      }
    });
    // 每一階走完可以換到隔壁的路線。
    for (let l = 1; l < last.length; l++) join(last[l - 1], last[l]);
    top += height;
  });
  const graph = { id, data, nodes, links, edges, bands, width, height: top };
  graphs.set(id, graph);
  return graph;
}
export const twin = node => node.type === "end" ? `${node.skill}.${node.end === "a" ? "b" : "a"}` : null;

const count = (graph, owned) => [...owned].filter(id => graph.nodes.get(id).type === "skill").length;
/** 已經花掉的點數；核心星不算。 */
const spentOn = owned => owned.size - 1 - coresIn(owned).length;
/** 走到這裡會不會超過能帶的招數，或同時踩到兩個終點。 */
const room = (graph, owned, id) => { const node = graph.nodes.get(id); return !(node.type === "core" && coreBlocked(owned, node.core)) && !(node.type === "skill" && count(graph, owned) >= SKILL_LIMIT) && !(node.type === "end" && owned.has(twin(node))); };

/** 只留下從起點連得到、點數夠、沒超過上限的星星。 */
export function cleanNodes(graph, saved, points) {
  const owned = new Set(["start"]), want = [...new Set(Array.isArray(saved) ? saved : [])].filter(id => typeof id === "string" && id !== "start" && graph.nodes.has(id));
  for (const id of want) if (coreKey(id) && room(graph, owned, id)) owned.add(id);
  for (let moved = true; moved && spentOn(owned) < points;) {
    moved = false;
    for (const id of want) {
      if (spentOn(owned) >= points) break;
      if (owned.has(id) || !graph.links.get(id).some(n => owned.has(n)) || !room(graph, owned, id)) continue;
      owned.add(id);
      moved = true;
    }
  }
  return owned;
}

/** state：{ graph, owned, points, left }，由 jobs/state.js 的 treeState 產生。 */
export const makeState = (id, level, saved, graph = treeGraph(id)) => {
  const points = pointsAt(level), owned = cleanNodes(graph, saved, points);
  return { graph, owned, points, spent: spentOn(owned), left: points - spentOn(owned) };
};

/** 走到這一點還要點哪些星星（含自己），已經有了回傳 null。技能星底下是死巷，所以只會沿著路徑點走。 */
export function route({ graph, owned }, target) {
  if (owned.has(target) || !graph.nodes.has(target)) return null;
  const from = new Map([...owned].map(id => [id, null])), queue = [...owned];
  while (queue.length) {
    const id = queue.shift();
    for (const next of graph.links.get(id)) {
      if (from.has(next)) continue;
      from.set(next, id);
      if (next !== target) { queue.push(next); continue; }
      const path = [];
      for (let at = target; !owned.has(at); at = from.get(at)) path.unshift(at);
      return path;
    }
  }
  return null;
}
/** 要花幾點；換成另一個終點不花點。 */
export const cost = (state, target) => { const path = route(state, target); return path && !coreKey(target) ? path.length - (state.owned.has(twin(state.graph.nodes.get(target))) ? 1 : 0) : 0; };
/** 不能點的原因：null 表示可以。 */
export function blocked(state, target) {
  const path = route(state, target);
  if (!path) return "owned";
  if (coreKey(target)) return coreBlocked(state.owned, coreKey(target));
  if (path.some(id => state.graph.nodes.get(id).type === "skill") && count(state.graph, state.owned) >= SKILL_LIMIT) return "skills";
  return cost(state, target) > state.left ? "points" : null;
}
export function taken(state, target) {
  const other = twin(state.graph.nodes.get(target));
  return [...state.owned, ...route(state, target)].filter(id => id !== "start" && id !== other);
}
/** 退掉這一點時會一起退掉的星星（含自己）。 */
export function dropped({ graph, owned }, target) {
  if (!owned.has(target) || target === "start") return [];
  const kept = new Set(["start"]), queue = ["start"];
  while (queue.length) for (const next of graph.links.get(queue.shift())) if (next !== target && owned.has(next) && !kept.has(next)) { kept.add(next); queue.push(next); }
  return [...owned].filter(id => !kept.has(id));
}

/** 推薦路線：先把主招走完，再點亮其他幾招（剛三轉就有好幾招可用），最後把它們走到終點。點數不夠就能走多遠走多遠。 */
export function routeNodes(id, key, level) {
  const plan = hasTree(id) && TREES[id].routes.find(r => r.key === key);
  if (!plan) return null;
  let nodes = [];
  const [first, ...rest] = plan.targets, go = target => {
    const state = makeState(id, level, nodes), path = route(state, target);
    if (path) nodes = [...nodes, ...path.slice(0, state.left)];
  };
  go(first);
  // 其餘的招先點亮離得近的，點數少的時候才有好幾招能用。
  for (let left = rest.map(id => id.replace(/\.\w$/, "")); left.length;) {
    const state = makeState(id, level, nodes), far = target => route(state, target)?.length ?? 0;
    left.sort((a, b) => far(a) - far(b)); go(left.shift());
  }
  rest.forEach(go);
  return nodes;
}
/** 點亮的技能，投入最多的排前面；第一個就是主力招式。 */
export function litSkills({ graph, owned }) {
  const depth = id => ["1", "2", "3", "a", "b"].filter(k => owned.has(`${id}.${k}`)).length;
  // 職業專屬的核心星只在天賦星盤有，這張圖上沒有它的位置。
  return [...owned].filter(id => graph.nodes.get(id)?.type === "skill").sort((a, b) => depth(b) - depth(a) || graph.nodes.get(b).tier - graph.nodes.get(a).tier);
}
/** 真的帶進場的技能：點了「獨奏」只帶投入最多的攻擊招式，點了箭術核心就以三種箭為主招。 */
export function battleSkills(state) {
  const lit = litSkills(state);
  if (isArrowCore(state.owned)) return [...lit.filter(id => ARROWS.includes(id)), ...lit.filter(id => !ARROWS.includes(id))];
  return state.owned.has("core.solo") && lit.length ? [lit.find(id => !isBuff(id)) ?? lit[0]] : lit;
}
/** 小星有「持續時間」又沒有傷害的是增益招式。 */
const isBuff = id => BUFFS.has(id);
const BUFFS = new Set(Object.values(TREES).flatMap(t => t.skills.filter(row => !/[da]/.test(row[3])).map(row => row[2])));
export const endOf = ({ owned }, skill) => owned.has(`${skill}.a`) ? "a" : owned.has(`${skill}.b`) ? "b" : null;
/** 目前走的是哪條推薦路線：天賦星盤看愛用的流派，舊星盤前兩個目標都點到了就算。 */
export const routeOf = state => state.wheel ? state.graph.data.routes.find(r => r.key === state.wheel.path) ?? null : state.graph.data.routes.find(r => r.targets.slice(0, 2).every(id => state.owned.has(id))) ?? null;

export { TREES, SKILL_LIMIT, hasTree };
