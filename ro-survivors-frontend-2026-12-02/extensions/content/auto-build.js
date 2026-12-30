// 自動配點：升級或轉職拿到的素質、天賦與星盤點數，照推薦直接點好。三個部分各有開關，自己動手改過就關掉那一部分。
// 存在 character.autoBuild = { stats, talents, stars, plan: 選過的推薦路線 }；沒有這個欄位的舊角色全部當成關。只會往上加，已經點的不動。
import { growBoard, treeOn } from "./jobs/state.js";

export const newAuto = () => ({ stats: true, talents: true, stars: true });
export const autoOn = (hero, part) => hero?.autoBuild?.[part] === true;

/** 主程式提供：stats(hero) 照推薦補素質；talents(hero) 只剩沒有星盤的初心者用得到。 */
let kit = { stats() {}, talents() {}, text: (en, zh) => zh };
export const installAutoBuild = parts => { kit = { ...kit, ...parts }; };
const FILL = { stats: hero => kit.stats(hero), talents: hero => { if (!treeOn(hero)) kit.talents(hero); }, stars: growBoard };

/** 把開著自動的部分補滿；升級、轉職後呼叫。 */
export function fillBuild(hero) { for (const part of Object.keys(FILL)) if (autoOn(hero, part)) FILL[part](hero); }
export function toggleAuto(hero, part) {
  const on = !autoOn(hero, part);
  hero.autoBuild = { ...hero.autoBuild, [part]: on };
  if (on) FILL[part](hero);
}

const followed = new WeakSet();
/** 改走另一條推薦路線不算自己動手配：自動配點繼續開著，之後照新的路線補。 */
export function followRoute(hero, plan) { followed.add(hero); if (plan && hero.autoBuild) hero.autoBuild = { ...hero.autoBuild, plan }; }

const view = {
  stats: hero => hero.stats,
  talents: hero => [hero.job, hero.talents, hero.spec, hero.secondarySpec],
  stars: hero => hero.board?.nodes ?? null,
};
/** 存檔前比對：玩家自己改了哪一部分，那一部分就不再自動配。轉職造成的改變不算。 */
export function noteManual(before, after) {
  if (!before || !after.autoBuild || before.job !== after.job || before.thirdJob?.id !== after.thirdJob?.id) return;
  for (const [part, read] of Object.entries(view)) if (!(part === "stars" && followed.has(after)) && autoOn(before, part) && autoOn(after, part) && JSON.stringify(read(before)) !== JSON.stringify(read(after))) after.autoBuild = { ...after.autoBuild, [part]: false };
}
export const autoLabel = (hero, part) => autoOn(hero, part) ? kit.text("Auto points: on", "自動配點：開") : kit.text("Auto points: off", "自動配點：關");
/** 素質與星盤頁的按鈕文字。 */
export function paintAuto(hero) {
  for (const [id, part] of [["cp-stat-reset-auto", "stats"], ["cp-reset-auto", "talents"]]) {
    const button = document.getElementById(id);
    if (button) { button.textContent = autoLabel(hero, part); button.classList.toggle("active", autoOn(hero, part)); }
  }
}
