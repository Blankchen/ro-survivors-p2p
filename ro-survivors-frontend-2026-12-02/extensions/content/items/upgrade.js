// 強化：以前的衝裝（refine）與升星（star）合成一個等級。
// 存檔仍分開記 refine 與 star，舊裝備的能力完全不變，也不用轉檔；畫面上只顯示兩項相加的 +N。
// 往上強化時先補較低的那一項，所以新裝備會輪流加，費用與成功率沿用原本兩張表。
// 飾品、頭飾中段與下段只有 star，最高 +10；其他裝備最高 +20。
import { chance, triesLeft, fails, RATES } from "./refine.js";
import { stars, starFails, STARS } from "./enhance.js";
import { REFINE_COST } from "./medals.js";

const MAX = RATES.length;
export const refines = item => Number.isInteger(item?.refine) ? Math.min(MAX, Math.max(0, item.refine)) : 0;
export const level = item => refines(item) + stars(item);
/** full：這件裝備兩項都能加；false 是飾品與頭飾中下段。 */
export const top = full => full ? MAX + STARS.length : STARS.length;

/** 下一級加的是哪一項、費用與成功率；到頂回傳 null。 */
export function next(item, full) {
  const r = refines(item), s = stars(item), kind = full && r < MAX && (r <= s || s >= STARS.length) ? "refine" : s < STARS.length ? "star" : null;
  if (!kind) return null;
  const at = (kind === "refine" ? r : s) + 1, failed = kind === "refine" ? fails(item) : starFails(item);
  return { kind, at, failed, level: r + s + 1, base: RATES[at - 1], chance: chance(at, failed), triesLeft: triesLeft(at, failed), medals: kind === "refine" ? REFINE_COST[at - 1] : STARS[at - 1].medals };
}
/** 加了這一級之後的樣子，不改原本的 item。 */
export function raised(item, full) {
  const step = next(item, full);
  if (!step) return item;
  const after = { ...item, [step.kind]: step.at };
  delete after[step.kind === "refine" ? "refineFails" : "starFails"];
  return after;
}
/** 從現在到 goal 的每一級；沒給 goal 就到頂。 */
export function steps(item, full, goal = Infinity) {
  const list = [];
  for (let at = item, step = next(at, full); step && step.level <= goal; at = raised(at, full), step = next(at, full)) list.push(step);
  return list;
}
/** 從現在開始一定不會失敗的最高等級。 */
export function safeLevel(item, full) {
  let safe = level(item);
  for (const step of steps(item, full)) { if (step.base < 100) break; safe = step.level; }
  return safe;
}
/** 強化一次並直接改 item，回傳是否成功；失敗只記次數。勳章由呼叫端扣。成功後自動保護，不會被大量賣掉。 */
export function attempt(item, full, random = Math.random) {
  const step = next(item, full);
  if (!step) return false;
  const count = step.kind === "refine" ? "refineFails" : "starFails";
  if (random() * 100 >= step.chance) { item[count] = step.failed + 1; return false; }
  item[step.kind] = step.at;
  delete item[count];
  item.safe = true;
  return true;
}
