// 把 wiki 資料整理成 extensions/content/data/items-*.json。輸入相同時，輸出逐位元組相同。
//   HANS_DATA=<hans-data 目錄> node scripts/wiki/items.mjs
// 比對的是 build/ 內既有的登錄表，所以要在還沒安裝 extensions/content/items 的狀態下執行（直接 import 即是）。
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import path from "node:path";

const source = process.env.HANS_DATA;
if (!source) throw Error("請設定 HANS_DATA");
const root = new URL("../../ro-survivors-frontend-2026-12-02/", import.meta.url);
const wiki = JSON.parse(readFileSync(path.join(source, "catalog.json"), "utf8"));
const manifest = JSON.parse(readFileSync(new URL("assets/manifest.json", root), "utf8"));

// 遊戲主程式只在載入時碰到少量 DOM，補上空殼即可在 Node 讀出登錄表。
globalThis.document ??= { createElement: () => ({ relList: { supports: () => true }, getContext: () => ({}) }), addEventListener() {}, querySelectorAll: () => [] };
globalThis.window ??= { addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) };
globalThis.localStorage ??= { getItem() {}, setItem() {} };
globalThis.location ??= new URL("http://localhost/");
const { contentTables: game } = await import(new URL("build/soul_linker-JI7_ZzFw.js", root).href);

const fold = text => String(text ?? "").toLowerCase().replace(/\s*\[\d\]\s*$/, "").replace(/ card$/, "").replace(/[^a-z0-9]/g, "");
const hash = text => { let h = 2166136261; for (const c of String(text)) h = Math.imul(h ^ c.codePointAt(0), 16777619); h ^= h >>> 13; return Math.imul(h, 0x5bd1e995) >>> 0; };
const pick = (list, key) => list[hash(key) % list.length];
const round = value => Math.round(value * 1e4) / 1e4;
const wikiMonsters = new Map(wiki.monsters.map(m => [m.id, m]));

// ---- 怪物：同一隻怪在遊戲用另一個 ID。只收確定是同一隻的；節慶版、篇章版（c4f_、c5_、_b1）另有能力值，不算同一隻。
const monsterAlias = {
  white_lady: "bacsojin", stormy_knight: "knight_of_windstorm", hatii: "garm", baby_hatii: "garm_baby",
  christmas_goblin: "xmas_goblin", christmas_cookie: "cookie_xmas", myst_case: "mystcase", dumpling_child: "rice_cake_boy",
  green_maiden: "chung_e", enchanted_peach_tree: "live_peach_tree", giant_whisper: "whisper_boss",
  skeleton_prisoner: "skel_prisoner", clock_tower_manager: "c_tower_manager", detardeurus: "detale",
  novus_novus: "novus_yellow", ferus_ferus: "ferus_green", acidus_acidus: "acidus_silver", evil_snake_lord: "dark_snake_lord",
  // 以下與 aliases-stages.json 的判定一致：關卡會直接使用遊戲原有的這幾隻。
  zhu_po_long: "dancing_dragon", maya_purple: "maya", egnigem_cenia: "ygnizem", wickebine_tres: "whikebain",
  armeyer_dinze: "armaia", laurell_weinder: "rawrel", errende_ebecee: "erend", kavach_icarus: "kavac",
};
for (const [from, to] of Object.entries(monsterAlias)) {
  if (!wikiMonsters.has(from) || !game.monsters[to] || game.monsters[from]) throw Error(`怪物對照過期：${from}`);
}
const inGame = id => game.monsters[id] ? id : monsterAlias[id];

