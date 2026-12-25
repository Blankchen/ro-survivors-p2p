// 升星、打洞、洗鍊。規則參考漢斯版。升星與打洞收遠征勳章（medals.js），洗鍊收卡普拉點與礦石。
// 和漢斯版不同：升星失敗不掉星，改成每失敗一次下次成功率 +10 個百分點，成功後歸零；裝備、卡片與寶石都不會損壞。
// 舊存檔沒有這些欄位就當 0。
import { SOCKET_COST } from "./medals.js";

export const PITY = 10;
export const STAR_POWER = 1.05; // 每星 ×1.05，逐星相乘，再和精煉倍率相乘
/** 第 1～10 星：基本成功率（%）與每試一次的勳章數。 */
export const STARS = Object.freeze([
  ...[100, 100, 100, 100].map(rate => ({ rate, medals: 5 })),
  ...[90, 80, 60].map(rate => ({ rate, medals: 10 })),
  ...[40, 30, 20].map(rate => ({ rate, medals: 20 })),
]);
export const REFORGE = Object.freeze({ kafra: 2300, ore: 2 });
export const MAX_HOLES = 6;

/** 卡片孔總上限（品質自帶＋打的）。 */
export const socketCap = (slot, twoHanded = false) => slot === "weapon" ? twoHanded ? 6 : 5 : slot === "shield" ? 4 : 3;

const whole = (value, max) => Number.isInteger(value) ? Math.min(max, Math.max(0, value)) : 0;
export const stars = item => whole(item?.star, STARS.length);
export const holes = item => whole(item?.holes, MAX_HOLES);
export const starFails = item => whole(item?.starFails, 9);
export const starPower = item => STAR_POWER ** stars(item);

/** 下一星的費用與實際成功率；到頂或不能升時回傳 null。 */
export function nextStar(item, def) {
  const step = def && !def.starter && STARS[stars(item)];
  if (!step) return null;
  const chance = Math.min(100, step.rate + PITY * starFails(item));
  return { ...step, level: stars(item) + 1, chance, triesLeft: 1 + Math.ceil((100 - chance) / PITY) };
}
/** 下一個孔的費用，一定成功；每個孔一樣貴。 */
export function nextHole(item, def, twoHanded = false) {
  const count = item.cards.length + 1;
  if (!def || def.starter || holes(item) >= MAX_HOLES || count > socketCap(def.slot, twoHanded)) return null;
  return { medals: SOCKET_COST, level: count, chance: 100, triesLeft: 1 };
}

/** 升星一次並直接改 item，回傳是否成功。材料由呼叫端檢查與扣除。 */
export function starUp(item, def, random = Math.random) {
  const step = nextStar(item, def);
  if (!step) return false;
  if (random() * 100 >= step.chance) { item.starFails = starFails(item) + 1; return false; }
  item.star = step.level;
  delete item.starFails;
  return true;
}
export function punch(item, def, twoHanded = false) {
  if (!nextHole(item, def, twoHanded)) return false;
  item.holes = holes(item) + 1;
  item.cards = [...item.cards, null];
  return true;
}

const key = affix => `${affix.stat}:${affix.skill ?? ""}`;
/** 重抽第 index 條詞綴：roll() 產生一組同品質同階級的新詞綴，取同一個位置（崇高石多加的那條沒有對應位置，隨便取一條），一定換成別的種類，也不和其他條重複。
    找不到就回傳 null，不改裝備。 */
export function reforge(item, index, roll) {
  const old = item.affixes?.[index];
  if (!old) return null;
  const taken = new Set(item.affixes.map(key));
  for (let n = 0; n < 300; n++) {
    const fresh = roll(), affix = fresh[index] ?? fresh[n % (fresh.length || 1)];
    if (affix && !taken.has(key(affix))) {
      item.affixes = item.affixes.map((entry, i) => i === index ? affix : entry);
      return affix;
    }
  }
  return null;
}
