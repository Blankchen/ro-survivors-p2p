// 星盤：120 個節點的圖與配點規則。不碰畫面、不匯入主程式，單元測試可以直接載入。
//
// 存在角色的 starChart = { v, nodes: [節點 id…], main: 主修技能, cards: { 星位 id: 卡片 }, start, pin }。
// 每次讀取都重新檢查點數與連線，舊存檔、竄改或改版刪掉的節點會自動退點。
import { JEWELS, JEWEL_RANGE, jewelCount, jewelOf, jewelRank } from "./jewels.js";

export const MAX_POINTS = 30, LEVEL_POINTS = 22, BOSS_POINTS = 8, KEYSTONE_LIMIT = 2, SOCKET_LIMIT = 2;
export const THIRD_CAP = 70;

export const REGIONS = Object.freeze([
  { id: "swordsman", zh: "劍士", en: "Swordsman", hint: ["近身、硬扛", "melee and toughness"], color: "#c8553d" },
  { id: "acolyte", zh: "服事", en: "Acolyte", hint: ["治療、聖光、站樁", "healing and standing firm"], color: "#c99a2e" },
  { id: "mage", zh: "法師", en: "Mage", hint: ["屬性、詠唱", "elements and casting"], color: "#4b72c9" },
  { id: "thief", zh: "盜賊", en: "Thief", hint: ["暴擊、中毒", "criticals and poison"], color: "#7d55b5" },
  { id: "archer", zh: "弓箭手", en: "Archer", hint: ["距離、投射物", "range and projectiles"], color: "#3f8f55" },
  { id: "merchant", zh: "商人", en: "Merchant", hint: ["裝備、召喚", "gear and companions"], color: "#a8703a" },
]);
/** 沒有一轉起點的職業從兩區之間的橋出發。 */
const BRIDGE_START = { taekwon: 0, ninja: 2, gunslinger: 4 };

/** 小點：[來源, 作用, 每單位, 最多幾單位]。a1～a5 往第一個基石，b1～b5 往第二個。 */
const SMALL = {
  swordsman: { a: [["refine", "hp", .005, 10], ["armorRefine", "guard", .0005, 40], ["refine", "mainDmg", .004, 10], ["level", "hp", .005, 9], ["stars", "mainDmg", .0005, 60]],
    b: [["armorRefine", "armor", .05, 40], ["cards", "hp", .003, 20], ["armorRefine", "mainDmg", .0008, 40], ["sets", "guard", .005, 4], ["armorRefine", "dmg", .0005, 40]] },
  acolyte: { a: [["level", "heal", .01, 9], ["cards", "hp", .003, 20], ["armorRefine", "mainDmg", .0008, 40], ["stars", "heal", .001, 60], ["sets", "dmg", .005, 4]],
    b: [["armorRefine", "guard", .0005, 40], ["level", "mainDmg", .003, 9], ["cards", "mainArea", .002, 20], ["stars", "hp", .001, 60], ["skill", "mainDmg", .005, 8]] },
  mage: { a: [["refine", "mainArea", .004, 10], ["skill", "mainDmg", .005, 8], ["cards", "mainDmg", .0015, 20], ["level", "mainCd", .003, 9], ["refine", "mainDmg", .004, 10]],
    b: [["level", "cast", .01, 9], ["bans", "mainDmg", .004, 10], ["stars", "mainCd", .0005, 60], ["sets", "mainArea", .01, 4], ["skill", "mainDmg", .005, 8]] },
  thief: { a: [["refine", "critDmg", .008, 10], ["level", "crit", .002, 9], ["cards", "mainDmg", .0015, 20], ["stars", "critDmg", .0015, 60], ["rare", "crit", .005, 5]],
    b: [["level", "flee", .002, 9], ["refine", "dot", .008, 10], ["bans", "mainDmg", .004, 10], ["cards", "dot", .004, 20], ["stars", "mainDmg", .0005, 60]] },
  archer: { a: [["refine", "mainDmg", .004, 10], ["level", "speed", .003, 9], ["stars", "mainArea", .0007, 60], ["cards", "crit", .001, 20], ["skill", "mainDmg", .005, 8]],
    b: [["level", "mainCd", .003, 9], ["sets", "speed", .01, 4], ["bans", "mainCd", .004, 10], ["cards", "mainDmg", .0015, 20], ["stars", "flee", .0003, 60]] },
  merchant: { a: [["refine", "mainDmg", .004, 10], ["armorRefine", "hp", .001, 40], ["stars", "mainDmg", .0005, 60], ["rare", "dmg", .006, 5], ["refine", "mainArea", .004, 10]],
    b: [["cards", "discovery", .004, 20], ["sets", "mainCd", .01, 4], ["bans", "mainDmg", .004, 10], ["level", "hp", .005, 9], ["rare", "mainDmg", .008, 5]] },
};
/** 橋上的兩點，兩區都用得到。 */
const BRIDGES = [
  [["armorRefine", "hp", .001, 40], ["skill", "mainDmg", .005, 8]], [["cards", "mainDmg", .0015, 20], ["level", "mainCd", .003, 9]],
  [["skill", "mainDmg", .005, 8], ["refine", "critDmg", .008, 10]], [["level", "crit", .002, 9], ["refine", "mainDmg", .004, 10]],
  [["bans", "mainDmg", .004, 10], ["stars", "mainArea", .0007, 60]], [["refine", "mainDmg", .004, 10], ["armorRefine", "guard", .0005, 40]],
];
/** 起點：自己職業的免費，走到別區的起點要花 1 點。 */
const STARTS = { swordsman: ["hp", .05], acolyte: ["heal", .08], mage: ["cast", .06], thief: ["crit", .02], archer: ["speed", .03], merchant: ["discovery", .05] };

