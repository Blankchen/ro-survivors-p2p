// 一張大星盤：215 顆星，從一轉用到三轉，轉職不重來。六個職業區、十二個主題，內圈一轉、中圈二轉、外圈三轉。
// 存在 character.board = { v: 1, nodes: [星星代號…], path: 推薦路線, kit: 自己選的招, start: 超級初心者選的起點, jewels: { 插槽: 珠寶 } }。
// 每次讀取都重新檢查點數與連線，改壞或改版刪掉的星星會自動退點。純資料與計算，不碰畫面、不匯入主程式。
//   <職業>            起點，免費
//   <主題>.<n>        小點 1～10；A、B、C 是大點（一、二、三轉各一），K 是基石
//   in.<n>、out.<n>   主題之間的通用小點；gem.<區>.<圈> 珠寶插槽；edge.<區> 兩個職業中間的基石；arrow.1、arrow.2 箭術基石
import { CORES } from "../tree/cores.js";
import { boosted, part, STYLES } from "../tree/styles.js";
import { TREES } from "../tree/data.js";
import { pathKit, WHEELS } from "../tree/wheel.js";

export const JOBS = Object.freeze(["swordsman", "merchant", "thief", "archer", "mage", "acolyte"]);
const GUESTS = [[5, "taekwon"], [3, "ninja"], [2, "gunslinger"]];
export const START_NAMES = Object.freeze({ swordsman: ["劍士", "Swordsman"], merchant: ["商人", "Merchant"], thief: ["盜賊", "Thief"], archer: ["弓箭手", "Archer"], mage: ["法師", "Mage"], acolyte: ["服事", "Acolyte"], taekwon: ["跆拳", "Taekwon"], ninja: ["忍者", "Ninja"], gunslinger: ["槍手", "Gunslinger"] });
/** 每條職業路線（用三轉代號）從哪裡出發。超級初心者自己選。 */
export const STARTS = Object.freeze({ rune_knight: "swordsman", royal_guard: "swordsman", mechanic: "merchant", genetic: "merchant", guillotine_cross: "thief", shadow_chaser: "thief", ranger: "archer", minstrel: "archer",
  warlock: "mage", sorcerer: "mage", arch_bishop: "acolyte", sura: "acolyte", star_emperor: "taekwon", soul_reaper: "taekwon", kagerou: "ninja", rebellion: "gunslinger", super_novice: null });

