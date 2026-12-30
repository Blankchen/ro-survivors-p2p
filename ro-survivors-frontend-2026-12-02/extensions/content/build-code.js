// 流派存檔：預設組合裡除了裝備與天賦以外的部分（三轉配點、昇華、星盤、輔助寶石、帶著的技能），
// 以及可以貼給朋友的流派代碼。代碼不含裝備本體，只列出用了哪些底材當作參考。
// 還原時只寫回存檔欄位，點數、等級、有沒有珠寶與卡片都由各系統讀取時重新檢查。
import { boardLine, chartState, setJewels, setKit, setStars, thirdState, treeOn, treeState } from "./jobs/state.js";
import { boardList, boardState, boardThemes, themeOf } from "./board/board.js";
import { convertBoard } from "./board/save.js";
import { wornJewels } from "./board/jewels.js";
import { unpackKit } from "./tree/wheel.js";
import { TREES } from "./tree/chart.js";
import { savedOrder } from "./run-opening.js";

const plain = value => !!value && typeof value === "object" && !Array.isArray(value);
const copy = value => JSON.parse(JSON.stringify(value));
const sum = ranks => Object.values(ranks ?? {}).reduce((a, b) => a + b, 0);

/** 目前的流派；沒有的部分不寫，還原時會清掉。 */
export function snapshotBuild(character) {
  const out = {}, third = character.thirdJob, tree = treeState(character);
  if (plain(third)) out.third = { id: third.id, talents: copy(third.talents ?? {}), ascend: copy(third.ascend ?? []) };
  if (tree) {
    const { board } = character;
    out.board = { id: tree.line.id, tier: tree.line.tier, nodes: boardList(tree.wheel), path: tree.wheel.path, ...(board?.kit ? { kit: [...board.kit] } : {}), ...(board?.start ? { start: board.start } : {}), jewels: Object.fromEntries(wornJewels(character).map(row => [row.gem, row.id])) };
  } else {
    if (plain(character.starChart)) out.star = copy(character.starChart);
    if (character.runSkills?.length) out.skills = [...character.runSkills];
  }
  if (savedOrder(character).length) out.open = savedOrder(character);
  return out;
}

/** 大星盤改版以前存的組合：看得出走哪條流派、帶哪幾招，換成最像的推薦路線。 */
const isOld = build => !build.board && !!(build.third?.tree || build.third?.style || build.star || build.skills);
function fromOld(character, build, line) {
  const { tree, path, kit, classic, style, id } = build.third ?? {}, same = id === character.thirdJob?.id;
  return convertBoard({ ...character, board: undefined, starChart: build.star, runSkills: build.skills, thirdJob: character.thirdJob && { ...character.thirdJob, style: same ? style : undefined, tree: same && tree ? { nodes: tree, ...(classic ? { classic: true } : {}), ...(path ? { style: { nodes: tree, path, kit } } : {}) } : undefined } }, line);
}

/** 寫回角色，回傳沒辦法照原樣套用的說明。build 是 undefined（舊的預設組合）時什麼都不動。改版前的天賦與星盤存檔不碰。 */
export function restoreBuild(character, build, text) {
  const notes = [], put = (key, value) => { if (value === undefined) delete character[key]; else character[key] = value; };
  if (!plain(build)) return notes;
  const now = thirdState(character), line = boardLine(character);
  if (build.third) {
    if (now?.def.id === build.third.id) character.thirdJob = { ...character.thirdJob, talents: copy(build.third.talents), ascend: [...build.third.ascend] };
    else notes.push(text("The third job is different, so its talents were left alone.", "三轉職業不同，三轉的部分維持現在的。"));
  }
  put("runOrder", build.open && [...build.open]);
  if (!line) { put("starChart", build.star && copy(build.star)); put("runSkills", build.skills && [...build.skills]); return notes; }
  if (build.board) {
    const { board } = build, known = TREES[line.id].routes.some(r => r.key === board.path);
    if (board.start && line.id === "super_novice") character.board = { ...convertBoard(character, line), start: board.start };
    setStars(character, board.nodes, known ? board.path : undefined);
    const kit = unpackKit(line.id, board.kit).slice(0, treeState(character).size);
    if (kit.length) setKit(character, kit);
    setJewels(character, board.jewels ?? {});
    const short = board.nodes.length - chartState(character).spent;
    if (short > 0) notes.push(text(`${short} stars could not be lit.`, `星盤有 ${short} 點沒點亮（點數不夠或連不到）。`));
    const lost = Object.keys(board.jewels ?? {}).length - wornJewels(character).length;
    if (lost > 0) notes.push(text(`${lost} star jewels are missing.`, `少了 ${lost} 顆珠寶。`));
  } else if (isOld(build)) {
    const board = fromOld(character, build, line), route = TREES[line.id].routes.find(r => r.key === board.path);
    character.board = board;
    notes.push(text(`Made for the old star chart, so the closest build was used: ${route.en}.`, `這是改版前的組合，星盤換成最像的推薦路線「${route.zh}」。`));
  }
  return notes;
}

/** 預設組合列表上的一行摘要；skillName(id) 回傳技能名稱。輸出是純文字。 */
export function describeBuild(build, text, skillName) {
  if (!plain(build)) return "";
  const name = row => text(row.en, row.zh), chart = build.board ?? (build.third?.path ? { id: build.third.id, path: build.third.path } : null);
  if (chart && TREES[chart.id]) {
    const route = TREES[chart.id].routes.find(r => r.key === chart.path), themes = build.board ? boardThemes(boardState({ job: chart.id, tier: 3, level: 70, nodes: chart.nodes, start: chart.start })) : [];
    return `${text("Star chart", "星盤")} ${[route && name(route), themes.slice(0, 3).map(([id]) => name(themeOf(id))).join(text(", ", "、"))].filter(Boolean).join(" · ")}`;
  }
  // 改版前存的，只看得出主修哪一招。
  const main = build.star?.main ?? build.skills?.[0], shown = main && skillName(main);
  return shown ? text(`Old star chart · ${shown}`, `改版前的組合 · ${shown}`) : "";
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
  if (plain(k.board) && isId(k.board.id) && TREES[k.board.id]) {
    const { id, tier, nodes, path, kit, start, jewels } = k.board;
    build.board = { id, tier: [1, 2, 3].includes(tier) ? tier : 3, nodes: ids(nodes, 60), jewels: table(jewels, isId, 3), ...(isId(path) ? { path } : {}), ...(Array.isArray(kit) ? { kit: ids(kit, 6) } : {}), ...(isId(start) ? { start } : {}) };
  }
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