/** 大點 n1～n4 與基石 k1、k2：[效果代號, 中文, 英文]。內容在 effects.js。 */
const BIG = {
  swordsman: { n1: ["sweep", "橫掃千軍", "Sweeping Force"], n2: ["unbent", "不屈", "Unbent"], n3: ["refresh", "乘勝追擊", "Momentum"], n4: ["revenge", "以牙還牙", "Retaliation"],
    k1: ["lastStand", "背水一戰", "Last Stand"], k2: ["bulwark", "以守為攻", "Bulwark"] },
  acolyte: { n1: ["grace", "祝禱", "Grace"], n2: ["leech", "恩惠", "Mercy"], n3: ["field", "聖域", "Hallowed Ground"], n4: ["healthy", "充盈", "Fullness"],
    k1: ["overflow", "聖光滿溢", "Overflowing Light"], k2: ["trance", "入定", "Trance"] },
  mage: { n1: ["resonance", "共鳴", "Resonance"], n2: ["quicken", "速詠", "Quickened Chant"], n3: ["chain", "連鎖", "Chain Reaction"], n4: ["empower", "蓄能", "Charge"],
    k1: ["attuned", "專一元素", "Single Element"], k2: ["twin", "雙重詠唱", "Twin Cast"] },
  thief: { n1: ["weakness", "看破弱點", "Weak Point"], n2: ["bleed", "放血", "Bloodletting"], n3: ["execute", "處決", "Execution"], n4: ["ambush", "致命一刺", "Deadly Thrust"],
    k1: ["allIn", "一擊必殺", "One Shot"], k2: ["venom", "劇毒之身", "Venomous Body"] },
  archer: { n1: ["piercing", "貫通", "Piercing"], n2: ["farShot", "遠射", "Long Shot"], n3: ["mark", "獵人印記", "Hunter's Mark"], n4: ["auto", "順手一擊", "Free Shot"],
    k1: ["sniper", "狙擊距離", "Sniper"], k2: ["encore", "安可", "Encore"] },
  merchant: { n1: ["craft", "精工", "Craftsmanship"], n2: ["fortune", "生財有道", "Fortune"], n3: ["focus", "專精一業", "Specialist"], n4: ["ally", "得力夥伴", "Good Company"],
    k1: ["masterpiece", "神兵", "Masterpiece"], k2: ["handOver", "交給夥伴", "Hand Over"] },
};