const big = (zh, en, stats, fx = {}) => Object.freeze({ zh, en, ...part(stats, fx) });
const old = (tag, key, x) => { const row = STYLES[tag][key]; return Object.freeze({ zh: row.zh, en: row.en, ...boosted(row, x) }); };
/** 十二個主題，順時針。small 輪流給；A、B、C 大點；K 基石（好處與代價都在裡面）。 */
export const THEMES = Object.freeze({
  counter: { small: [{ maxHpPct: .05 }, { damageMult: .04 }, { damageReduction: .015 }], A: old("counter", "a", 1.5), B: old("counter", "b", 1.5), C: big("不屈", "Unbent", { maxHpPct: .1 }, { brace: .3 }), K: old("counter", "k", 1.5) },
  stun: { small: [{ stunChance: .02 }, { damageMult: .04 }], A: old("stun", "a", 1.3), B: old("stun", "b", 1.5), C: big("橫掃千軍", "Sweeping Force", { areaMult: .12 }, { sweep: .8 }), K: old("stun", "k", 1.2) },
  area: { small: [{ areaMult: .035 }, { damageMult: .04 }], A: old("area", "a", 1.3), B: old("area", "b", 1.6), C: big("擊殺爆炸", "Detonate", {}, { killBurst: .12 }), K: old("area", "k", 1.3) },
  summon: { small: [{ damageMult: .04 }, { haste: .025 }], A: old("summon", "a", 1.5), B: old("summon", "b", 1.5), C: big("得力夥伴", "Good Company", {}, { ally: .25, spirit: 1 }), K: big("亡靈大軍", "Army of the Dead", {}, { spirit: 6, power: -.05, spiritGuard: 10 }) },
  dot: { small: [{ dotDmg: .06 }, { damageMult: .04 }], A: old("dot", "a", 1.5), B: old("dot", "b", 1.5), C: big("撕裂傷口", "Lacerate", {}, { rot: .12, rotHurt: .08 }), K: old("dot", "k", 1.2) },
  crit: { small: [{ critChance: .025 }, { critMult: .08 }, { damageMult: .04 }], A: old("crit", "a", 1.5), B: old("crit", "b", 1.5), C: big("處決", "Execution", { critMult: .15 }, { cull: .6 }), K: big("一擊必殺", "One Strike", { critMult: 1 }, { critOnly: .2, critMend: .015 }) },
  double: { small: [{ doubleChance: .025 }, { damageMult: .04 }], A: old("double", "a", 1.4), B: old("double", "b", 1.4), C: big("連鎖", "Chain", {}, { bounce: .3 }), K: old("double", "k", 1.2) },
  range: { zh: "距離", en: "Range", color: "#5fd9b5", icon: "arrow_repel", small: [{ damageMult: .04 }, { pierceChance: .04 }, { speedMult: .02 }],
    A: big("遠射", "Long Shot", {}, { far: .2 }), B: big("獵人印記", "Hunter's Mark", {}, { mark: .15 }), C: big("貫通", "Piercing", { pierceChance: .25, damageMult: .08 }), K: big("狙擊距離", "Sniper", {}, { snipe: .45 }) },
  freeze: { small: [{ damageMult: .04 }, { damageReduction: .015 }, { maxHpPct: .04 }], A: old("freeze", "a", 1.3), B: old("freeze", "b", 1.5), C: big("擴大範圍", "Wide", { areaMult: .3 }), K: old("freeze", "k", 1.2) },
  cast: { small: [{ castHaste: .04, haste: .02 }, { damageMult: .04 }], A: old("cast", "a", 1.4), B: old("cast", "b", 1.5), C: big("乘勝追擊", "Momentum", { haste: .06 }, { refresh: 2 }), K: old("cast", "k", 1.2) },
  buff: { zh: "增益", en: "Blessing", color: "#ffc2dc", icon: "blessing", small: [{ damageMult: .04 }, { haste: .025 }],
    A: big("蓄能", "Charge", { haste: .05 }, { charge: .3 }), B: big("專精一業", "Specialist", {}, { special: .5 }), C: big("順手一擊", "Free Shot", {}, { free: .2 }), K: big("安可", "Encore", {}, { encore: .22, slow: .06 }) },
  heal: { zh: "治療", en: "Healing", color: "#fff0a8", icon: "heal", small: [{ maxHpPct: .05 }, { damageMult: .04 }, { damageReduction: .015 }],
    A: big("祝禱", "Grace", { maxHpPct: .1, damageReduction: .04 }, { grace: .35 }), B: big("生命偷取", "Life Leech", {}, { drain: .03 }), C: big("聖域", "Hallowed Ground", {}, { hallow: .25 }), K: big("聖光滿溢", "Overflowing Light", {}, { overflow: .6, power: -.05 }) },
});
export const THEME_IDS = Object.freeze(Object.keys(THEMES));
export const themeOf = id => ({ ...STYLES[id], ...THEMES[id] });
/** 兩個職業中間的基石，順序是 劍商、商盜、盜弓、弓法、法服、服劍。內容是 ../tree/cores.js 的核心星。 */
export const EDGES = Object.freeze(["giant", "chaos", "glass", "phantom", "still", "blood"]);
const ARROW_KEYS = ["conduit", "trio"], PLAIN = part({ damageMult: .03, maxHpPct: .02 });
/** 通用小點的樣子。 */
export const PLAIN_COLOR = "#c9d6f5";

