// 流派存檔：預設組合裡除了裝備與天賦以外的部分（三轉配點、昇華、星盤、輔助寶石、帶著的技能），
// 以及可以貼給朋友的流派代碼。代碼不含裝備本體，只列出用了哪些底材當作參考。
// 還原時只寫回存檔欄位，點數、等級、有沒有珠寶與卡片都由各系統讀取時重新檢查。
import { chartState, setClassic, setKit, setStars, switchTree, thirdState, treeOn, treeState } from "./jobs/state.js";
import { hasWheel, unpackKit, wheelArms, wheelGraph } from "./tree/wheel.js";
import { STYLES } from "./tree/styles.js";
import { putJewels, wornJewels } from "./tree/wheel-jewels.js";
import { ASCENDANCIES } from "./jobs/ascend.js";
import { TREES, routeOf, routeNodes, makeState, litSkills } from "./tree/chart.js";
import { NODES, starState } from "./star/chart.js";
import { supportOf } from "./star/supports.js";
import { savedOrder } from "./run-opening.js";

const plain = value => !!value && typeof value === "object" && !Array.isArray(value);
const copy = value => JSON.parse(JSON.stringify(value));
const sum = ranks => Object.values(ranks ?? {}).reduce((a, b) => a + b, 0);

/** 天賦星盤另外記愛用的流派（path）；一般職業星盤只記星星。 */
function stars(character) {
  const chart = chartState(character);
  return chart ? { tree: [...chart.owned].filter(id => id !== "start"), ...chart.path ? { path: chart.path } : {}, ...character.thirdJob.tree?.style?.kit ? { kit: [...character.thirdJob.tree.style.kit] } : {}, ...hasWheel(character.thirdJob.id) && character.thirdJob.tree?.classic ? { classic: true } : {}, ...chart.graph.wheel ? { jewels: Object.fromEntries(wornJewels(character).map(row => [row.tag, row.id])) } : {} } : {};
}
/** 目前的流派；沒有的部分不寫，還原時會清掉。 */
export function snapshotBuild(character) {
  const out = {}, third = character.thirdJob;
  if (plain(third)) out.third = { id: third.id, talents: copy(third.talents ?? {}), ascend: copy(third.ascend ?? []), ...stars(character) };
  if (plain(character.starChart)) out.star = copy(character.starChart);
  if (character.runSkills?.length) out.skills = [...character.runSkills];
  if (savedOrder(character).length) out.open = savedOrder(character);
  return out;
}

