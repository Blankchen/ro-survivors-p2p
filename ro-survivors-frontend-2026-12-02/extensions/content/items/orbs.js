// 通貨石：打關卡會掉，用來改造自己打到的裝備。概念參考 Path of Exile 的通貨，種類與機率是自己定的。
// 記在共用倉庫的 materials 裡（和遠征勳章一樣），存檔、匯出與雲端備份不用另外處理。
import { legendOf, legendAffixes, byAffixes, UNIT } from "./legends.js";
import { primeIndex } from "./prime.js";

export const EPIC = 3;
/** rate：在第 1 階、標準難度打贏一場平均掉幾顆；from：第幾階關卡起才會掉。 */
export const ORBS = Object.freeze({
  orb_alchemy: { rate: 1.2, from: 1, color: "#e8b93c" },
  orb_chaos: { rate: 3, from: 1, color: "#b05a3c" },
  orb_divine: { rate: .7, from: 2, color: "#5fb8b0" },
  orb_essence: { rate: .6, from: 2, color: "#7fb24a" },
  orb_exalt: { rate: .3, from: 3, color: "#6a8fe0" },
  orb_annul: { rate: .25, from: 3, color: "#8a93a5" },
  orb_fate: { rate: .05, from: 4, color: "#a04fd0" },
});
export const isOrb = id => Object.hasOwn(ORBS, id);
export const held = (stash, id) => Math.max(0, Math.floor(stash?.materials?.[id] ?? 0));
export const icon = id => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="${ORBS[id].color}" stroke="#3a2a18" stroke-width="1.5"/><path d="M12 5l5 7-5 7-5-7z" fill="#fff" fill-opacity=".55"/><ellipse cx="8.5" cy="7" rx="3" ry="1.8" fill="#fff" fill-opacity=".7"/></svg>`)}`;

const FULL_RUN = 600;
/** 一場算幾份：打滿並打贏是 1，沒打贏減半，不到一分鐘沒有。 */
export function runShare({ win, time }) {
  if (!win && time < 60) return 0;
  return Math.min(1, Math.max(0, time) / FULL_RUN) * (win ? 1 : .5);
}
/** 無限塔每 10 層算一份，階級照塔的裝備階級。 */
export const towerRun = (cleared, tier) => ({ share: Math.max(0, Math.floor(cleared) || 0) / 10, tier });

/** 這一場掉的通貨石 { id: 數量 }，沒掉的不列。 */
export function rollOrbs({ share, tier = 1, loot = 1 }, random = Math.random) {
  const won = {};
  for (const [id, { rate, from }] of Object.entries(ORBS)) {
    if (tier < from || !(share > 0)) continue;
    const mean = rate * share * loot * (1 + .15 * (tier - 1)), count = Math.floor(mean) + (random() < mean % 1 ? 1 : 0);
    if (count) won[id] = count;
  }
  return won;
}
/** 直接掉一件聖物裝備的機率。 */
export const legendChance = ({ share, tier = 1, loot = 1 }) => tier < 3 || !(share > 0) ? 0 : Math.min(.15, .02 * share * loot * (1 + .1 * (tier - 3)));

export function add(stash, won) {
  for (const [id, count] of Object.entries(won)) stash.materials = { ...stash.materials, [id]: held(stash, id) + count };
}
/** 一次扣 count 顆；不夠就一顆都不扣。 */
export function spend(stash, id, count = 1) {
  const left = held(stash, id) - count;
  if (!(count > 0) || !(left >= 0)) return false;
  stash.materials = { ...stash.materials, [id]: left };
  if (!left) delete stash.materials[id];
  return true;
}

/** 一次用幾顆：混沌石每保留一條多用 1 顆。keep 是保留的詞條位置。 */
export const cost = (id, keep) => id === "orb_chaos" ? 1 + (keep?.length ?? 0) : 1;

