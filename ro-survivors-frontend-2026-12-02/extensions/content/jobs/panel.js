// 天賦頁籤裡的三轉分頁：轉職條件、三個分支混搭配點、一鍵配點、免費重置。沿用遊戲天賦樹的樣式。
import { thirdOptions, thirdState, thirdRequirements, changeToThird, addTalent, canAdd, canRemove, pathClosed, rowOpen,
  resetTalents, recommend, thirdNode, jobTitle, LEVEL_CAP, ROW_POINTS } from "./state.js";
import { describeNode } from "./effects.js";
import { BASE_POINTS, LEVELS_PER_POINT } from "../tree/data.js";
import { ASCEND_LEVELS } from "./ascend.js";

export const THIRD_TAB = "@third";
/** 轉職前就說清楚：星盤會換一張，之前點的不是白點。 */
const CHANGE_NOTE = [`You get a new style chart, already filled with ${BASE_POINTS} points, plus 1 more every ${LEVELS_PER_POINT} third-job levels (up to Lv ${LEVEL_CAP}). Your current talents and star chart stop working but are kept; “Switch to the old talents” under Advanced settings restores them any time. Gear stays.`,
  `會換成三轉的星盤，先照推薦點好 ${BASE_POINTS} 點，之後三轉每升 ${LEVELS_PER_POINT} 級多 1 點（最高 ${LEVEL_CAP} 級）。之前點的天賦與星盤先停用，但都會留著，隨時可以到「進階設定」按「切回舊版天賦」。裝備不變。`];
const ROWS = 12, COLS = 5, HEIGHT = 58;