// 畫面座標：x 是寬度的百分比，y 是像素。
const PLACE = { s: [50, 452], a1: [34, 404], a2: [25, 344], n1: [25, 280], a3: [25, 220], a4: [32, 164], a5: [22, 108], k1: [22, 44], n3: [38, 112], o: [50, 48] };
for (const [key, [x, y]] of Object.entries(PLACE)) {
  const twin = { a1: "b1", a2: "b2", n1: "n2", a3: "b3", a4: "b4", a5: "b5", k1: "k2", n3: "n4" }[key];
  if (twin) PLACE[twin] = [100 - x, y];
}
const INNER = [["s", "a1"], ["a1", "a2"], ["a2", "n1"], ["n1", "a3"], ["a3", "a4"], ["a4", "a5"], ["a5", "k1"], ["a4", "n3"], ["n3", "o"],
  ["s", "b1"], ["b1", "b2"], ["b2", "n2"], ["n2", "b3"], ["b3", "b4"], ["b4", "b5"], ["b5", "k2"], ["b4", "n4"], ["n4", "o"]];

export const NODES = new Map(), EDGES = [];
const links = new Map();
const add = node => { NODES.set(node.id, Object.freeze(node)); links.set(node.id, []); };
const join = (a, b) => { EDGES.push([a, b]); links.get(a).push(b); links.get(b).push(a); };
const small = ([src, to, per, cap]) => ({ type: "small", src, to, per, cap });
for (const { id } of REGIONS) {
  const at = key => ({ id: `${id}.${key}`, region: id, key, x: PLACE[key][0], y: PLACE[key][1] });
  add({ ...at("s"), type: "start", to: STARTS[id][0], value: STARTS[id][1] });
  for (const arm of ["a", "b"]) SMALL[id][arm].forEach((row, i) => add({ ...at(`${arm}${i + 1}`), ...small(row) }));
  for (const [key, [effect, zh, en]] of Object.entries(BIG[id])) add({ ...at(key), type: key[0] === "k" ? "keystone" : "big", effect, zh, en });
  add({ ...at("o"), type: "socket" });
  for (const [a, b] of INNER) join(`${id}.${a}`, `${id}.${b}`);
}
REGIONS.forEach(({ id }, i) => {
  const next = REGIONS[(i + 1) % REGIONS.length].id, [x, y] = [`bridge${i}.1`, `bridge${i}.2`];
  BRIDGES[i].forEach((row, n) => add({ id: `bridge${i}.${n + 1}`, bridge: i, region: null, from: id, into: next, ...small(row) }));
  join(`${id}.b2`, x); join(x, y); join(y, `${next}.a2`);
});
export const neighbours = id => links.get(id) ?? [];

/** 珠寶影響的星點：同一區、沿連線 JEWEL_RANGE 步以內，不含星位與起點。 */
const ranges = new Map();
for (const { id, region, type } of NODES.values()) {
  if (type !== "socket") continue;
  const steps = new Map([[id, 0]]), queue = [id];
  while (queue.length) {
    const at = queue.shift();
    if (steps.get(at) < JEWEL_RANGE) for (const next of links.get(at)) if (!steps.has(next) && NODES.get(next).region === region) { steps.set(next, steps.get(at) + 1); queue.push(next); }
  }
  ranges.set(id, Object.freeze([...steps.keys()].filter(key => key !== id && NODES.get(key).type !== "start")));
}
export const jewelRange = socket => ranges.get(socket) ?? [];
/** 從這一點可以走到哪些點：連線，加上躍星珠寶範圍內的全部星點。 */
const reach = (id, leaps) => leaps.includes(id) ? [...neighbours(id), ...jewelRange(id)] : neighbours(id);