/** 神聖石重擲的範圍，相對於標準值（剛掉下來的一般詞條就是標準值）。 */
export const DIVINE = Object.freeze({ min: .85, max: 1.25 });
// 技能詞條不跟階級走，掉下來就是 .1～.2，所以另訂範圍，以 .2 當 100%。
const SKILL = Object.freeze({ unit: .2, min: .1, max: .24 });
const round = value => Number(value.toFixed(3));
/** 這種詞條的標準值與重擲上下限；不認得的詞條回傳 null。 */
function span(stat, tier = 1) {
  if (stat === "skill") return SKILL;
  if (!Object.hasOwn(UNIT, stat)) return null;
  const unit = UNIT[stat] * Math.max(1, tier);
  return { unit, min: unit * DIVINE.min, max: unit * DIVINE.max };
}
/** 數值是標準值的百分之幾；不認得的詞條回傳 null。 */
export function lineRate(affix, tier) {
  const range = span(affix.stat, tier);
  return range && Math.round(affix.value / range.unit * 100);
}
/** 重擲一條的數值。不認得的、或已超過上限的（活動裝、極品詞條）原樣傳回，免得越洗越差。 */
function divine(affix, tier, random) {
  const range = span(affix.stat, tier);
  if (!range || !(affix.value <= round(range.max))) return affix;
  return { ...affix, value: round(range.min + (range.max - range.min) * random()) };
}

const key = affix => `${affix.stat}:${affix.skill ?? ""}`;
const list = affixes => affixes.map(key).join();
/** 崇高石多加的條數。natural 是這個品質原本的條數。 */
export const extraLines = (item, natural) => Math.max(0, (item.affixes?.length ?? 0) - natural);

/** 聖物最高到第幾階。 */
export const RELIC_TIER = 8;
/** 這件裝備能不能用這種通貨石。natural(quality) 回傳該品質的詞條數；top 是打過的最高階級，命運石只能把聖物升到那裡。聖物只能靠掉落，做不出來。 */
export function usable(id, item, def, natural, top = 0) {
  const quality = item.quality ?? 0;
  if (!def || def.starter) return false;
  if (legendOf(item)) return id === "orb_fate" && item.tier < Math.min(top, RELIC_TIER);
  if (id === "orb_alchemy") return quality < EPIC;
  if (id === "orb_chaos" || id === "orb_divine" || id === "orb_essence") return quality > 0 && !!item.affixes?.length;
  if (quality < EPIC) return false;
  if (id === "orb_annul") return item.affixes?.length >= 2;
  return id === "orb_exalt" && extraLines(item, natural(quality)) < 1;
}

function extra(taken, roll, random) {
  const used = new Set(taken.map(key));
  for (let n = 0; n < 100; n++) {
    const fresh = roll().filter(affix => !used.has(key(affix)));
    if (fresh.length) return fresh[Math.floor(random() * fresh.length)];
  }
  return null;
}

/** 整組重抽。崇高石加的那一條會跟著重抽，不會不見。 */
function reroll(item, draw, random) {
  const affixes = draw();
  if (extraLines(item, affixes.length)) { const more = extra(affixes, draw, random); if (more) affixes.push(more); }
  return affixes;
}

/** 留著 keeps 這幾個位置、其他重抽；湊不出不重複的組合就回傳 null。 */
function rerollAround(item, keeps, draw, random) {
  const kept = keeps.map(i => item.affixes[i]), fresh = draw(), affixes = [], used = new Set(kept.map(key));
  // 剝離過的裝備會補回原本的條數；崇高石多加的條數照舊。
  const count = Math.max(item.affixes.length, fresh.length);
  for (let i = 0; i < count; i++) {
    const stays = keeps.includes(i);
    let line = stays ? item.affixes[i] : fresh[i];
    // 每個位置能抽到的種類不同，撞到時先重抽同一個位置；那個位置只剩重複的種類才改抽任意一條。
    for (let n = 0; n < 100 && !stays && i < fresh.length && used.has(key(line)); n++) line = draw()[i];
    if (!stays && (!line || used.has(key(line)))) line = extra([...kept, ...affixes], draw, random);
    if (!line) return null;
    used.add(key(line));
    affixes.push(line);
  }
  return affixes;
}