/** ui：主程式傳入的 { text, icon, cap, stageName, expNeeded, confirm, dialog, chime, touch, scale, skills }。 */
export function createPanel(ui) {
  const { text } = ui;
  const name = thing => text(thing.en, thing.zh);
  const title = (hero, def) => name(jobTitle(def, hero.look?.gender));
  const adapter = { cap: ui.cap, stageName: ui.stageName };
  const view = { hero: null, undo: null, more: false };
  const eligible = (hero, def) => thirdRequirements(hero, def, adapter).every(r => r.met);

  function tabs(hero, active, html) {
    const state = thirdState(hero), options = state ? [state.def] : thirdOptions(hero);
    if (!options.length) return html;
    const label = state ? title(hero, state.def) : options.length === 1 ? title(hero, options[0]) : text("Third job", "三轉");
    const note = state ? `<b>${state.spent}/${state.level}</b>` : options.some(def => eligible(hero, def))
      ? `<b class="third-ready">${text("Available", "可轉職")}</b>` : `<span class="tree-lock">🔒</span>`;
    const button = `<button class="ro-btn small tree-job third-tab${active === THIRD_TAB ? " active" : ""}" data-job="${THIRD_TAB}">${label} ${note}</button>`;
    if (html) return html.replace(/<\/div>\s*$/, `${button}</div>`);
    return `<div class="tree-jobs"><button class="ro-btn small tree-job${active === THIRD_TAB ? "" : " active"}" data-job="${hero.job}">${ui.jobName(hero)}</button>${button}</div>`;
  }

  function change(hero, options) {
    const cards = options.map((def, i) => {
      const needs = thirdRequirements(hero, def, adapter), open = needs.every(r => r.met);
      return `<section class="third-offer"><h3>${title(hero, def)}</h3>
        <ul class="third-needs">${needs.map(r => `<li class="${r.met ? "met" : ""}">${r.met ? "✓" : "✗"} ${name(r)}</li>`).join("")}</ul>
        <div class="third-paths">${def.branches.map(b => `<div><b>${name(b)}</b>${b.skills.map(s =>
          `<span title="${text(...s.text)}"><img src="${ui.icon(s.icon)}" alt="">${name(s)}</span>`).join("")}</div>`).join("")}</div>
        <p class="muted">${text(...CHANGE_NOTE)}</p>
        <button class="ro-btn primary third-change" data-third="${i}"${open ? "" : " disabled"}>${text("Become ", "轉職為")}${title(hero, def)}</button></section>`;
    });
    return `<div class="third-panel">${cards.join("")}</div>`;
  }

  function tree(hero, state, branch, shown) {
    const { def, talents } = state;
    const list = def.branches[branch], x = c => (c + 0.5) / COLS * 100, y = r => (r + 0.5) / ROWS * 100;
    const tiers = Array.from({ length: ROWS }, (_, row) => row ? `<div class="tier${rowOpen(def, { branch, row }, talents) ? " open" : ""}" style="top:${row / ROWS * 100}%;height:${100 / ROWS}%"><span>${row * ROW_POINTS}</span></div>` : "").join("");
    // 每招往下兩條路線，各自連到終極天賦。
    const lines = list.nodes.filter(n => n.path).map(n => {
      const step = "1234f".indexOf(n.key[3]), prior = step ? list.nodes.find(o => o.key === n.path + step) : list.nodes.find(o => o.key === n.path.slice(0, 2));
      const on = (talents[prior.id] ?? 0) > 0 ? " on" : "";
      const side = prior.col === n.col ? "" : `<div class="arw h${on}" style="top:${y(prior.row)}%;left:${x(prior.col)}%;width:${x(n.col) - x(prior.col)}%"></div>`;
      return `${side}<div class="arw v${on}" style="left:${x(n.col)}%;top:${y(prior.row)}%;height:${y(n.row) - y(prior.row)}%"></div><div class="arw-head${on}" style="left:${x(n.col)}%;top:${y(n.row)}%"></div>`;
    }).join("");
    const icons = list.nodes.map(n => {
      const rank = talents[n.id] ?? 0, closed = pathClosed(def, n, talents), cls = ["talent"];
      if (n.kind === "learn") cls.push("learn");
      if (n.key.endsWith("f")) cls.push("third-final");
      cls.push(rank >= n.maxRank ? "maxed" : rank ? "some" : closed ? "locked path-closed" : canAdd(state, n) ? "can" : "locked");
      return `<div class="${cls.join(" ")}" data-t="${n.id}" style="left:${x(n.col)}%;top:${y(n.row)}%"><img src="${ui.icon(n.icon)}" alt="${name(n)}"><span class="rank">${rank}/${n.maxRank}</span></div>`;
    }).join("");
    const spent = list.nodes.reduce((sum, n) => sum + (talents[n.id] ?? 0), 0);
    return `<div class="tree-col t${branch}${shown ? " active" : ""}">
      <div class="tree-head"><img src="${ui.icon(list.skills[0].icon)}" alt=""><b>${name(list)}</b><span class="pts">${spent}</span></div>
      <div class="tree-desc">${list.skills.map(name).join("、")}</div>
      <div class="tree-wrap"><div class="tree-board" style="height:${ROWS * HEIGHT}px">${tiers}${lines}${icons}</div></div></div>`;
  }

  /** 昇華：四張卡直接點選，最多兩張。 */
  function ascendancy(hero) {
    const state = ui.ascend.state(hero);
    if (!state?.rows.length) return "";
    const full = state.picked.length >= state.slots, next = ASCEND_LEVELS[state.slots];
    return `<section class="third-ascend"><div class="asc-title"><b>${text("Ascendancy", "昇華")}</b><span>${text("Chosen", "已選")} ${state.picked.length}/${state.slots}</span></div>
      <p class="muted">${text("Choose up to two. Swap them free at any time; free casts work even if you do not carry the skill.", "最多選 2 個，隨時免費更換。追加的招式不用帶著也會放。")}${next ? ` <b>${text(`Next choice at Lv ${next}.`, `三轉 Lv ${next} 再開一格。`)}</b>` : ""}</p>
      <div class="asc-cards">${ui.ascend.rows(state.def).map(row => { const on = state.picked.includes(row.key);
        return `<button class="${on ? "on" : ""}" data-ascend="${row.key}" aria-pressed="${on}"${!on && full ? " disabled" : ""}><img src="${ui.icon(ui.skills[row.skill].icon)}" alt=""><span><b>${on ? "✓ " : ""}${row.name}</b>${row.lines.map(line => `<small>${line}</small>`).join("")}</span></button>`; }).join("")}</div></section>`;
  }

  function tip(hero, node) {
    const state = thirdState(hero), rank = state.talents[node.id] ?? 0, { def, talents } = state;
    const rows = [`<b>${name(node)}</b> <span class="muted">${rank}/${node.maxRank}</span>`, `<p>${describeNode(node, rank, text)}</p>`];
    if (node.kind === "learn") rows.push(`<p class="muted">${text(...node.skill.text)}</p><p class="muted">${ui.skills[node.skill.id].details()}</p>`);
    else if (rank && rank < node.maxRank) rows.push(`<p class="muted">${text("Next rank", "下一級")}：${describeNode(node, rank + 1, text)}</p>`);
    if (!rowOpen(def, node, talents)) rows.push(`<p class="req">${text(`Needs ${node.row * ROW_POINTS} points in the rows above.`, `需要先在上方各列投入 ${node.row * ROW_POINTS} 點。`)}</p>`);
    if (node.requires && !talents[node.requires]) rows.push(`<p class="req">${text("Learn", "需要先學會")}「${name(node.skill)}」</p>`);
    if (pathClosed(def, node, talents)) rows.push(`<p class="req">${text("You took the other path of this skill.", "這招已選了另一條路線，兩條只能擇一。")}</p>`);
    return rows.join("");
  }

  function render({ board, tooltip, hero: read, branch, reset, specReset, tabs: tabHtml, onChange, onJob, onBranch, onSpent, close, locked }) {
    const hero = read(), state = thirdState(hero);
    ensureStyle();
    const again = () => { onChange(); };
    if (!state) {
      const options = thirdOptions(hero);
      board.innerHTML = tabHtml + change(hero, options);
      reset.closest(".cp-reset-row").classList.add("hidden");
      for (const button of board.querySelectorAll(".third-change")) button.onclick = () => {
        const def = options[button.dataset.third];
        ui.confirm(text("Third job", "三轉"), text(`Become <b>${title(hero, def)}</b>?`, `要轉職為 <b>${title(hero, def)}</b> 嗎？`) + `<br><br>${text(...CHANGE_NOTE)}`, text("Change job", "轉職"), () => {
          if (locked || !changeToThird(read(), def, adapter)) return;
          ui.chime();
          again();
        });
      };
    } else {
      const { def, spent, level, exp, points } = state, active = def.branches[branch] ? branch : 0;
      const need = level < LEVEL_CAP ? ui.expNeeded(level + 30) : 0;
      if (view.hero !== hero.id) Object.assign(view, { hero: hero.id, undo: null });
      const head = `<div class="third-head"><b>${title(hero, def)} Lv ${level}/${LEVEL_CAP}</b>
        <span class="third-exp" title="${need ? `${Math.floor(exp)} / ${need}` : "MAX"}"><i style="width:${need ? Math.min(100, exp / need * 100) : 100}%"></i></span></div>
        <div class="sk-bar"><h3 class="sk-h"><u>2</u>${text("Boost: talents", "加強：天賦")}</h3><span>${text("Talent points left", "剩餘天賦點數")} <b>${points}</b></span>
        <button class="ro-btn small third-auto"${points ? "" : " disabled"}>${text("Suggested points", "推薦點法")}</button>
        <button class="ro-btn small third-undo"${view.undo ? "" : " disabled"}>${text("Undo", "復原")}</button>
        <button class="ro-btn small third-reset"${spent ? "" : " disabled"}>${text("Reset talents", "重置天賦")}</button></div>`;
      board.innerHTML = tabHtml + head + `
        <p class="muted third-mix">${text("Mix all three trees freely. Resetting is always free.", "三個分支可以自由混搭，隨時免費重置。")}${points || level >= LEVEL_CAP ? "" : ` <b>${text("Points used up. Finish an expedition to level up; each level gives one point.", "點數用完了，打一場遠征就會升級，每升一級多 1 點。")}</b>`}</p>
        <div class="tree-tabs">${def.branches.map((b, i) => `<button class="tree-tab${i === active ? " active" : ""}" data-b="${i}"><img src="${ui.icon(b.skills[0].icon)}" alt=""><span>${name(b)}</span></button>`).join("")}</div>` +
        def.branches.map((_, i) => tree(hero, state, i, i === active)).join("") + `<details class="sk-more"${view.more ? " open" : ""}><summary><u>3</u><b>${text("Advanced settings", "進階設定")}</b><small>${text("Ascendancy, new star chart", "昇華、改用新版星盤")}</small></summary>${ascendancy(hero)}${ui.offer.html(def)}</details>`;
      const more = board.querySelector(".sk-more"); more.ontoggle = () => { view.more = more.open; };
      board.querySelector(".third-undo").onclick = () => { if (locked || !view.undo) return; const hero = read(); hero.thirdJob = { ...hero.thirdJob, talents: view.undo }; view.undo = null; again(); };
      reset.closest(".cp-reset-row").classList.add("hidden");
      for (const card of board.querySelectorAll("[data-ascend]")) card.onclick = () => { if (!locked && ui.ascend.toggle(read(), card.dataset.ascend)) { ui.chime(); again(); } };
      ui.offer.wire(board, read, again, locked);
      board.querySelector(".third-reset").onclick = () => ui.confirm(text("Reset talents", "重置天賦"), text("All third job points are refunded for free.", "免費返還所有三轉天賦點。"), text("Reset", "重置"), () => { remember(read()); resetTalents(read()); again(); });
      // 電腦版三個分支並排、沒有「目前分支」，所以優先補玩家投最多點的分支。
      const invested = b => b.nodes.reduce((sum, n) => sum + (state.talents[n.id] ?? 0), 0), most = Math.max(...def.branches.map(invested));
      const focus = most ? def.branches.findIndex(b => invested(b) === most) : active;
      board.querySelector(".third-auto").onclick = () => { remember(read()); if (!locked && recommend(read(), focus)) { ui.chime(); again(); } };
      for (const icon of board.querySelectorAll(".talent")) wire(icon, thirdNode(icon.dataset.t), { read, tooltip, again, locked, close, board });
      for (const tab of board.querySelectorAll(".tree-tab")) tab.onclick = () => { close(); onBranch(Number(tab.dataset.b)); };
    }
    for (const tab of board.querySelectorAll(".tree-job")) tab.onclick = () => { close(); onJob(tab.dataset.job); };
    return true;
  }

  /** 改動前記住目前的配點，按錯可以復原一次。 */
  const remember = hero => { view.undo = { ...hero.thirdJob.talents ?? thirdState(hero).talents }; };

  function place(tooltip, left, top) {
    const scale = ui.scale();
    tooltip.classList.remove("hidden");
    tooltip.style.left = Math.max(8, Math.min(innerWidth - tooltip.offsetWidth * scale - 8, left)) / scale + "px";
    tooltip.style.top = Math.max(8, Math.min(innerHeight - tooltip.offsetHeight * scale - 8, top)) / scale + "px";
  }

  function wire(icon, node, { read, tooltip, again, locked, close, board }) {
    const step = delta => {
      const before = view.undo; remember(read());
      if (locked || !addTalent(read(), node, delta)) { view.undo = before; return false; }
      if (delta > 0) ui.chime();
      again();
      return true;
    };
    if (!ui.touch) {
      const show = event => { tooltip.innerHTML = tip(read(), node); place(tooltip, event.clientX + 14, event.clientY + 14); };
      const popped = () => tooltip.classList.contains("talent-pop");
      icon.onmousemove = event => { if (!popped()) show(event); };
      icon.onmouseleave = () => { if (!popped()) close(); };
      icon.oncontextmenu = event => { event.preventDefault(); close(); if (step(-1)) show(event); };
    }
    const pop = () => {
      const state = thirdState(read()), rect = board.querySelector(`.talent[data-t="${node.id}"]`)?.getBoundingClientRect();
      if (!rect) return close();
      tooltip.innerHTML = `${tip(read(), node)}<div class="tp-btns"><button class="ro-btn" data-d="-1"${canRemove(state, node) ? "" : " disabled"}>−</button><span>${state.talents[node.id] ?? 0}/${node.maxRank}</span><button class="ro-btn primary" data-d="1"${canAdd(state, node) ? "" : " disabled"}>+</button></div>`;
      tooltip.classList.add("talent-pop");
      place(tooltip, rect.left + rect.width / 2 - tooltip.offsetWidth / 2, rect.bottom + 8);
      for (const button of tooltip.querySelectorAll(".tp-btns button")) button.onclick = () => { if (step(Number(button.dataset.d))) pop(); };
      const done = () => { document.removeEventListener("pointerdown", outside); window.removeEventListener("keydown", escape, true); };
      const outside = event => { if (!tooltip.contains(event.target)) { done(); if (!event.target.closest?.(".talent")) close(); } };
      // Esc 只關說明，不要連角色視窗一起關掉。
      const escape = event => { if (event.key !== "Escape") return; done(); if (tooltip.classList.contains("hidden")) return; event.stopPropagation(); event.preventDefault(); close(); };
      document.addEventListener("pointerdown", outside); window.addEventListener("keydown", escape, true);
    };
    // 點一下先看說明再按＋；按住 Shift 點（或手把）直接加點。
    icon.onclick = event => { if (ui.touch || event.detail && !event.shiftKey) return pop(); step(1); };
  }

  return { tabs, render };
}

let styled = false;
function ensureStyle() {
  if (styled) return;
  styled = true;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = new URL("./panel.css", import.meta.url).href;
  document.head.append(link);
}
