// 三轉轉職的卡片：條件、會學到的招與轉職按鈕，放在星盤頁最上面。
import { thirdOptions, thirdRequirements, changeToThird, jobTitle, LEVEL_CAP } from "./state.js";
import { CAPS } from "../board/board.js";

export const THIRD_TAB = "@third";
/** 轉職前就說清楚：點過的星不是白點。 */
const NOTE = [`Your star chart stays as it is and the outer ring opens: up to ${CAPS[3] - CAPS[2]} more points by third-job level ${LEVEL_CAP}, and three keystones instead of one. Gear stays.`,
  `點過的星全部留著，外圈打開：三轉升到 ${LEVEL_CAP} 級再多 ${CAPS[3] - CAPS[2]} 點，基石從 1 顆變成最多 3 顆。裝備不變。`];

/** ui：主程式傳入的 { text, icon, cap, stageName, confirm, chime }。 */
export function createPanel(ui) {
  const { text } = ui, name = thing => text(thing.en, thing.zh), title = (hero, def) => name(jobTitle(def, hero.look?.gender)), adapter = { cap: ui.cap, stageName: ui.stageName };
  return {
    html: hero => `<div class="third-panel">${thirdOptions(hero).map((def, i) => {
      const needs = thirdRequirements(hero, def, adapter), open = needs.every(r => r.met);
      return `<section class="third-offer"><h3>${title(hero, def)}</h3>
        <ul class="third-needs">${needs.map(r => `<li class="${r.met ? "met" : ""}">${r.met ? "✓" : "✗"} ${name(r)}</li>`).join("")}</ul>
        <div class="third-paths">${def.branches.map(b => `<div><b>${name(b)}</b>${b.skills.map(s =>
          `<span title="${text(...s.text)}"><img src="${ui.icon(s.icon)}" alt="">${name(s)}</span>`).join("")}</div>`).join("")}</div>
        <p class="muted">${text(...NOTE)}</p>
        <button class="ro-btn primary third-change" data-third="${i}"${open ? "" : " disabled"}>${text("Become ", "轉職為")}${title(hero, def)}</button></section>`;
    }).join("")}</div>`,
    wire(board, { hero: read, onChange, locked }) {
      for (const button of board.querySelectorAll(".third-change")) button.onclick = () => {
        const def = thirdOptions(read())[button.dataset.third];
        ui.confirm(text("Third job", "三轉"), text(`Become <b>${title(read(), def)}</b>?`, `要轉職為 <b>${title(read(), def)}</b> 嗎？`) + `<br><br>${text(...NOTE)}`, text("Change job", "轉職"), () => {
          if (locked || !changeToThird(read(), def, adapter)) return;
          ui.chime();
          onChange();
        });
      };
    },
    /** 有職業可以轉、條件也都到了。 */
    ready: hero => thirdOptions(hero).some(def => thirdRequirements(hero, def, adapter).every(r => r.met)),
  };
}