/** 一區畫面上要畫的節點：自己的 18 個，加上左右兩座橋。 */
export function regionNodes(region) {
  const i = REGIONS.findIndex(r => r.id === region), before = (i + REGIONS.length - 1) % REGIONS.length;
  const own = [...NODES.values()].filter(n => n.region === region);
  return [...own, { ...NODES.get(`bridge${before}.2`), x: 8, y: 344 }, { ...NODES.get(`bridge${before}.1`), x: 8, y: 284 },
    { ...NODES.get(`bridge${i}.1`), x: 92, y: 344 }, { ...NODES.get(`bridge${i}.2`), x: 92, y: 284 }];
}

// ───── 角色狀態 ─────

/** 主程式提供的規則：chain(job) 是一轉到目前職業；bosses 是給點數的主王；advanced(character) 是能不能走進階二轉；openAll(character) 是不看等級、點數全開。 */
const rules = { chain: job => [job], rank: () => 1, bosses: [], advanced: () => false, awakens: () => false, openAll: () => false, materials: () => ({}), styled: () => false };
export const configure = own => Object.assign(rules, own);

/** 起點：免費擁有。超級初心者自己選一區。沒有起點的職業回傳 null。 */
export function startOf(character) {
  const root = rules.chain(character.job)[0];
  if (character.thirdJob?.id === "super_novice" && REGIONS.some(r => r.id === character.starChart?.start)) return `${character.starChart.start}.s`;
  if (REGIONS.some(r => r.id === root)) return `${root}.s`;
  return Object.hasOwn(BRIDGE_START, root) ? `bridge${BRIDGE_START[root]}.1` : null;
}
export const picksStart = character => character.thirdJob?.id === "super_novice";

/** 職業等級照「目前累積／這條職業路線的總等級」換成最多 22 點，總等級較少的職業上限一樣；主王每隻 1 點。 */
export function earnedPoints(character) {
  const level = value => Math.max(0, Math.floor(Number(value)) || 0), chain = rules.chain(character.job);
  const second = chain.length > 1 || rules.rank(character.job) > 1, standard = REGIONS.some(r => r.id === chain[0]);
  const top = standard || rules.advanced(character) || rules.awakens(character) ? 100 : 50, before = standard || second ? 50 : 0;
  const done = (second ? Math.min(50, level(character.standalonePromotion?.baseJobLevel ?? 50)) : 0)
    + Math.min(second || !standard ? top : 50, level(character.jobLevel)) + Math.min(THIRD_CAP, level(character.thirdJob?.level));
  const fromLevel = Math.min(LEVEL_POINTS, Math.floor(LEVEL_POINTS * done / (before + top + THIRD_CAP) + 1e-9));
  const beaten = new Set(character.mvpsDefeated ?? []), fromBoss = Math.min(BOSS_POINTS, rules.bosses.filter(id => beaten.has(id)).length);
  return { fromLevel, fromBoss, total: rules.openAll(character) ? MAX_POINTS : fromLevel + fromBoss };
}

const isType = (id, type) => NODES.get(id).type === type;
const count = (nodes, type) => [...nodes].filter(id => isType(id, type)).length;
const room = (owned, id) => !(isType(id, "keystone") && count(owned, "keystone") >= KEYSTONE_LIMIT) && !(isType(id, "socket") && count(owned, "socket") >= SOCKET_LIMIT);

