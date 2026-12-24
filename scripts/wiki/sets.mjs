// 把 wiki 的卡片特殊能力與套裝整理成 extensions/content/data/sets-rules.js。輸入相同時，輸出逐位元組相同。
//   HANS_DATA=<hans-data 目錄> HANS_WIKI_JS=<wiki 頁面主程式> node scripts/wiki/sets.mjs
// wiki 頁面主程式只當成文字解析，不執行。行為與換算公式見 sets-map.mjs。
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { CARDS, HERO, OWN_EFFECT, CARD_SETS, GEAR_CAPS, GEAR_FX, PAIR_NAMES, cardParts, pairParams, paramsOf } from "./sets-map.mjs";

const { HANS_DATA, HANS_WIKI_JS } = process.env;
if (!HANS_DATA || !HANS_WIKI_JS) throw Error("請設定 HANS_DATA 與 HANS_WIKI_JS");
const text = readFileSync(HANS_WIKI_JS, "utf8");
const catalog = JSON.parse(readFileSync(path.join(HANS_DATA, "catalog.json"), "utf8"));
const data = new URL("../../ro-survivors-frontend-2026-12-02/extensions/content/data/", import.meta.url);

// 只認得物件、陣列、字串、數字、布林與 null 的 JS 常值解析器；遇到函式就略過那個欄位。
function literal(start) {
  let i = start;
  const space = () => { while (/\s/.test(text[i])) i++; };
  function string() {
    const quote = text[i++];
    let out = "";
    while (text[i] !== quote) {
      if (text[i] !== "\\") { out += text[i++]; continue; }
      const c = text[i + 1];
      i += 2;
      if (c === "u") { out += String.fromCharCode(parseInt(text.slice(i, i + 4), 16)); i += 4; }
      else if (c === "x") { out += String.fromCharCode(parseInt(text.slice(i, i + 2), 16)); i += 2; }
      else out += { n: "\n", t: "\t", r: "\r" }[c] ?? c;
    }
    i++;
    return out;
  }
  function skip() { // 函式：跳到同一層的逗號或結尾
    for (let depth = 0; ; ) {
      const c = text[i];
      if ("\"'`".includes(c)) { string(); continue; }
      if ("([{".includes(c)) depth++;
      else if (")]}".includes(c)) { if (!depth) return undefined; depth--; }
      else if (c === "," && !depth) return undefined;
      i++;
    }
  }
  function value() {
    space();
    const c = text[i];
    if (c === "{") {
      const out = {};
      for (i++, space(); text[i] !== "}"; space()) {
        let key;
        if ("\"'".includes(text[i])) key = string();
        else { key = /^[\w$.]+/.exec(text.slice(i, i + 80))[0]; i += key.length; }
        space(); i++; // :
        out[key] = value();
        space();
        if (text[i] === ",") i++;
      }
      i++;
      return out;
    }
    if (c === "[") {
      const out = [];
      for (i++, space(); text[i] !== "]"; space()) { out.push(value()); space(); if (text[i] === ",") i++; }
      i++;
      return out;
    }
    if ("\"'`".includes(c)) return string();
    for (const [word, result] of [["!0", true], ["!1", false], ["null", null]]) if (text.startsWith(word, i)) { i += word.length; return result; }
    const number = /^-?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?(?=[,}\]])/.exec(text.slice(i, i + 40));
    if (!number) return skip();
    i += number[0].length;
    return Number(number[0]);
  }
  return value();
}
function at(marker, offset = 0) {
  const index = text.indexOf(marker);
  if (index < 0) throw Error(`wiki 頁面格式改變，找不到：${marker}`);
  return literal(index + offset);
}

const specials = at("Yb={4121:", 3);
const cardSets = at('c9=[{id:"S1"', 3);
const kingPairs = at("_l=[{sealed", 3);
const gearSets = JSON.parse(at(`JSON.parse('[{"id":"angel"`, 11));

const cardIds = new Set(catalog.cards.map(card => card.id));
const known = id => { if (!cardIds.has(id)) throw Error(`wiki 卡片目錄沒有 ${id}`); return id; };

// ---- 卡片特殊能力
const cards = {};
for (const id of [4001, ...Object.keys(specials).map(Number)]) {
  known(id);
  if (OWN_EFFECT.includes(id)) continue;
  const base = HERO[id] ?? id;
  if (!CARDS[base]) throw Error(`還沒定義行為：${id}`);
  cards[id] = { name: CARDS[base].name, ...HERO[id] ? { of: base } : {}, parts: cardParts(id, paramsOf(specials[id])) };
}
for (const id of Object.keys(CARDS).map(Number)) if (!cards[id] && !OWN_EFFECT.includes(id)) throw Error(`wiki 沒有這張特殊卡：${id}`);

