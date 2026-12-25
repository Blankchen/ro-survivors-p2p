// 通貨石：打關卡會掉，用來改造自己打到的裝備。概念參考 Path of Exile 的通貨，種類與機率是自己定的。
// 記在共用倉庫的 materials 裡（和遠征勳章一樣），存檔、匯出與雲端備份不用另外處理。
import { legendOf, legendAffixes, LEGEND_QUALITY } from "./legends.js";

export const EPIC = 3;
/** rate：在第 1 階、標準難度打贏一場平均掉幾顆；from：第幾階關卡起才會掉。 */
export const ORBS = Object.freeze({
  orb_alchemy: { rate: .6, from: 1, color: "#e8b93c" },
  orb_chaos: { rate: 1.5, from: 1, color: "#b05a3c" },
  orb_exalt: { rate: .12, from: 3, color: "#6a8fe0" },
  orb_fate: { rate: .03, from: 4, color: "#a04fd0" },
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
/** 直接掉一件傳奇裝備的機率。 */
export const legendChance = ({ share, tier = 1, loot = 1 }) => tier < 3 || !(share > 0) ? 0 : Math.min(.15, .02 * share * loot * (1 + .1 * (tier - 3)));

export function add(stash, won) {
  for (const [id, count] of Object.entries(won)) stash.materials = { ...stash.materials, [id]: held(stash, id) + count };
}
export function spend(stash, id) {
  const left = held(stash, id) - 1;
  if (left < 0) return false;
  stash.materials = { ...stash.materials, [id]: left };
  if (!left) delete stash.materials[id];
  return true;
}

const key = affix => `${affix.stat}:${affix.skill ?? ""}`;
const list = affixes => affixes.map(key).join();
/** 崇高石多加的條數。natural 是這個品質原本的條數。 */
export const extraLines = (item, natural) => Math.max(0, (item.affixes?.length ?? 0) - natural);

/** 這件裝備能不能用這種通貨石。natural(quality) 回傳該品質的詞條數。 */
export function usable(id, item, def, natural, legends = 0) {
  const quality = item.quality ?? 0;
  if (!def || def.starter || legendOf(item)) return false;
  if (id === "orb_alchemy") return quality < EPIC;
  if (id === "orb_chaos") return quality > 0 && !!item.affixes?.length;
  if (quality < EPIC) return false;
  return id === "orb_exalt" ? extraLines(item, natural(quality)) < 1 : id === "orb_fate" && legends > 0;
}

function extra(taken, roll, random) {
  const used = new Set(taken.map(key));
  for (let n = 0; n < 100; n++) {
    const fresh = roll().filter(affix => !used.has(key(affix)));
    if (fresh.length) return fresh[Math.floor(random() * fresh.length)];
  }
  return null;
}

/**
 * 使用一顆並直接改 item，回傳是否成功；失敗時不改 item。材料由呼叫端檢查與扣除。
 * roll(quality) 產生一組新詞條；sockets(itemId, quality) 是品質自帶的卡片孔；legend 是命運石要變成的傳奇。
 */
export function apply(id, item, { roll, sockets, legend, tier = 1, random = Math.random }) {
  const quality = item.quality ?? 0;
  let next = null;
  if (id === "orb_alchemy") next = { quality: EPIC, affixes: roll(EPIC) };
  else if (id === "orb_chaos") {
    // 崇高石加的那一條會跟著重抽，不會不見。
    for (let n = 0; n < 50 && (!next || list(next.affixes) === list(item.affixes)); n++) {
      const affixes = roll(quality);
      if (extraLines(item, affixes.length)) { const more = extra(affixes, () => roll(quality), random); if (more) affixes.push(more); }
      next = { affixes };
    }
  } else if (id === "orb_exalt") {
    const more = extra(item.affixes ?? [], () => roll(quality), random);
    if (more) next = { affixes: [...item.affixes ?? [], more] };
  } else if (id === "orb_fate" && legend) next = { itemId: legend.itemId, quality: LEGEND_QUALITY, tier, affixes: legendAffixes(legend, tier) };
  if (!next) return false;
  // 品質提升後自帶的孔變多；已鑲的卡片都留著。
  const more = sockets(next.itemId ?? item.itemId, next.quality ?? quality) - sockets(item.itemId, quality);
  if (more > 0) next.cards = [...item.cards, ...Array(more).fill(null)];
  Object.assign(item, next);
  return true;
}