// ---- 裝備
// 韓文鍵是遊戲內部的武器種類。
function weaponType(item) {
  const id = item.id, name = item.originalName, jobs = item.jobs;
  if (id >= 1950 && id < 2000) return "채찍"; // wiki 把舞孃的鞭子也記成 bard，遊戲用性別區分
  if (jobs.includes("ninja") && jobs.length === 1 && /huuma|shuriken/i.test(name)) return "수리검";
  if (id >= 13300 && id < 13400 || id === 650047) return "수리검";
  if (jobs.includes("gunslinger") && jobs.length === 1) {
    if (/rifle|branch|cyclone|sniper|long barrel/i.test(name)) return "라이플";
    if (id >= 13150 || /shotgun|gatling|grenade|launcher/i.test(name)) return id === 28223 || id === 800042 ? id === 800042 ? "권총" : "라이플" : "샷건";
    return "권총";
  }
  if (id === 1472 || id === 1473) return "롯드";
  for (const [from, to, type] of [[1100, 1149, "검"], [13400, 13499, "검"], [1150, 1199, "양손검"], [21000, 21099, "양손검"],
    [1200, 1249, "단검"], [13000, 13099, "단검"], [1250, 1299, "카타르"], [28000, 28099, "카타르"], [1300, 1349, "도끼"], [1350, 1399, "양손도끼"],
    [1400, 1449, "창"], [32000, 32099, "창"], [1450, 1499, "양손창"], [26007, 26007, "양손창"], [1500, 1549, "클럽"], [16000, 16099, "클럽"],
    [1550, 1599, "책"], [1600, 1699, "롯드"], [2000, 2049, "롯드"], [26100, 26199, "롯드"], [1700, 1799, "활"], [18100, 18199, "활"],
    [1800, 1899, "너클"], [560000, 560999, "너클"], [1900, 1949, "악기"], [570000, 570999, "악기"]]) if (id >= from && id <= to) return type;
  throw Error(`不知道武器種類：${id} ${name}`);
}
const existing = Object.values(game.gear).filter(item => !item.season && !item.starter && manifest.items[item.id]);
const byName = new Map();
for (const item of Object.values(game.gear)) {
  const key = fold(manifest.items[item.id]?.name) + "/" + item.slot;
  if (!byName.has(key) || byName.get(key).season) byName.set(key, item);
}
// 英文名有 [n] 的是另一件（插槽數不同），不當成同物異名。
const itemAlias = {};
for (const item of wiki.items) {
  if (game.gear[item.id] || /\[\d\]/.test(item.originalName)) continue;
  const same = byName.get(fold(item.originalName) + "/" + item.slot);
  if (same) itemAlias[item.id] = same.id;
}
// wiki 只寫「活動」、沒有怪物來源的裝備，指定給同一批內容的首領。
const eventGear = { 19295: "lost_dragon" };
const missing = wiki.items.filter(item => !game.gear[item.id] && !itemAlias[item.id]).sort((a, b) => a.id - b.id);

const like = item => existing.filter(other => other.slot === item.slot && (item.slot !== "weapon" || other.wtype === item.wtype));
const words = text => new Set(String(text).toLowerCase().match(/[a-z]{3,}/g) ?? []);
const isBoss = id => !!(game.monsters[inGame(id)]?.boss ?? wikiMonsters.get(id)?.boss);
const isMvp = id => { const m = wikiMonsters.get(id); return game.monsters[inGame(id)]?.boss === "mvp" || mvps.has(id) || m?.boss === "mvp"; };
const mvps = new Set(wiki.cards.filter(card => card.bossRank === "mvp").map(card => card.monsterId));
const rows = item => item.sources.filter(row => row.sourceType === "monsterDrop" && wikiMonsters.has(row.monsterId))
  .map(row => ({ monsterId: row.monsterId, rate: Math.min(3000, Math.max(1, Math.round(row.rawRate ?? 10))) }));
const median = list => list.sort((a, b) => a - b)[list.length >> 1];