// ---- 套裝。kind card：pieces 是卡片；kind gear：pieces 是裝備。每個 piece 是「擇一即可」的 ID 陣列。
const sets = [];
for (const set of cardSets) {
  const tiers = CARD_SETS[set.id];
  if (!tiers || Object.keys(tiers).join() !== set.tiers.join()) throw Error(`套裝階段不符：${set.id}`);
  const entry = { id: set.id.toLowerCase(), kind: "card", name: set.name };
  const alias = set.alias ?? {};
  if (set.pairs) entry.pairs = set.pairs.map(pair => pair.map(known));
  else if (set.byRegion) {
    entry.name = "元素調和";
    entry.groups = set.pairsAny.map(([a, b]) => ({ a: set.byRegion[a].map(known), b: set.byRegion[b].map(known), of: set.params.els[`${a}+${b}`] }));
  } else entry.pieces = set.members.filter(id => !alias[id]).map(id => [known(id), ...Object.keys(alias).map(Number).filter(other => alias[other] === id).map(known)]);
  if (set.need) entry.need = Object.fromEntries(Object.entries(set.need).map(([tier, id]) => [tier, known(id)]));
  entry.tiers = Object.entries(tiers).map(([count, tier]) => ({ n: Number(count), ...Array.isArray(tier) ? { parts: tier } : tier }));
  sets.push(entry);
}
// 雙王套裝與成對的王卡：湊齊兩張後，封印卡改用強化過的規則。
const pairs = kingPairs.map(({ sealed, partner, name }) => ({ sealed, partner, name }));
for (const [id, row] of Object.entries(specials)) {
  const partner = row.mechanic?.pairCard;
  if (partner) pairs.push({ sealed: Number(id), partner, name: PAIR_NAMES[`${id}+${partner}`] });
}
for (const { sealed, partner, name } of pairs) {
  if (!name) throw Error(`成對套裝沒有名稱：${sealed}+${partner}`);
  const parts = cardParts(sealed, pairParams(paramsOf(specials[sealed])));
  if (JSON.stringify(parts) === JSON.stringify(cards[sealed].parts)) throw Error(`成對套裝沒有任何變化：${name}`);
  sets.push({ id: `pair${sealed}`, kind: "card", name, pieces: [[known(sealed)], [known(partner)]], tiers: [{ n: 2, parts: [{ mod: "upgrade", id: sealed, parts }] }] });
}

const STATS = [[/^最大 HP \+([\d.]+)%$/, "hpMult"], [/^傷害 \+([\d.]+)%$/, "damageMult"], [/^減傷 \+([\d.]+)%$/, "damageReduction"],
  [/^閃避 \+([\d.]+)%$/, "flee"], [/^經驗值 \+([\d.]+)%$/, "expMult"], [/^暴擊率 \+([\d.]+)%$/, "critChance"], [/^暴擊傷害 \+([\d.]+)%$/, "critMult"],
  [/^對頭目與菁英的傷害 \+([\d.]+)%$/, "bossEliteMult"], [/^(STR|AGI|VIT|INT|DEX|LUK) \+(\d+)$/, ""]];
function stats(effects) {
  const out = {};
  for (const effect of effects) {
    const [pattern, key] = STATS.find(([test]) => test.test(effect)) ?? [];
    if (!pattern) throw Error(`看不懂的套裝加成：${effect}`);
    const match = pattern.exec(effect);
    if (!key) out[match[1].toLowerCase()] = Number(match[2]);
    else out[key] = Math.min(GEAR_CAPS[key] ?? 1, Math.round(Number(match[1]) * 100) / 1e4);
  }
  return { stat: out };
}
// 裝備在遊戲裡可能已經有另一個 ID（由裝備轉換器決定）；兩個 ID 都算。
const aliasFile = new URL("aliases-sets.json", data);
const alias = existsSync(aliasFile) ? JSON.parse(readFileSync(aliasFile, "utf8")).gear : {};
for (const set of gearSets) {
  const tiers = new Map(set.bonuses.map(({ pieces, effects }) => [pieces, [stats(effects)]]));
  for (const [count, parts] of Object.entries(GEAR_FX[set.id] ?? {})) tiers.set(Number(count), [...tiers.get(Number(count)) ?? [], ...parts]);
  sets.push({
    id: `gear_${set.id}`, kind: "gear", name: set.name,
    pieces: set.pieces.map(options => options.flatMap(({ id }) => alias[id] ? [id, alias[id]] : [id])),
    tiers: [...tiers].sort((a, b) => a[0] - b[0]).map(([n, parts]) => ({ n, parts })),
  });
}

const lines = (list, indent) => list.map(row => indent + row).join(",\n");
writeFileSync(new URL("sets-rules.js", data), `// 由 scripts/wiki/sets.mjs 產生，請勿手改。行為定義與換算公式見 scripts/wiki/sets-map.mjs。
export const CARD_SPECIALS = {
${lines(Object.entries(cards).map(([id, rule]) => `${id}: ${JSON.stringify(rule)}`), "  ")}
};
export const SETS = [
${lines(sets.map(set => JSON.stringify(set)), "  ")}
];
`);
console.log(`特殊能力 ${Object.keys(cards).length} 張、套裝 ${sets.length} 組（卡片 ${sets.filter(s => s.kind === "card").length}、裝備 ${sets.filter(s => s.kind === "gear").length}）`);
