// wiki 的卡片與裝備：登錄、圖示與外觀、掉落。資料由 scripts/wiki/items.mjs 產生。
//
// 給之後新增怪物的人：
//   怪物用 wiki 的 ID 登錄（或在 aliases 寫 { wikiId: gameId }），登錄後呼叫一次
//     linkMonsterDrops(["scorpion", "hode"]);            // ID 與 wiki 相同
//     linkMonsterDrops(["my_hode"], { hode: "my_hode" }); // 用了別的 ID
//   就會補上它的卡片與裝備掉落。不給參數＝檢查目前登錄的全部怪物；重複呼叫不會重複加，
//   之後才補上的對照也會生效。有 aliases-stages.json 時直接傳它的 monsters：linkMonsterDrops(undefined, aliases.monsters)。
//   經由 extensions 的 monsters 欄位登錄的怪物不必呼叫，主程式載入完 MOD 後會自動檢查一次。
//   怪物若已有自己的掉落表，原有的列完全不動，只在後面附加。

import { cardImage } from "./card-art.js";
import { onStageMonster } from "../stages/drops.js";

const FILES = { cards: "items-cards", gear: "items-gear", drops: "items-drops", aliases: "aliases-items", sources: "items-sources" };

export async function loadItemData(fetcher = fetch) {
  const read = async name => {
    const url = new URL(`../data/${name}.json`, import.meta.url);
    for (let attempt = 0; ; attempt++) {
      try {
        const response = await fetcher(url);
        if (!response.ok) throw Error(`${name}: HTTP ${response.status}`);
        return await response.json();
      } catch (error) { if (attempt) throw error; }
    }
  };
  const names = Object.keys(FILES), data = await Promise.all(names.map(name => read(FILES[name])));
  return Object.fromEntries(names.map((name, i) => [name, data[i]]));
}

// 主程式一載入就開始下載，和其他啟動檔並行；失敗留給 installItems 的呼叫端處理。
export const itemData = globalThis.document?.documentElement ? loadItemData() : null;
itemData?.catch(() => {});

/** 分身要補上原型掉落的關卡：螞蟻地獄・女王巢穴、幽冥幻境・時之迴廊。 */
const VARIANT_DROPS = ["c5_anthell_", "bd1_phant_b_"];

let state = null;
export const contentItems = () => state;

/** 登錄全部卡片與裝備。要在讀取存檔之前做，否則存檔裡的新裝備會被當成不認得的東西。 */
export function installItems(tables, data) {
  if (state) return state;
  const { gear, cards, innate, names } = tables;
  for (const item of data.gear) if (gear[item.id]) throw Error(`裝備 ID 重複：${item.id}`);
  for (const card of data.cards) {
    if (cards[card.id]) throw Error(`卡片 ID 重複：${card.id}`);
    for (const { stat } of card.effects) if (!tables.bonuses[stat]) throw Error(`不支援的屬性：${card.id} ${stat}`);
  }
  for (const item of data.gear) {
    const extra = { wiki: true };
    for (const key of ["wtype", "jobs", "gender", "rare", "base"]) if (item[key] !== undefined) extra[key] = item[key];
    tables.addGear(item.id, item.slot, 0, [], extra);
    innate[item.id] = item.star;
    names[item.nameEn] ??= item.name;
  }
  for (const card of data.cards) {
    tables.addCard(card.id, card.monsterId, card.slot, card.tier, card.effects.map(({ stat, value }) => tables.bonuses[stat](value)));
    names[card.nameEn] ??= card.name;
  }
  const rows = new Map(), cardsOf = new Map();
  const add = (map, key, value) => map.has(key) ? map.get(key).push(value) : map.set(key, [value]);
  for (const item of data.gear) for (const { monsterId, rate } of item.sources) add(rows, monsterId, { id: item.id, rate });
  const known = new Map();
  for (const [monster, list] of Object.entries(data.drops)) known.set(monster, list.map(([id, rate]) => ({ id, rate })));
  for (const card of data.cards) add(cardsOf, card.monsterId, card);
  state = {
    tables, data, rows, known, cardsOf, linked: new Set(), extraCards: new Map(), variants: new Map(),
    aliases: Object.fromEntries(Object.entries(data.aliases).filter(([id]) => !/^\d+$/.test(id))),
    gear: new Set(data.gear.map(item => item.id)), cards: new Set(data.cards.map(card => card.id)),
  };
  // 這兩張圖的怪物是分身（例 c5_anthell_andre），掉它 wiki 原型的卡片與裝備。其他關卡的掉落不變。
  onStageMonster(({ id, wikiId }) => { if (wikiId && wikiId !== id && VARIANT_DROPS.some(stage => id.startsWith(stage))) state.variants.set(id, wikiId); });
  return state;
}