/** 只留下從起點連得到、點數夠、沒超過上限的節點，順序不影響結果能不能連上。 */
function clean(start, saved, points, leaps) {
  const owned = new Set([start]), want = [...new Set(Array.isArray(saved) ? saved : [])].filter(id => NODES.has(id) && id !== start);
  for (let moved = true; moved && owned.size - 1 < points;) {
    moved = false;
    for (const id of want) {
      if (owned.size - 1 >= points) break;
      if (owned.has(id) || !(neighbours(id).some(n => owned.has(n)) || leaps.some(n => owned.has(n) && jewelRange(n).includes(id))) || !room(owned, id)) continue;
      owned.add(id);
      moved = true;
    }
  }
  return owned;
}

/** 存檔裡嵌著、倉庫也真的有的珠寶：[星位, { jewel, rank }]。同一種只算第一個。 */
function placedJewels(saved) {
  const rows = Object.entries(saved && typeof saved === "object" ? saved : {}).filter(([id, jewel]) => ranges.has(id) && jewelOf(jewel));
  if (!rows.length) return [];
  const materials = rules.materials(), seen = new Set();
  return rows.map(([id, jewel]) => [id, { jewel: jewelOf(jewel), rank: jewelRank(jewelCount(materials, jewel)) }])
    .filter(([, { jewel, rank }]) => rank && !seen.has(jewel.id) && seen.add(jewel.id));
}
/** 影響這一點的珠寶 { jewel, rank }，沒有是 null。範圍不跨區，所以最多一顆。 */
export function jewelAt(state, id) {
  for (const [socket, row] of Object.entries(state.jewels)) if (jewelRange(socket).includes(id)) return row;
  return null;
}
export const ownedJewels = () => { const materials = rules.materials(); return JEWELS.map(jewel => ({ jewel, count: jewelCount(materials, jewel.id) })); };

/** 目前的星盤；公會戰與對戰配置不使用星盤，回傳 null。 */
export function starState(character) {
  if (!character || character.pvpWeapon || character.warTalentIds || rules.styled(character)) return null;
  const start = startOf(character);
  if (!start) return null;
  const saved = character.starChart && typeof character.starChart === "object" ? character.starChart : {};
  const points = earnedPoints(character), placed = placedJewels(saved.jewels), leaps = placed.filter(([, row]) => row.jewel.kind === "leap").map(([id]) => id);
  const owned = clean(start, saved.nodes, points.total, leaps), spent = owned.size - 1;
  const cards = Object.fromEntries(Object.entries(saved.cards && typeof saved.cards === "object" ? saved.cards : {})
    .filter(([id, card]) => owned.has(id) && isType(id, "socket") && Number.isFinite(card)));
  const jewels = Object.fromEntries(placed.filter(([id]) => owned.has(id)));
  return { start, owned, spent, points, left: points.total - spent, cards, jewels, leaps: leaps.filter(id => owned.has(id)), main: typeof saved.main === "string" ? saved.main : null,
    pin: NODES.has(saved.pin) && !owned.has(saved.pin) ? saved.pin : null };
}

function edit(character, change) {
  const state = starState(character), nodes = [...state.owned].filter(id => id !== state.start);
  character.starChart = { ...character.starChart, v: 1, nodes, ...change };
}