const gear = missing.map(item => {
  const out = { id: item.id, name: item.name.replace(/\s*\[\d\]\s*$/, ""), nameEn: item.originalName.replace(/\s*\[\d\]\s*$/, ""), slot: item.slot };
  if (item.slot === "weapon") out.wtype = weaponType(item);
  if (item.jobs.length) out.jobs = [...item.jobs].sort();
  if (out.wtype === "악기") out.gender = "m";
  else if (out.wtype === "채찍") out.gender = "f";
  const peers = like(out), sources = rows(item);
  if (!sources.length && eventGear[item.id]) sources.push({ monsterId: eventGear[item.id], rate: 100 });
  if (!sources.length) throw Error(`裝備沒有來源：${item.id} ${item.name}`);
  if (!peers.length) throw Error(`沒有同類裝備可參考：${item.id}`);
  // 稀有：只有 MVP 會掉。遊戲現有的 rare 也是這一類，品質與價格規則沿用。
  out.rare = sources.every(row => isMvp(row.monsterId));
  if (!out.rare) delete out.rare;
  if (out.slot === "weapon") {
    const bases = peers.map(p => p.base).filter(Boolean);
    const atk = item.baseStats?.atk || median(bases.map(b => b.atk)) || 60;
    const magic = ["롯드", "책"].includes(out.wtype) || item.baseStats?.matk > 0;
    out.base = { atk, matk: magic ? item.baseStats?.matk || median(bases.map(b => b.matk).filter(Boolean)) || 45 : 0, def: 0 };
  }
  // 天生 ★ 屬性：只從同部位（武器先看同種類）既有的組合挑，數值由遊戲依階級換算，所以不會超過現有裝備。
  // 一般裝備一種；稀有裝備若同部位有兩種屬性的組合，就用那一種。
  let sets = peers.map(p => game.innate[p.id]).filter(set => set?.length);
  if (new Set(sets.map(String)).size < 2) sets = existing.filter(p => p.slot === out.slot).map(p => game.innate[p.id]).filter(set => set?.length);
  const singles = [...new Set(sets.filter(s => s.length === 1).map(s => s[0]))].sort();
  const doubles = [...new Set(sets.filter(s => s.length === 2).map(String))].sort();
  out.star = out.rare && doubles.length ? pick(doubles, item.id).split(",") : [pick(singles, item.id)];
  // 圖示與外觀借用同類裡名稱最接近的一件；自己有圖就用自己的。
  if (!manifest.items[item.id]) {
    const mine = words(out.nameEn);
    const score = p => { let n = 0; for (const w of words(manifest.items[p.id].name)) if (mine.has(w)) n++; return n; };
    const best = Math.max(...peers.map(score));
    out.like = pick(peers.filter(p => score(p) === best).map(p => p.id).sort((a, b) => a - b), item.id);
  } else out.like = pick(peers.map(p => p.id).sort((a, b) => a - b), item.id);
  out.sources = sources;
  return out;
});

