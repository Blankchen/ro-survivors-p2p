// 掉落機率：打倒一隻時，每件裝備與卡片至少拿到一次的機率。只負責計算，畫面共用同一份。
// 以單人、一般難度為準；規則要和主程式的 dropEnemyGear、dropExtraGear、guaranteeBossGear 一致。
import { extraGearOdds, SECOND_CARD } from "./index.js";

/** Map<裝備 ID, 機率>。table 是怪物的掉落表，chance(id, rate, boss) 是遊戲的單件機率。 */
export function gearRates(table, def, chance) {
  const rates = new Map();
  if (!table?.length) return rates;
  const boss = !!def?.boss, own = table.filter(row => !row.extra), extra = extraGearOdds(table, def ?? {}, 1, chance);
  if (!boss) {
    for (const row of own) rates.set(row.id, Math.min(1, chance(row.id, row.rate, false) * 2));
    for (const [id, p] of extra) rates.set(id, p);
    return rates;
  }
  // 首領：每次判定最多一件，中了再依權重挑。
  const weights = own.map(row => chance(row.id, row.rate, true)), sum = weights.reduce((a, b) => a + b, 0);
  const hit = own.length ? Math.min(1, def.gearRollChance ?? 1 - weights.reduce((p, w) => p * (1 - Math.min(1, w)), 1)) : 0;
  const rolls = Math.max(1, def.lootRolls ?? 1);
  own.forEach((row, i) => rates.set(row.id, 1 - (1 - hit * weights[i] / sum) ** rolls));
  for (const [id, p] of extra) rates.set(id, p);
  // 一件都沒掉時補一件。
  const none = (1 - hit) ** rolls * (1 - [...extra.values()].reduce((a, b) => a + b, 0));
  const all = table.map(row => chance(row.id, row.rate, true)), total = all.reduce((a, b) => a + b, 0);
  table.forEach((row, i) => rates.set(row.id, rates.get(row.id) + none * all[i] / total));
  return rates;
}

/** MVP 卡片的機率：第 1 階關卡 5%，每高一階多 1%；再乘上難度倍率，每勾一項挑戰多 25%，最高 50%。 */
export const MVP_CARD = Object.freeze({ base: .05, perTier: .01, perChallenge: .25, max: .5 });
export const mvpCardBase = tier => MVP_CARD.base + MVP_CARD.perTier * Math.max(0, (tier ?? 1) - 1);
export const mvpCardRate = (tier, multiplier = 1, challenges = 0) =>
  Math.min(MVP_CARD.max, mvpCardBase(tier) * multiplier * (1 + MVP_CARD.perChallenge * challenges));

/** Map<卡片 ID, 機率>。first 是這隻怪原本的卡，extras 是同一隻怪的其他卡，base 是基礎掉卡率。 */
export function cardRates(first, extras, base) {
  const rates = new Map(first ? [[first, base]] : []);
  for (const card of extras ?? []) rates.set(card.id, base * (card.second ? SECOND_CARD : 1));
  return rates;
}

/** 機率文字：越小的機率保留越多小數。 */
export function rateText(p, locale) {
  const digits = p >= .1 ? 0 : p >= .01 ? 1 : p >= .001 ? 2 : 3;
  return `${(p * 100).toLocaleString(locale, { maximumFractionDigits: digits })}%`;
}