/** 名稱、圖示、外觀。沒有自己的圖就借用同部位的，介面不會出現破圖。 */
export function installItemArt(manifest) {
  const { data, tables } = state, { items, cards, equipment } = manifest;
  for (const item of data.gear) {
    const like = items[item.like];
    if (items[item.id]) tables.names[items[item.id].name] ??= item.name;
    else items[item.id] = { name: item.nameEn, icon: like.icon, ...(like.art ? { art: like.art } : {}) };
    if (item.slot.startsWith("head") && equipment?.headgear?.[item.like]) equipment.headgear[item.id] ??= equipment.headgear[item.like];
    const looks = item.slot === "weapon" ? equipment?.weapons : item.slot === "shield" ? equipment?.shields : null;
    for (const genders of Object.values(looks ?? {})) for (const table of Object.values(genders)) {
      if (table[item.like] !== undefined) table[item.id] ??= table[item.like];
    }
  }
  for (const card of data.cards) {
    cards[card.id] ??= { name: card.nameEn, image: cardImage(card) };
  }
}

/** 替怪物補上掉落，回傳這次處理到的怪物 ID。用法見檔案開頭。 */
export function linkMonsterDrops(ids, aliases = {}) {
  if (!state) return [];
  const { tables, data, rows, known, cardsOf, linked, extraCards, variants } = state;
  Object.assign(state.aliases, aliases);
  const from = new Map();
  for (const [wiki, game] of Object.entries(state.aliases)) from.set(game, [...from.get(game) ?? [], wiki]);
  const done = [];
  for (const id of ids ?? Object.keys(tables.monsters)) {
    if (!tables.monsters[id]) throw Error(`怪物還沒登錄：${id}`);
    const wiki = [id, ...variants.has(id) ? [variants.get(id)] : [], ...from.get(id) ?? []].filter(name => !linked.has(`${id}/${name}`) && (rows.has(name) || known.has(name) || cardsOf.has(name)));
    if (!wiki.length) continue;
    for (const name of wiki) linked.add(`${id}/${name}`);
    done.push(id);
    const old = wiki.some(name => data.sources[name]?.[2]);
    const list = tables.gearDrops[id] ?? [], has = new Set(list.map(row => row.id)), added = [];
    for (const name of wiki) for (const row of [...(old ? [] : known.get(name) ?? []), ...rows.get(name) ?? []]) {
      if (has.has(row.id)) continue;
      has.add(row.id);
      added.push({ ...row });
    }
    // 新首領還沒有掉落表：整張表照遊戲原本的規則，每次最多一件。其餘一律走 rollExtraGear。
    const plain = !old && !list.length && !!tables.monsters[id].boss;
    if (added.length) tables.gearDrops[id] = [...list, ...added.map(row => plain ? row : { ...row, extra: true })];
    for (const name of wiki) for (const card of cardsOf.get(name) ?? []) {
      if (!card.second && !tables.cardDrops[id]) tables.cardDrops[id] = card.id;
      else if (tables.cardDrops[id] !== card.id) extraCards.set(id, [...extraCards.get(id) ?? [], card]);
    }
  }
  return done;
}

// 遊戲一般怪物多半掉 1～3 種裝備。wiki 有的怪列了四十幾種，逐件判定會多出十幾倍的裝備，
// 所以附加的列合成一次判定：總機率等於「補到三種」的份量（至少一種），中了再依掉率挑一件。
const MOB_KINDS = 3;

/** 附加掉落每件的機率 Map<裝備 ID, 機率>，加總就是這次判定的總機率。chance(id, rate, boss) 是遊戲的單件機率。 */
export function extraGearOdds(table, def, multiplier, chance) {
  const extra = table?.filter(row => row.extra);
  if (!extra?.length) return new Map();
  const boss = !!def.boss, weights = extra.map(row => chance(row.id, row.rate, boss));
  const total = weights.reduce((sum, w) => sum + w, 0);
  const kinds = boss ? 1 : Math.min(extra.length, Math.max(1, MOB_KINDS - (table.length - extra.length)));
  // 一般怪物的單件機率在遊戲裡會再乘 2，這裡一致。
  const odds = total / extra.length * kinds * multiplier * (boss ? 1 : 2);
  const hit = Math.min(1, odds, def.gearRollChance ?? 1);
  return new Map(extra.map((row, i) => [row.id, hit * weights[i] / total]));
}

/** 附加掉落的判定，回傳裝備 ID 或 null。與原有掉落各自獨立，不會稀釋它。 */
export function rollExtraGear(table, def, multiplier, random, chance) {
  const odds = extraGearOdds(table, def, multiplier, chance);
  if (!odds.size) return null;
  const hit = [...odds.values()].reduce((sum, p) => sum + p, 0);
  if (random() >= hit) return null;
  let at = random() * hit;
  for (const [id, p] of odds) if ((at -= p) < 0) return id;
  return [...odds.keys()].at(-1);
}

// 活動卡沒有自己的怪，掛在同名怪物上，機率是一般卡片的五分之一。
export const SECOND_CARD = .2;

/** 同一隻怪的第二張以後的卡片，各自獨立判定。 */
export function rollExtraCards(monster, chance, random) {
  const list = chance > 0 && state?.extraCards.get(monster);
  return list ? list.filter(card => random() < chance * (card.second ? SECOND_CARD : 1)).map(card => card.id) : [];
}