/** 寫回角色，回傳沒辦法照原樣套用的說明。build 是 undefined（舊的預設組合）時什麼都不動。 */
export function restoreBuild(character, build, text) {
  const notes = [];
  if (!plain(build)) return notes;
  const now = thirdState(character);
  if (build.third) {
    if (now?.def.id === build.third.id) {
      character.thirdJob = { ...character.thirdJob, talents: copy(build.third.talents), ascend: [...build.third.ascend] };
      // 之前存的流派換成同名的推薦路線。
      const stars = build.third.tree ?? routeNodes(build.third.id, build.third.style, now.level);
      switchTree(character, !!stars);
      if (stars && hasWheel(build.third.id)) {
        // 舊星盤存的組合只看得出走哪條流派；天賦星盤的點法維持現在的。
        const { routes } = TREES[build.third.id], old = !build.third.path && routeOf(makeState(build.third.id, now.level, stars));
        setClassic(character, !!build.third.classic);
        if (build.third.classic) setStars(character, [...stars]);
        else if (build.third.path) { setStars(character, [...stars], routes.some(r => r.key === build.third.path) ? build.third.path : undefined); const kit = unpackKit(build.third.id, build.third.kit); if (kit.length) setKit(character, kit); if (build.third.jewels) putJewels(character, build.third.jewels); }
        else if (old) setStars(character, [...chartState(character).owned].filter(id => id !== "start"), old.key);
      } else if (stars) setStars(character, [...stars]);
      const lost = treeOn(character) ? 0 : sum(build.third.talents) - thirdState(character).spent;
      if (lost > 0) notes.push(text(`${lost} third job points did not fit.`, `三轉天賦有 ${lost} 點放不進去（等級還不夠）。`));
    } else notes.push(text("The third job is different, so its talents were left alone.", "三轉職業不同，三轉天賦與昇華維持現在的。"));
  }
  const put = (key, value) => { if (value === undefined) delete character[key]; else character[key] = value; };
  put("starChart", build.star && copy(build.star));
  put("runSkills", build.skills && [...build.skills]);
  put("runOrder", build.open && [...build.open]);
  // 用職業星盤時原本的星盤與三轉配點不生效，只是留著，不必檢查點不點得亮。
  if (treeOn(character)) { const short = build.third?.tree ? (hasWheel(build.third.id) && !build.third.path && !build.third.classic ? 0 : build.third.tree.length - (chartState(character).owned.size - 1)) : 0; return short > 0 ? [text(`${short} stars could not be lit.`, `星盤有 ${short} 點沒點亮（點數不夠或連不到）。`)] : []; }
  const want = new Set((build.star?.nodes ?? []).filter(id => NODES.has(id))), state = starState(character);
  const missing = [...want].filter(id => !state?.owned.has(id)).length;
  if (missing) notes.push(text(`${missing} stars could not be lit.`, `星盤有 ${missing} 點沒點亮（點數不夠或連不到）。`));
  const jewels = Object.keys(build.star?.jewels ?? {}).length - Object.keys(state?.jewels ?? {}).length;
  if (jewels > 0) notes.push(text(`${jewels} star jewels are missing.`, `少了 ${jewels} 顆星盤珠寶。`));
  return notes;
}

/** 預設組合列表上的一行摘要；skillName(id) 回傳技能名稱。輸出是純文字。 */
export function describeBuild(build, text, skillName) {
  if (!plain(build)) return "";
  const name = row => text(row.en, row.zh), parts = [], star = build.star;
  if (build.third?.tree && TREES[build.third.id]) {
    if (build.third.path && hasWheel(build.third.id)) {
      const route = TREES[build.third.id].routes.find(r => r.key === build.third.path), arms = wheelArms(makeState(build.third.id, 1e3, build.third.tree, wheelGraph(build.third.id)));
      return `${text("Style chart", "天賦星盤")} ${route ? `${name(route)} · ` : ""}${arms.slice(0, 3).map(([tag]) => name(STYLES[tag])).join(text(", ", "、"))}`;
    }
    const tree = makeState(build.third.id, 1e3, build.third.tree), route = routeOf(tree);
    return `${text("Star chart", "星盤")} ${route ? `${name(route)} · ` : ""}${litSkills(tree).map(skillName).filter(Boolean).join(text(", ", "、"))}`;
  }
  const main = star?.main ?? build.skills?.[0];
  if (main && skillName(main)) parts.push(`${text("Main", "主修")} ${skillName(main)}`);
  const keys = (star?.nodes ?? []).map(id => NODES.get(id)).filter(node => node?.type === "keystone").map(name);
  if (star?.nodes?.length) parts.push(`${text("Stars", "星盤")} ${star.nodes.length}${keys.length ? ` (${keys.join(text(", ", "、"))})` : ""}`);
  const gems = (star?.supports ?? []).map(supportOf).filter(Boolean).map(name);
  if (gems.length) parts.push(`${text("Supports", "輔助")} ${gems.join(text(", ", "、"))}`);
  const picked = (ASCENDANCIES[build.third?.id] ?? []).filter(([key]) => build.third.ascend.includes(key)).map(([, zh, en]) => text(en, zh));
  if (picked.length) parts.push(`${text("Ascendancy", "昇華")} ${picked.join(text(", ", "、"))}`);
  return parts.join(" · ");
}