/** 精髓石能指定的詞條種類，照 key 排序。roll() 產生一組這件裝備的新詞條；技能與普攻詞條不列，種類太多又太少見。 */
export function essenceChoices(roll, draws = 400) {
  const found = new Map();
  for (let n = 0; n < draws; n++) for (const affix of roll()) if (affix.stat !== "skill" && affix.stat !== "basic" && !found.has(key(affix))) found.set(key(affix), affix);
  return [...found.keys()].sort().map(id => found.get(id));
}

/**
 * 使用一顆並直接改 item，回傳是否成功；失敗時不改 item。材料由呼叫端檢查與扣除。
 * roll(quality) 產生一組新詞條；sockets(itemId, quality) 是品質自帶的卡片孔；ilvl(tier) 是該階的物品等級，命運石升階時用。
 * 極品詞條一律留著。
 * keep 是混沌石要留住的詞條位置陣列（顆數見 cost），至少要留一條可以重抽；want 是精髓石指定的詞條，格式 "stat:skill"，不是技能時冒號後留空。
 */
export function apply(id, item, { roll, sockets, ilvl, keep, want, tier = 1, random = Math.random }) {
  const quality = item.quality ?? 0, lines = item.affixes ?? [], draw = () => roll(quality), prime = primeIndex(lines, tier);
  let next = null;
  if (id === "orb_alchemy") next = { quality: EPIC, affixes: roll(EPIC) };
  else if (id === "orb_chaos" && (keep?.length || prime >= 0)) {
    const keeps = [...new Set([...keep ?? [], prime])].filter(i => i !== -1 || keep?.includes(i));
    // 剝離到只剩極品詞條時沒有保留別條，照樣可以補回其他詞條。
    if (keep?.length && (keeps.some(i => !Number.isInteger(i) || !lines[i]) || keeps.length >= lines.length)) return false;
    const others = affixes => list(affixes.filter((_, i) => !keeps.includes(i)));
    for (let n = 0; n < 50 && (!next || others(next.affixes) === others(lines)); n++) {
      const affixes = rerollAround(item, keeps, draw, random);
      // 詞條組合和聖物一樣會被認成聖物，不能要。
      if (affixes && !byAffixes(affixes)) next = { affixes };
    }
  } else if (id === "orb_chaos") {
    for (let n = 0; n < 50 && (!next || list(next.affixes) === list(item.affixes)); n++) next = { affixes: reroll(item, draw, random) };
  } else if (id === "orb_essence") {
    if (prime >= 0 && key(lines[prime]) === want) return false;
    for (let n = 0; n < 600 && !next; n++) {
      const affixes = prime < 0 ? reroll(item, draw, random) : rerollAround(item, [prime], draw, random);
      if (affixes?.some(affix => key(affix) === want)) next = { affixes };
    }
  } else if (id === "orb_divine") {
    const affixes = lines.map(affix => divine(affix, tier, random));
    if (affixes.some((affix, i) => affix !== lines[i])) next = { affixes };
  } else if (id === "orb_annul") {
    const able = lines.flatMap((_, i) => i === prime ? [] : [i]), gone = able[Math.floor(random() * able.length)];
    if (lines.length > 1) next = { affixes: lines.filter((_, i) => i !== gone) };
  } else if (id === "orb_exalt") {
    const more = extra(lines, draw, random);
    if (more) next = { affixes: [...lines, more] };
  } else if (id === "orb_fate") {
    const legend = legendOf(item), up = tier + 1;
    if (legend && up <= RELIC_TIER) next = { tier: up, affixes: legendAffixes(legend, up), ...(ilvl ? { ilvl: ilvl(up) } : {}) };
  }
  if (!next) return false;
  // 品質提升後自帶的孔變多；已鑲的卡片都留著。
  const more = sockets(next.itemId ?? item.itemId, next.quality ?? quality) - sockets(item.itemId, quality);
  if (more > 0) next.cards = [...item.cards, ...Array(more).fill(null)];
  Object.assign(item, next);
  return true;
}
