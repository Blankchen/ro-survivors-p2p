// 換裝搬家：把舊裝備的強化等級搬到同部位的新裝備，舊裝備會消失。
import { stars } from "./enhance.js";
import { level, refines } from "./upgrade.js";

/** 強化 +9 以上搬過去扣 1 級，+8 以下不扣（本來就必成）。 */
export const movedRefine = from => level(from) >= 9 && refines(from) >= 5 ? refines(from) - 1 : refines(from);

/** 搬過去之後新裝備的 refine 與 star；兩項都不會比原本低，沒有任何一項變高就回傳 null。canRefine：飾品與頭飾中下段只有 star。 */
export function outcome(from, to, canRefine) {
  const had = { refine: refines(to), star: stars(to) };
  const next = { refine: canRefine ? Math.max(had.refine, movedRefine(from)) : had.refine, star: Math.max(had.star, stars(from)) };
  return next.refine > had.refine || next.star > had.star ? next : null;
}

/** 直接改 to，回傳是否有變化。舊裝備由呼叫端移除。 */
export function moveUpgrades(from, to, canRefine) {
  const next = outcome(from, to, canRefine);
  if (!next) return false;
  if (next.refine > (to.refine ?? 0)) { to.refine = next.refine; delete to.refineFails; }
  if (next.star > stars(to)) { to.star = next.star; delete to.starFails; }
  to.safe = true;
  return true;
}
