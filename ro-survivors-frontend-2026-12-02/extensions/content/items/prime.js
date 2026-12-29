// 極品詞條：史詩以上的裝備掉落時，有機會其中一條是標準值的 1.5 倍。只能靠掉落，通貨石做不出來，也不會把它換掉。
// 雙極品（兩條都是 1.5 倍）過關後第 3 波起才會掉，機率見 difficulty.js。
// 不另外記欄位，由數值辨認（神聖石最高只到 1.25 倍），所以存檔、匯出與交易都不必改格式。
import { UNIT, byAffixes } from "./legends.js";

export const PRIME_CHANCE = .05;
export const PRIME_TIMES = 1.5;
export const PRIME_QUALITY = 3;
export const MARK = "✦";

/** 數值是標準值的幾倍；技能與不認得的詞條沒有標準值，回傳 0。 */
const times = ({ stat, value }, tier) => stat !== "skill" && Object.hasOwn(UNIT, stat) ? value / (UNIT[stat] * Math.max(1, tier || 1)) : 0;
const near = (a, b) => Math.abs(a - b) < .02;

/** 極品詞條在哪幾條。聖物裝備的固定詞條不算。 */
export const primeLines = (affixes, tier) => !affixes?.length || byAffixes(affixes) ? [] : affixes.flatMap((affix, i) => near(times(affix, tier), PRIME_TIMES) ? [i] : []);
/** 第一條極品詞條的位置；沒有就是 -1。 */
export const primeIndex = (affixes, tier) => primeLines(affixes, tier)[0] ?? -1;
/** 名稱後面的記號：一條一個。 */
export const marks = (affixes, tier) => MARK.repeat(primeLines(affixes, tier).length);

/** 掉落時擲一次，回傳新的詞條；沒中就原樣傳回。twice 是中了之後變成兩條的機率。 */
export function rollPrime(affixes, quality, tier, random = Math.random, { chance = PRIME_CHANCE, twice = 0 } = {}) {
  if (!(quality >= PRIME_QUALITY) || random() >= chance) return affixes;
  const able = affixes.flatMap((affix, i) => near(times(affix, tier), 1) ? [i] : []), hit = new Set();
  const lines = twice > 0 && random() < twice ? 2 : 1;
  while (able.length && hit.size < lines) hit.add(able.splice(Math.min(able.length - 1, Math.floor(random() * able.length)), 1)[0]);
  if (!hit.size) return affixes;
  return affixes.map((affix, i) => hit.has(i) ? { ...affix, value: Number((UNIT[affix.stat] * Math.max(1, tier || 1) * PRIME_TIMES).toFixed(3)) } : affix);
}
