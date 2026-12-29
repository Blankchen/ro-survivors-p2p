// 聖物圖鑑：30 件聖物各有兩個指定的關卡主王會掉；圖鑑記住曾經拿到過哪些，賣掉或交易出去也算收集過。
import { ORDER } from "../stages/chapters.js";
import { LEGENDS, legendOf } from "./legends.js";

// 第 2 章起才會掉聖物。每件一個前段來源、一個後段來源。
const FROM = ORDER.indexOf("geffen"), DROPS = ORDER.slice(FROM), SPLIT = DROPS.indexOf("c3_amatsu"), EARLY = DROPS.slice(0, SPLIT), LATE = DROPS.slice(SPLIT);
const SOURCES = new Map(LEGENDS.map(({ itemId }, i) => [itemId, Object.freeze([EARLY[i % EARLY.length], LATE[i * 7 % LATE.length]])]));
export const sourcesOf = itemId => SOURCES.get(itemId) ?? [];
/** 這一關的主王會掉哪些聖物。 */
export const relicsAt = stage => LEGENDS.filter(({ itemId }) => sourcesOf(itemId).includes(stage));

export const collected = stash => LEGENDS.filter(({ itemId }) => stash?.relics?.[itemId]).map(({ itemId }) => itemId);
export const missing = (stash, list = LEGENDS) => list.filter(({ itemId }) => !stash?.relics?.[itemId]);
/** 背包裡的聖物記進圖鑑；每次存倉庫時呼叫。 */
export function sync(stash) {
  for (const item of stash.inventory ?? []) {
    const legend = item.affixes?.length ? legendOf(item) : undefined;
    if (legend && !stash.relics?.[legend.itemId]) stash.relics = { ...stash.relics, [legend.itemId]: 1 };
  }
  return stash;
}
/** 打贏時的掉落率：這一關還有沒收集到的就高很多，收齊後回到一般機率。any 是過關後第 2 波起每一關都有的機率。 */
export const dropChance = ({ win, stash, stage, loot = 1, base, any = 0 }) => win ? Math.max(base, any, missing(stash, relicsAt(stage)).length ? Math.min(.4, .12 * loot) : 0) : base;

const one = (list, random) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];
/** 掉哪一件：先挑沒收集過的，再挑自己職業能穿的。stage 省略就是全部；wide 是這一關收齊了就改給別關沒收集過的。 */
export function choose(stash, { stage, wide = false, wearable = () => true, random = Math.random } = {}) {
  const own = stage ? relicsAt(stage) : [], pool = own.length && !(wide && !missing(stash, own).length) ? own : LEGENDS;
  const fresh = missing(stash, pool), list = fresh.length ? fresh : pool, fits = list.filter(({ itemId }) => wearable(itemId));
  return one(fits.length ? fits : list, random);
}
export const validRelics = relics => relics !== null && typeof relics === "object" && !Array.isArray(relics) && Object.entries(relics).every(([id, on]) => /^\d+$/.test(id) && on === 1);
