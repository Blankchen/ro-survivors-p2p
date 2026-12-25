// 極品詞條：史詩以上的裝備掉落時，有機會其中一條是標準值的 1.5 倍。只能靠掉落，通貨石與洗鍊都做不出來，也不會把它換掉。
// 不另外記欄位，由數值辨認（神聖石最高只到 1.25 倍），所以存檔、匯出與交易都不必改格式。
import { UNIT, byAffixes } from "./legends.js";

export const PRIME_CHANCE = .05;
export const PRIME_TIMES = 1.5;
export const PRIME_QUALITY = 3;
export const MARK = "✦";

/** 數值是標準值的幾倍；技能與不認得的詞條沒有標準值，回傳 0。 */
const times = ({ stat, value }, tier) => stat !== "skill" && Object.hasOwn(UNIT, stat) ? value / (UNIT[stat] * Math.max(1, tier || 1)) : 0;
const near = (a, b) => Math.abs(a - b) < .02;

/** 極品詞條在第幾條；沒有就是 -1。傳奇裝備的固定詞條不算。 */
export const primeIndex = (affixes, tier) => !affixes?.length || byAffixes(affixes) ? -1 : affixes.findIndex(affix => near(times(affix, tier), PRIME_TIMES));

/** 掉落時擲一次，回傳新的詞條；沒中就原樣傳回。 */
export function rollPrime(affixes, quality, tier, random = Math.random) {
  if (!(quality >= PRIME_QUALITY) || random() >= PRIME_CHANCE) return affixes;
  const able = affixes.flatMap((affix, i) => near(times(affix, tier), 1) ? [i] : []);
  if (!able.length) return affixes;
  const at = able[Math.min(able.length - 1, Math.floor(random() * able.length))];
  return affixes.map((affix, i) => i === at ? { ...affix, value: Number((UNIT[affix.stat] * Math.max(1, tier || 1) * PRIME_TIMES).toFixed(3)) } : affix);
}
