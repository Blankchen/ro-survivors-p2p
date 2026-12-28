// 強化：以前的衝裝（refine）與升星（star）合成一個等級。
// 存檔仍分開記 refine 與 star，舊裝備的能力完全不變，也不用轉檔；畫面上只顯示兩項相加的 +N。
// 往上強化時先補較低的那一項，所以新裝備會輪流加；成功率與失敗掉級看兩項相加的等級（refine.js）。
// 飾品、頭飾中段與下段只有 star，最高 +10；其他裝備最高 +20。
import { chance, afterFail } from "./refine.js";
import { stars, STARS } from "./enhance.js";
import { REFINE_COST } from "./medals.js";

const MAX = REFINE_COST.length;
export const refines = item => Number.isInteger(item?.refine) ? Math.min(MAX, Math.max(0, item.refine)) : 0;
export const level = item => refines(item) + stars(item);
/** full：這件裝備兩項都能加；false 是飾品與頭飾中下段。 */
export const top = full => full ? MAX + STARS.length : STARS.length;

/** 下一級加的是哪一項、費用、成功率與失敗後的等級（fallen）；到頂回傳 null。 */
export function next(item, full) {
  const r = refines(item), s = stars(item), kind = full && r < MAX && (r <= s || s >= STARS.length) ? "refine" : s < STARS.length ? "star" : null;
  if (!kind) return null;
  const at = (kind === "refine" ? r : s) + 1, now = r + s;
  return { kind, at, level: now + 1, fallen: afterFail(now, full), chance: chance(now + 1, full), medals: kind === "refine" ? REFINE_COST[at - 1] : STARS[at - 1].medals };
}
/** 加了這一級之後的樣子，不改原本的 item。 */
export function raised(item, full) {
  const step = next(item, full);
  if (!step) return item;
  return clean({ ...item, [step.kind]: step.at });
}
// 舊版累積的失敗次數不再使用，動到那件裝備時順手拿掉。
function clean(item) { delete item.refineFails; delete item.starFails; return item; }
/** 掉 1 級之後的樣子：拿掉的就是下次成功會補回來的那一項。 */
export function lowered(item, full) {
  const r = refines(item), s = stars(item);
  if (!(r + s)) return item;
  const kind = full && r > 0 && (r === s + 1 || r < s || !s) ? "refine" : "star";
  return clean({ ...item, [kind]: (kind === "refine" ? r : s) - 1 });
}
/** 失敗一次之後的樣子。 */
export const failed = (item, full) => next(item, full)?.fallen < level(item) ? lowered(item, full) : clean({ ...item });
/** 強化到 goal 平均要幾枚勳章，掉級後補回來的也算。 */
export function averageCost(item, full, goal) {
  const once = piece => { const step = next(piece, full), miss = 1 - step.chance / 100; return (step.medals + (miss && step.fallen < level(piece) ? miss * once(lowered(piece, full)) : 0)) / (1 - miss); };
  let total = 0;
  for (let at = item, step = next(at, full); step && step.level <= goal; at = raised(at, full), step = next(at, full)) total += once(at);
  return total;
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
  for (const step of steps(item, full)) { if (step.chance < 100) break; safe = step.level; }
  return safe;
}
/** 強化一次並直接改 item，回傳是否成功；失敗可能掉 1 級，不會損壞。勳章由呼叫端扣。成功後自動保護，不會被大量賣掉。 */
export function attempt(item, full, random = Math.random) {
  const step = next(item, full);
  if (!step) return false;
  if (random() * 100 >= step.chance) { Object.assign(clean(item), failed(item, full)); return false; }
  clean(item)[step.kind] = step.at;
  item.safe = true;
  return true;
}