const LANE = Math.PI / 6, R = { 1: 112, 2: 140, 3: 168, A: 202, 4: 238, 5: 264, 6: 290, 7: 316, B: 350, 8: 388, 9: 414, 10: 440, C: 472, K: 512 };
export const RADIUS = 600;
let made;
/** 整張圖：nodes 有座標、圈數（ring 1～3＝一轉～三轉）與內容。 */
export function boardGraph() {
  if (made) return made;
  const nodes = new Map(), links = new Map(), edges = [];
  const add = (id, type, ring, turn, r, more = {}) => { nodes.set(id, Object.freeze({ id, type, ring, x: Math.round((RADIUS + Math.sin(turn) * r) * 10) / 10, y: Math.round((RADIUS - Math.cos(turn) * r) * 10) / 10, ...more })); links.set(id, []); };
  const join = (a, b) => { edges.push([a, b]); links.get(a).push(b); links.get(b).push(a); };
  JOBS.forEach((id, j) => add(id, "start", 1, (j * 2 + .5) * LANE, 62));
  THEME_IDS.forEach((id, i) => {
    const theme = themeOf(id), { color } = theme; let last = JOBS[i >> 1], n = 0;
    for (const k of [1, 2, 3, "A", 4, 5, 6, 7, "B", 8, 9, 10, "C", "K"]) {
      const type = k === "K" ? "key" : typeof k === "string" ? "big" : "small", ring = R[k] <= R.A ? 1 : R[k] <= R.B ? 2 : 3, at = `${id}.${k}`;
      add(at, type, ring, i * LANE + (type === "small" ? (k % 2 ? .035 : -.035) : 0), R[k], { theme: id, color, zh: type === "small" ? theme.zh : theme[k].zh, en: type === "small" ? theme.en : theme[k].en, gain: type === "small" ? part(theme.small[n++ % theme.small.length]) : part(theme[k].stats, theme[k].fx) });
      join(last, at); last = at;
    }
  });
  THEME_IDS.forEach((id, i) => {
    const next = THEME_IDS[(i + 1) % 12], mid = (i + .5) * LANE, j = i >> 1, plain = { color: PLAIN_COLOR, zh: "通用", en: "Common", gain: PLAIN };
    add(`in.${i}`, "small", 1, mid, R.A, plain); join(`${id}.A`, `in.${i}`); join(`in.${i}`, `${next}.A`);
    if (i % 2 === 0) for (const [ring, k] of [[2, "B"], [3, "C"]]) { add(`gem.${j}.${ring}`, "gem", ring, mid, R[k], { color: "#ffffff", zh: "珠寶插槽", en: "Jewel socket" }); join(`${id}.${k}`, `gem.${j}.${ring}`); join(`gem.${j}.${ring}`, `${next}.${k}`); }
    else {
      const core = EDGES[j], { color, zh, en } = CORES[core];
      add(`out.${j}`, "small", 2, mid, R.B, plain); join(`${id}.B`, `out.${j}`); join(`out.${j}`, `${next}.B`);
      add(`edge.${j}`, "key", 2, mid, R.B - 52, { core, color, zh, en }); join(`out.${j}`, `edge.${j}`);
    }
  });
  ARROW_KEYS.forEach((core, i) => { const { color, zh, en, jobs } = CORES[core]; add(`arrow.${i + 1}`, "key", 3, (8.32 + i * .36) * LANE, 520, { core, color, zh, en, jobs }); join("gem.4.3", `arrow.${i + 1}`); });
  for (const [j, id] of GUESTS) { add(id, "start", 1, (j * 2 + 1.5) * LANE, 132); join(id, `in.${j * 2 + 1}`); }
  return made = { board: true, nodes, links, edges, width: RADIUS * 2, height: RADIUS * 2 };
}