// ───── 流派代碼 ─────
const MARK = "ROB1.", LIMIT = 60000;
const pipe = async (bytes, stream) => {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader(), parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if ((size += value.length) > LIMIT) { reader.cancel().catch(() => {}); throw Error("too large"); }
    parts.push(value);
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
};

/** data 是預設組合的內容；拿掉裝備編號、寵物與外觀，只留底材代號。 */
export async function encodeBuild(data) {
  const { v, j, s, t, sp, sp2, k, e, g } = data;
  const gear = g ?? Object.fromEntries(Object.entries(e ?? {}).map(([slot, [, itemId]]) => [slot, itemId]));
  const bytes = await pipe(new TextEncoder().encode(JSON.stringify({ v, j, s, t, sp, sp2, k, g: gear })), new CompressionStream("deflate-raw"));
  let raw = "";
  for (const byte of bytes) raw += String.fromCharCode(byte);
  return MARK + btoa(raw).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

// 代碼是別人給的，每一欄都重新組一份，只收認得的形狀。
const ID = /^[\w.]{1,60}$/, isId = value => typeof value === "string" && ID.test(value) && !Object.hasOwn(Object.prototype, value) && value !== "__proto__";
const ids = (list, max) => Array.isArray(list) ? [...new Set(list.filter(isId))].slice(0, max) : [];
const table = (value, ok, max) => Object.fromEntries(Object.entries(plain(value) ? value : {}).filter(([key, v]) => isId(key) && ok(v)).slice(0, max));
const rank = v => Number.isInteger(v) && v > 0 && v <= 100, item = v => Number.isInteger(v) && v > 0 && v < 1e6;

export function cleanBuild(raw) {
  if (!plain(raw) || raw.v !== 1 || !isId(raw.j) || !Array.isArray(raw.s) || raw.s.length !== 6 || !raw.s.every(n => Number.isInteger(n) && n > 0 && n < 1000)) return null;
  const k = plain(raw.k) ? raw.k : {}, build = {};
  if (plain(k.third) && isId(k.third.id)) build.third = { id: k.third.id, talents: table(k.third.talents, rank, 200), ascend: ids(k.third.ascend, 4), ...(Array.isArray(k.third.tree) ? { tree: ids(k.third.tree, 60) } : {}), ...(isId(k.third.path) ? { path: k.third.path } : {}), ...(Array.isArray(k.third.kit) ? { kit: ids(k.third.kit, 6) } : {}), ...(k.third.classic === true ? { classic: true } : {}), ...(plain(k.third.jewels) ? { jewels: table(k.third.jewels, isId, 3) } : {}), ...(isId(k.third.style) ? { style: k.third.style } : {}) };
  if (plain(k.star)) {
    const star = k.star;
    build.star = { v: 1, nodes: ids(star.nodes, 60), cards: table(star.cards, item, 6), jewels: table(star.jewels, isId, 6), supports: ids(star.supports, 6) };
    for (const key of ["main", "start", "pin"]) if (isId(star[key])) build.star[key] = star[key];
  }
  const skills = ids(k.skills, 20);
  if (skills.length) build.skills = skills;
  const open = ids(k.open, 20);
  if (open.length) build.open = open;
  const out = { v: 1, j: raw.j, s: [...raw.s], t: table(raw.t, rank, 300), g: table(raw.g, item, 12), k: build };
  for (const key of ["sp", "sp2"]) if (Number.isInteger(raw[key]) && raw[key] >= 0 && raw[key] < 10) out[key] = raw[key];
  return out;
}
/** 看不懂就回傳 null。 */
export async function decodeBuild(code) {
  const body = String(code).replace(/\s+/g, "");
  if (!body.startsWith(MARK) || body.length > 20000) return null;
  try {
    const raw = atob(body.slice(MARK.length).replaceAll("-", "+").replaceAll("_", "/"));
    const bytes = await pipe(Uint8Array.from(raw, c => c.charCodeAt(0)), new DecompressionStream("deflate-raw"));
    return cleanBuild(JSON.parse(new TextDecoder().decode(bytes)));
  } catch { return null; }
}
