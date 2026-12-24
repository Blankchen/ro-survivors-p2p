// 升星與打洞：和精煉一樣，失敗只消耗材料，裝備、卡片、寶石與等級都不變。
// 每失敗一次，這件裝備同一項的下次成功率 +10 個百分點，成功後歸零。舊存檔沒有這些欄位就當 0。
export const PITY = 10;
/** 第 1～5 星：累計增加的裝備倍率、基本成功率（%）、卡普拉點、神之金屬／鋁的數量。 */
export const STARS = Object.freeze([
  { bonus: .05, rate: 100, kafra: 1000, ore: 2 },
  { bonus: .10, rate: 80, kafra: 2500, ore: 4 },
  { bonus: .16, rate: 60, kafra: 5000, ore: 6 },
  { bonus: .23, rate: 40, kafra: 9000, ore: 8 },
  { bonus: .30, rate: 30, kafra: 15000, ore: 10 },
]);
/** 多打的第 1、2 個卡片孔。 */
export const HOLES = Object.freeze([
  { rate: 70, kafra: 3000, ore: 5 },
  { rate: 40, kafra: 12000, ore: 15 },
]);
/** 一件裝備的卡片孔總上限（原有＋多打的）。 */
export const socketCap = slot => slot === "weapon" ? 5 : 3;

const KINDS = { star: { steps: STARS, fails: "starFails" }, holes: { steps: HOLES, fails: "holeFails" } };
const whole = (value, max) => Number.isInteger(value) ? Math.min(max, Math.max(0, value)) : 0;

export const stars = item => whole(item?.star, STARS.length);
export const holes = item => whole(item?.holes, HOLES.length);
export const starBonus = item => STARS[stars(item) - 1]?.bonus ?? 0;
export const level = (item, kind) => kind === "star" ? stars(item) : holes(item);
export const fails = (item, kind) => whole(item?.[KINDS[kind].fails], 9);
export const enhanced = item => stars(item) > 0 || holes(item) > 0;

/** 下一步的費用與實際成功率；已經到頂時回傳 null。def 是裝備定義。 */
export function next(item, kind, def) {
  if (!item || !def || def.starter) return null;
  if (kind === "holes" && item.cards.length >= socketCap(def.slot)) return null;
  const step = KINDS[kind].steps[level(item, kind)];
  if (!step) return null;
  const chance = Math.min(100, step.rate + PITY * fails(item, kind));
  return { ...step, level: level(item, kind) + 1, chance, triesLeft: 1 + Math.ceil((100 - chance) / PITY) };
}

/** 做一次並直接改 item，回傳是否成功。材料由呼叫端檢查與扣除。 */
export function attempt(item, kind, def, random = Math.random) {
  const step = next(item, kind, def);
  if (!step) return false;
  const key = KINDS[kind].fails;
  if (random() * 100 >= step.chance) { item[key] = fails(item, kind) + 1; return false; }
  item[kind] = step.level;
  delete item[key];
  if (kind === "holes") item.cards = [...item.cards, null];
  return true;
}