/** 走到這一點還要經過哪些點（含自己），走不到回傳 null。基石與星位是終點或捷徑，超過上限時不穿過。 */
export function route(state, target) {
  if (state.owned.has(target) || !NODES.has(target)) return null;
  const from = new Map([...state.owned].map(id => [id, null])), queue = [...state.owned];
  while (queue.length) {
    const id = queue.shift();
    for (const next of reach(id, state.leaps)) {
      if (from.has(next) || next !== target && isType(next, "socket")) continue;
      from.set(next, id);
      if (next === target) {
        const path = [];
        for (let at = target; !state.owned.has(at); at = from.get(at)) path.unshift(at);
        return path;
      }
      queue.push(next);
    }
  }
  return null;
}
/** 不能點的原因：null 表示可以。 */
export function blocked(state, target) {
  const path = route(state, target);
  if (!path) return "owned";
  if (!room(state.owned, target)) return isType(target, "keystone") ? "keystones" : "sockets";
  return path.length > state.left ? "points" : null;
}
export function take(character, target) {
  const state = starState(character);
  if (!state || blocked(state, target)) return false;
  edit(character, { nodes: [...state.owned, ...route(state, target)].filter(id => id !== state.start) });
  return true;
}
/** 退掉這一點時會一起退掉的節點（含自己）。起點不能退。 */
export function dropped(state, target) {
  if (!state.owned.has(target) || target === state.start) return [];
  const kept = new Set([state.start]), queue = [state.start];
  while (queue.length) for (const next of reach(queue.shift(), state.leaps)) if (next !== target && state.owned.has(next) && !kept.has(next)) { kept.add(next); queue.push(next); }
  return [...state.owned].filter(id => !kept.has(id));
}
export function drop(character, target) {
  const state = starState(character), gone = state ? dropped(state, target) : [];
  if (!gone.length) return false;
  edit(character, { nodes: [...state.owned].filter(id => id !== state.start && !gone.includes(id)) });
  return true;
}
export const reset = character => { if (starState(character)) edit(character, { nodes: [] }); };
export const restore = (character, nodes, jewels) => { if (starState(character)) edit(character, jewels ? { nodes, jewels } : { nodes }); };
export const setMain = (character, main) => edit(character, { main });
export const setPin = (character, pin) => edit(character, { pin });
export function setStart(character, region) { if (picksStart(character) && REGIONS.some(r => r.id === region)) { character.starChart = { ...character.starChart, v: 1, start: region, nodes: [] }; } }
export function setCard(character, node, card) {
  const state = starState(character);
  if (!state?.owned.has(node) || !isType(node, "socket")) return false;
  const cards = { ...state.cards };
  if (card == null) delete cards[node]; else cards[node] = card;
  edit(character, { cards });
  return true;
}

/** 嵌珠寶；id 是 null 就拿下來。同一種已經嵌在別的星位時會搬過來。拿掉躍星後連不到的星點會熄掉。 */
export function setJewel(character, node, id) {
  const state = starState(character);
  if (!state?.owned.has(node) || !isType(node, "socket") || id != null && !(jewelOf(id) && jewelCount(rules.materials(), id))) return false;
  const jewels = Object.fromEntries(Object.entries(state.jewels).map(([at, row]) => [at, row.jewel.id]).filter(([at, own]) => at !== node && own !== id));
  if (id != null) jewels[node] = id;
  edit(character, { jewels });
  return true;
}

/** 推薦路線：起點附近每個基石一條，只拿這一個基石，再補沿路的大點與星位，剩下的點往隔壁走。 */
export function plans(character) {
  const start = NODES.get(startOf(character));
  if (!start) return [];
  const regions = start.region ? [start.region] : [start.from, start.into], i = REGIONS.findIndex(r => r.id === regions.at(-1));
  return regions.flatMap(region => ["k1", "k2"].map(key => {
    const [n, other, far] = key === "k1" ? ["n1", "n2", "n3"] : ["n2", "n1", "n4"], side = start.region
      ? REGIONS[(i + (key === "k1" ? REGIONS.length - 1 : 1)) % REGIONS.length].id : regions.find(r => r !== region);
    const next = key === "k1" ? ["n2", "n4"] : ["n1", "n3"];
    return { id: `${region}.${key}`, targets: [...[n, key, far, "o", other].map(k => `${region}.${k}`), ...next.map(k => `${side}.${k}`), ...[...NODES.keys()].filter(id => id.startsWith(`${region}.`) || id.startsWith(`${side}.`))] };
  }));
}
export function applyPlan(character, id) {
  const plan = plans(character).find(p => p.id === id);
  if (!plan) return false;
  reset(character);
  for (const target of plan.targets) if (NODES.get(target).type !== "keystone" || target === plan.id) take(character, target);
  return true;
}