// ───── 點數 ─────
export const CAPS = Object.freeze({ 1: 12, 2: 32, 3: 50 }), LEVELS = Object.freeze({ 1: 50, 2: 100, 3: 70 }), KEY_LIMIT = Object.freeze({ 1: 0, 2: 1, 3: 3 }), GEM_LIMIT = 3;
/** 決鬥時大家的星盤一樣大：固定 32 點，只到二轉那一圈，不能點基石。 */
export const DUEL = Object.freeze({ tier: 2, level: 100, keys: 0 });
const FROM = { 1: 1, 2: 12, 3: 32 };
/** tier 是幾轉，level 是那一轉的職業等級。一轉 1 級先給 1 點。 */
export const pointsAt = (tier, level) => FROM[tier] + Math.floor(Math.max(0, Math.min(LEVELS[tier], level)) * (CAPS[tier] - FROM[tier]) / LEVELS[tier]);
/** 再升幾級多 1 點；這一轉已經拿滿是 0。 */
export function nextPoint(tier, level) { const now = pointsAt(tier, level); for (let up = 1; level + up <= LEVELS[tier]; up++) if (pointsAt(tier, level + up) > now) return up; return 0; }

// ───── 配點規則 ─────
const isStart = id => boardGraph().nodes.get(id)?.type === "start";
const countOf = (owned, type) => { const { nodes } = boardGraph(); let n = 0; for (const id of owned) if (nodes.get(id).type === type) n++; return n; };
/** 這顆現在能不能放進來（不看點數與連線）：null 可以，否則是原因。 */
function barred({ owned, tier, job, start, keys = KEY_LIMIT[tier] }, id) {
  const node = boardGraph().nodes.get(id);
  if (node.type === "start") return id === start ? null : "start";
  if (node.ring > tier) return "ring";
  if (node.jobs && !node.jobs.includes(job)) return "job";
  if (node.type === "key" && !owned.has(id)) { if (countOf(owned, "key") >= keys) return "keys"; if (ARROW_KEYS.includes(node.core) && [...owned].some(at => at !== id && ARROW_KEYS.includes(boardGraph().nodes.get(at).core))) return "clash"; }
  return null;
}
export const startFor = (job, chosen) => STARTS[job] ?? (JOBS.includes(chosen) ? chosen : JOBS[0]);
/** 產生狀態：只留下從起點連得到、點數夠、沒超過上限的星星。順序照存檔的點法，點數變少時從後面退。 */
export function boardState({ job, tier, level, nodes, start: chosen, path, keys }) {
  const graph = boardGraph(), points = pointsAt(tier, level), start = startFor(job, chosen), state = { graph, job, tier, level, start, points, path, keys, owned: new Set([start]) }, { owned } = state;
  const want = [...new Set(Array.isArray(nodes) ? nodes : [])].filter(id => typeof id === "string" && graph.nodes.has(id) && !isStart(id));
  for (let moved = true; moved && owned.size <= points;) {
    moved = false;
    for (const id of want) if (owned.size <= points && !owned.has(id) && graph.links.get(id).some(n => owned.has(n)) && !barred(state, id)) { owned.add(id); moved = true; }
  }
  state.spent = owned.size - 1; state.left = points - state.spent;
  return state;
}
/** 走到這一點還要點哪些星（含自己），走最短的路；已經有了或走不到是 null。基石不當作路。 */
export function boardPath(state, target) {
  const { graph, owned } = state;
  if (owned.has(target) || !graph.nodes.has(target) || barred(state, target)) return null;
  const from = new Map([...owned].map(id => [id, null])), queue = [...owned];
  for (const id of queue) for (const next of graph.links.get(id)) {
    if (from.has(next) || barred(state, next) || graph.nodes.get(next).type === "key" && next !== target) continue;
    from.set(next, id);
    if (next !== target) { queue.push(next); continue; }
    const path = [];
    for (let at = target; !owned.has(at); at = from.get(at)) path.unshift(at);
    return path;
  }
  return null;
}
/** 不能點的原因：owned、start、ring（要先轉職）、job、keys（基石滿了）、clash、points；null 可以。 */
export function boardBlocked(state, target) {
  if (state.owned.has(target)) return "owned";
  const why = barred(state, target);
  if (why) return why;
  const path = boardPath(state, target);
  return !path ? "far" : path.length > state.left ? "points" : null;
}
const list = ({ owned, start }) => [...owned].filter(id => id !== start);
export const boardTake = (state, target) => [...list(state), ...boardPath(state, target) ?? []];
/** 退掉這一點時會一起退掉的星（含自己）。 */
export function boardDrop({ graph, owned, start }, target) {
  if (!owned.has(target) || target === start) return [];
  const kept = new Set([start]), queue = [start];
  for (const id of queue) for (const next of graph.links.get(id)) if (next !== target && owned.has(next) && !kept.has(next)) { kept.add(next); queue.push(next); }
  return [...owned].filter(id => !kept.has(id));
}
export const boardList = list;

