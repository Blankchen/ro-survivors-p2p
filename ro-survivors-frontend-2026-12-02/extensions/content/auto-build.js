// 自動配點：升級或轉職拿到的素質、天賦與星盤點數，照推薦直接點好。三個部分各有開關，自己動手改過就關掉那一部分。
// 存在 character.autoBuild = { stats, talents, stars, plan: 選過的推薦路線 }；沒有這個欄位的舊角色全部當成關。只會往上加，已經點的不動。
import { chartState, takeStar, thirdState, treeOn } from "./jobs/state.js";
import { NODES, blocked, plans, route, setMain, starState, take } from "./star/chart.js";
import { activeSupports, slotsOf, toggleSupport } from "./star/supports.js";
import { recommendedBuilds } from "./star/recommended.js";
import { wheelNodes } from "./tree/wheel.js";
import { fitJewels } from "./tree/wheel-jewels.js";

export const newAuto = () => ({ stats: true, talents: true, stars: true });
export const autoOn = (hero, part) => hero?.autoBuild?.[part] === true;

/** 主程式提供：stats(hero)、talents(hero) 照推薦補點；pool(hero) 可用的招式；stage(hero) 星盤開放到哪（1 沒有、2 能力星盤、3 全部）。 */
let kit = { stats() {}, talents() {}, pool: () => [], stage: () => 3, text: (en, zh) => zh };
export const installAutoBuild = parts => { kit = { ...kit, ...parts }; };

/** 二轉的能力星盤：照推薦路線走，點數不夠走到下一顆時先鋪路，不亂點旁邊的。 */
function fillStars(hero) {
  if (treeOn(hero)) {
    const { path } = chartState(hero);
    if (path) for (const id of wheelNodes(thirdState(hero).def.id, path, 1e3)) takeStar(hero, id);
    fitJewels(hero);
    return;
  }
  const stage = kit.stage(hero);
  if (stage < 2 || !starState(hero)) return;
  const build = recommendedBuilds(hero)[0], list = plans(hero), plan = list.find(p => p.id === hero.autoBuild.plan) ?? list.find(p => p.id === build?.plan) ?? list[0], pool = kit.pool(hero);
  for (const target of plan?.targets ?? []) {
    const state = starState(hero);
    if (!state.left) break;
    if (NODES.get(target).type === "keystone" && target !== plan.id) continue;
    if (blocked(state, target) === "points") { take(hero, route(state, target)[state.left - 1]); break; }
    take(hero, target);
  }
  if (!starState(hero).main) { const main = pool.includes(build?.main) ? build.main : pool[0]; if (main) setMain(hero, main); }
  if (stage >= 3 && build && starState(hero).main && !activeSupports(hero).length) for (const id of build.supports.slice(0, slotsOf(hero))) toggleSupport(hero, id);
}
const FILL = { stats: hero => kit.stats(hero), talents: hero => { if (!treeOn(hero)) kit.talents(hero); }, stars: fillStars };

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

const mine = nodes => (nodes ?? []).filter(id => !id.startsWith("core."));
const view = {
  stats: hero => hero.stats,
  talents: hero => [hero.job, hero.talents, hero.spec, hero.secondarySpec],
  stars: hero => [mine(hero.starChart?.nodes), mine(hero.thirdJob?.tree?.style?.nodes)],
};
/** 存檔前比對：玩家自己改了哪一部分，那一部分就不再自動配。轉職造成的改變不算。 */
export function noteManual(before, after) {
  if (!before || !after.autoBuild || before.job !== after.job || before.thirdJob?.id !== after.thirdJob?.id) return;
  for (const [part, read] of Object.entries(view)) if (!(part === "stars" && followed.has(after)) && autoOn(before, part) && autoOn(after, part) && JSON.stringify(read(before)) !== JSON.stringify(read(after))) after.autoBuild = { ...after.autoBuild, [part]: false };
}
export const autoLabel = (hero, part) => autoOn(hero, part) ? kit.text("Auto points: on", "自動配點：開") : kit.text("Auto points: off", "自動配點：關");
/** 素質與天賦頁的按鈕文字。 */
export function paintAuto(hero) {
  for (const [id, part] of [["cp-stat-reset-auto", "stats"], ["cp-reset-auto", "talents"]]) {
    const button = document.getElementById(id);
    if (button) { button.textContent = autoLabel(hero, part); button.classList.toggle("active", autoOn(hero, part)); }
  }
}