// ---- 卡片
const compound = { weapon: "weapon", shield: "shield", headgear: "headgear", armor: "armor", garment: "garment", shoes: "shoes", accessory: "accessory" };
// 遊戲現有卡片每種屬性的最高值。新卡最高到它的 1.5 倍（wiki 的上限是照另一套更高的關卡曲線訂的）；遊戲還沒有的屬性照原值，
// 只有穿透例外：三張 33% 就等於必定穿透，所以另訂上限。
const top = {}, only = { pierceChance: .15 };
for (const card of Object.values(game.cards)) for (const bonus of card.bonuses) {
  if (!bonus.group) continue;
  top[bonus.group.id] = Math.max(top[bonus.group.id] ?? 0, bonus.group.value);
}
const capped = [];
function effect(card, { stat, value }) {
  const make = game.bonuses[stat];
  if (!make) throw Error(`遊戲不支援的屬性：${card.id} ${stat}`);
  const group = make(value).group, best = group && top[group.id];
  const limit = only[stat] ?? (best > 0 && value > 0 ? round(best * 1.5) : Infinity);
  if (value > limit) capped.push(`${card.id} ${card.name} ${stat} ${value}→${limit}`);
  return { stat, value: round(Math.min(value, limit)) };
}
// 沒有怪物來源的活動卡，改由同名的怪物掉落。兩張「英雄精英」卡與世界王卡指定給該處的首領。
const eventSource = { 4667: "lord_knight_seyren", 4668: "amon_ra", 300251: "lost_dragon" };
const cards = wiki.cards.filter(card => !game.cards[card.id]).sort((a, b) => a.id - b.id).map(card => {
  let monsterId = card.sources.find(s => wikiMonsters.has(s.monsterId))?.monsterId ?? (wikiMonsters.has(card.monsterId) ? card.monsterId : null);
  const second = !monsterId;
  if (second) monsterId = eventSource[card.id] ?? card.monsterId.replace(/^herox?_/, "");
  const monster = wikiMonsters.get(monsterId);
  if (!monster) throw Error(`卡片沒有來源：${card.id} ${card.name}`);
  if (!compound[card.equipSlot]) throw Error(`卡片部位：${card.id} ${card.equipSlot}`);
  const tiers = monster.stages.map(s => wiki.stages.find(x => x.id === s.id)?.tier ?? 4);
  const out = { id: card.id, name: card.name, nameEn: card.originalName, monsterId, slot: compound[card.equipSlot],
    tier: Math.min(4, ...tiers), effects: card.effects.map(e => effect(card, e)) };
  if (card.bossRank !== "normal") out.rank = card.bossRank;
  if (second) out.second = true; // 活動卡：同一隻怪的第二張卡，機率較低
  return out;
});

// ---- 既有裝備在「遊戲還沒有的怪物」身上的掉落。怪物一登錄就會用到；遊戲已有的怪物維持原本的表。
const drops = {};
for (const item of [...wiki.items].sort((a, b) => a.id - b.id)) {
  const id = game.gear[item.id] ? item.id : itemAlias[item.id];
  if (!id || game.gear[id].starter || game.gear[id].season) continue;
  for (const { monsterId, rate } of rows(item)) {
    if (inGame(monsterId)) continue;
    const list = drops[monsterId] ??= [];
    if (!list.some(row => row[0] === id)) list.push([id, rate]);
  }
}

const write = (name, text) => writeFileSync(new URL(`extensions/content/data/${name}`, root), text);
const lines = list => "[\n" + list.map(row => JSON.stringify(row)).join(",\n") + "\n]\n";
const object = map => "{\n" + Object.keys(map).sort((a, b) => a - b || (a < b ? -1 : a > b ? 1 : 0)).map(k => `${JSON.stringify(k)}:${JSON.stringify(map[k])}`).join(",\n") + "\n}\n";
write("items-cards.json", lines(cards));
write("items-gear.json", lines(gear));
write("items-drops.json", object(drops));
// 數字鍵是裝備、文字鍵是怪物：wiki ID → 遊戲 ID。
write("aliases-items.json", object({ ...itemAlias, ...monsterAlias }));

// 來源怪物：[名稱, 是否首領, 產生資料時是否已在遊戲裡]。已在遊戲裡的怪只加新裝備，且一律另外判定。
const names = {};
for (const { monsterId } of [...gear.flatMap(item => item.sources), ...cards]) names[monsterId] = [wikiMonsters.get(monsterId).name, +isBoss(monsterId), +!!inGame(monsterId)];
write("items-sources.json", object(names));

const count = {};
for (const item of gear) count[item.wtype ?? item.slot] = (count[item.wtype ?? item.slot] ?? 0) + 1;
console.log(`卡片 ${cards.length}、裝備 ${gear.length}、同物異名 ${Object.keys(itemAlias).length}`, count);
console.log(`調低的卡片效果 ${capped.length}：\n  ${capped.join("\n  ")}`);
if (process.argv.includes("--types")) for (const t of new Set(gear.map(g => g.wtype))) if (t) console.log(t, gear.filter(g => g.wtype === t).map(g => `${g.id} ${g.nameEn}[${g.jobs}]`).join("; "));