// ───── 推薦路線 ─────
/** 每條推薦路線看重的主題（重要的在前面）；沿用各流派原本的順序，再加上三個新主題。 */
const EXTRA = { ranger: ["range"], minstrel: ["range", "buff"], rebellion: ["range"], arch_bishop: ["heal", "buff"], sura: ["buff"], royal_guard: ["heal"], warlock: ["buff"], sorcerer: ["buff"], rune_knight: ["heal"], super_novice: [] };
const WEIGHT = [1, .8, .6, .4], WORTH = { small: 1, big: 3.4, key: 5, gem: 1.6 };
const plans = new Map();
/** 路線的完整點法，前 12 顆是一轉、前 32 顆是二轉、50 顆是三轉；每一段都先拿那一轉最值得的。 */
export function boardRoute(job, key, chosen) {
  const { picks, arms } = WHEELS[job], order = picks[key] ?? arms, start = startFor(job, chosen ?? bestStart(order)), at = `${job} ${key} ${start}`;
  if (plans.has(at)) return plans.get(at);
  // 沒帶增益招式的路線，蓄能沒有用，不推薦。
  const graph = boardGraph(), aids = pathKit(job, key).some(([id]) => !TREES[job].skills.find(row => row[2] === id)[3].includes("d"));
  const weight = id => { const node = graph.nodes.get(id); if (!node.theme) return .75; if (node.gain.fx?.charge && !aids) return .12; const i = order.indexOf(node.theme); return i >= 0 ? WEIGHT[i] ?? .3 : (EXTRA[job] ?? []).includes(node.theme) ? .5 : .12; };
  let nodes = [];
  for (const tier of [1, 2, 3]) for (;;) {
    const state = boardState({ job, tier, level: LEVELS[tier], nodes, start });
    if (!state.left) break;
    let best = null;
    for (const node of graph.nodes.values()) {
      // 主題的基石只拿最看重的兩個；兩個職業中間的基石代價太大，留給玩家自己決定。
      if (node.type === "start" || node.type === "key" && (node.core || order.indexOf(node.theme) > 1 || order.indexOf(node.theme) < 0)) continue;
      const path = boardPath(state, node.id);
      if (!path || path.length > state.left) continue;
      const worth = path.reduce((sum, id) => sum + weight(id) * WORTH[graph.nodes.get(id).type], 0) / path.length;
      if (!best || worth > best.worth + 1e-9) best = { path, worth };
    }
    if (!best) break;
    nodes = [...nodes, ...best.path];
  }
  plans.set(at, Object.freeze(nodes));
  return plans.get(at);
}
/** 超級初心者沒選過起點時，從最看重的主題那一區出發。 */
const bestStart = order => JOBS[THEME_IDS.indexOf(order[0]) >> 1];

// ───── 效果 ─────
export const boardCores = owned => [...owned].map(id => boardGraph().nodes.get(id)?.core).filter(Boolean);
/** 目前點最多的主題，由多到少。 */
export const boardThemes = ({ graph, owned }) => { const sum = {}; for (const id of owned) { const { theme } = graph.nodes.get(id); if (theme) sum[theme] = (sum[theme] ?? 0) + 1; } return Object.entries(sum).sort((a, b) => b[1] - a[1]); };
/** 珠寶影響同一區、同一圈的星。 */
export const gemArea = id => { const [, j, ring] = id.split("."), themes = THEME_IDS.slice(j * 2, j * 2 + 2); return [...boardGraph().nodes.values()].filter(n => n.ring === Number(ring) && themes.includes(n.theme)); };
