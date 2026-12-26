// 天賦頁籤裡的三轉分頁：轉職條件、三個分支混搭配點、一鍵配點、免費重置。沿用遊戲天賦樹的樣式。
import { thirdOptions, thirdState, thirdRequirements, changeToThird, addTalent, canAdd, canRemove, pathClosed, rowOpen,
  resetTalents, recommend, thirdNode, jobTitle, LEVEL_CAP, ROW_POINTS } from "./state.js";
import { describeNode } from "./effects.js";
import { ASCEND_LEVELS } from "./ascend.js";

export const THIRD_TAB = "@third";
const ROWS = 12, COLS = 5, HEIGHT = 58;

/** ui：主程式傳入的 { text, icon, cap, stageName, expNeeded, confirm, dialog, chime, touch, scale, skills }。 */
export function createPanel(ui) {
  const { text } = ui;
  const name = thing => text(thing.en, thing.zh);
  const title = (hero, def) => name(jobTitle(def, hero.look?.gender));
  const adapter = { cap: ui.cap, stageName: ui.stageName };
  const eligible = (hero, def) => thirdRequirements(hero, def, adapter).every(r => r.met);

  function tabs(hero, active, html) {
    const state = thirdState(hero), options = state ? [state.def] : thirdOptions(hero);
    if (!options.length) return html;
    const label = state ? title(hero, state.def) : options.length === 1 ? title(hero, options[0]) : text("Third job", "三轉");
    const note = state?.style ? `<b>${name(state.style)}</b>` : state ? `<b>${state.spent}/${state.level}</b>` : options.some(def => eligible(hero, def))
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
        <p class="muted">${text(`Current gear, talents and skills stay. After the change, Job EXP raises the third job up to Lv ${LEVEL_CAP}, one talent point a level.`,
          `現有裝備、天賦與技能全部保留。轉職後 Job 經驗會提升三轉等級，最高 ${LEVEL_CAP} 級，每級 1 點天賦。`)}</p>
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

  /** 流派：三張卡直接選，選了就全部配好。 */
  function styles(state, locked) {
    const list = ui.styles.list(state.def);
    if (!list.length) return "";
    return `<section class="third-styles"><div class="asc-title"><b>${text("Pick a style", "選流派")}</b><span>${state.style ? text("Swap free any time", "隨時免費更換") : text("Trial", "試玩")}</span></div>
      <p class="muted">${text("One tap sets everything: skills, bonuses and traits. It grows with your third job level. Changes start next run. Swap skills under Starting skills before you leave.", "選一個就全部配好：技能、加成、特性，會跟著三轉等級變強，不用點天賦和星盤。下一場生效。想換技能，出發前按「開場技能」。")}</p>
      <div class="style-cards">${list.map(style => {
        const on = state.style === style, row = ui.styles.row(state, style), main = ui.skills[`third_${style.main}`];
        return `<article class="${on ? "on" : ""}"><header><img src="${ui.icon(main.icon)}" alt=""><span><b>${name(style)}</b><em>${text(style.use[1], style.use[0])}</em></span>
          <button class="ro-btn small${on ? "" : " primary"}" data-style="${style.key}" aria-pressed="${on}"${on || locked ? " disabled" : ""}>${on ? text("✓ In use", "✓ 使用中") : text("Choose", "選這個")}</button></header>
          <p>${text(style.play[1], style.play[0])}</p>
          <div class="style-skills">${style.skills.map(id => `<img src="${ui.icon(ui.skills[id].icon)}" alt="${ui.skills[id].name}" title="${ui.skills[id].name}">`).join("")}</div>
          ${row.perks.map(p => `<small class="${p.open ? "" : "off"}"><b>${p.name}</b>${p.open ? "" : ` 🔒 Lv ${p.need}`} ${p.lines.join(" ")}</small>`).join("")}
          <details><summary>${text("Bonuses", "加成數字")}</summary>${row.boosts.map(line => `<small>${line}</small>`).join("")}</details></article>`;
      }).join("")}</div>
      ${state.style ? `<button class="ro-btn small style-old" data-style=""${locked ? " disabled" : ""}>${text("Back to my old talents and star chart", "換回原本的天賦和星盤")}</button>` : ""}</section>`;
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
        ui.confirm(text("Third job", "三轉"), text(`Become <b>${title(hero, def)}</b>?`, `要轉職為 <b>${title(hero, def)}</b> 嗎？`), text("Change job", "轉職"), () => {
          if (locked || !changeToThird(read(), def, adapter)) return;
          ui.chime();
          again();
        });
      };
    } else {
      const { def, spent, level, exp, points } = state, active = def.branches[branch] ? branch : 0;
      const need = level < LEVEL_CAP ? ui.expNeeded(level + 30) : 0;
      const picks = styles(state, locked), head = `<div class="third-head"><b>${title(hero, def)} Lv ${level}/${LEVEL_CAP}</b>
        <span class="third-exp" title="${need ? `${Math.floor(exp)} / ${need}` : "MAX"}"><i style="width:${need ? Math.min(100, exp / need * 100) : 100}%"></i></span>
        <span>${state.style ? name(state.style) : `${text("Points left", "剩餘天賦點")} <b>${points}</b>`}</span>
        <button class="ro-btn small third-reset"${spent ? "" : " disabled"}>${text("Reset points", "重置配點")}</button>
        <button class="ro-btn small third-auto"${points ? "" : " disabled"}>${text("Suggested build", "推薦配點")}</button></div>`;
      board.innerHTML = state.style ? tabHtml + head.replace(/<button class="ro-btn small third-reset"[\s\S]*$/, "</div>") + picks : tabHtml + head + picks + `
        <p class="muted third-mix">${text("Mix all three trees freely. Resetting is always free.", "三個分支可以自由混搭，隨時免費重置。")}${points || level >= LEVEL_CAP ? "" : ` <b>${text("Points used up. Finish an expedition to level up; each level gives one point.", "點數用完了，打一場遠征就會升級，每升一級多 1 點。")}</b>`}</p>${ascendancy(hero)}
        <div class="tree-tabs">${def.branches.map((b, i) => `<button class="tree-tab${i === active ? " active" : ""}" data-b="${i}"><img src="${ui.icon(b.skills[0].icon)}" alt=""><span>${name(b)}</span></button>`).join("")}</div>` +
        def.branches.map((_, i) => tree(hero, state, i, i === active)).join("");
      reset.closest(".cp-reset-row").classList.add("hidden");
      for (const card of board.querySelectorAll("[data-ascend]")) card.onclick = () => { if (!locked && ui.ascend.toggle(read(), card.dataset.ascend)) { ui.chime(); again(); } };
      for (const button of board.querySelectorAll("[data-style]")) button.onclick = () => { if (!locked && ui.styles.set(read(), button.dataset.style || null)) { ui.chime(); again(); } };
      if (!state.style) {
      board.querySelector(".third-reset").onclick = () => ui.confirm(text("Reset talents", "重置配點"), text("All third job points are refunded for free.", "免費返還所有三轉天賦點。"), text("Reset", "重置"), () => { resetTalents(read()); again(); });
      // 電腦版三個分支並排、沒有「目前分支」，所以優先補玩家投最多點的分支。
      const invested = b => b.nodes.reduce((sum, n) => sum + (state.talents[n.id] ?? 0), 0), most = Math.max(...def.branches.map(invested));
      const focus = most ? def.branches.findIndex(b => invested(b) === most) : active;
      board.querySelector(".third-auto").onclick = () => { if (!locked && recommend(read(), focus)) { ui.chime(); again(); } };
      }
      for (const icon of board.querySelectorAll(".talent")) wire(icon, thirdNode(icon.dataset.t), { read, tooltip, again, locked, close, board });
      for (const tab of board.querySelectorAll(".tree-tab")) tab.onclick = () => { close(); onBranch(Number(tab.dataset.b)); };
    }
    for (const tab of board.querySelectorAll(".tree-job")) tab.onclick = () => { close(); onJob(tab.dataset.job); };
    return true;
  }

  function place(tooltip, left, top) {
    const scale = ui.scale();
    tooltip.classList.remove("hidden");
    tooltip.style.left = Math.max(8, Math.min(innerWidth - tooltip.offsetWidth * scale - 8, left)) / scale + "px";
    tooltip.style.top = Math.max(8, Math.min(innerHeight - tooltip.offsetHeight * scale - 8, top)) / scale + "px";
  }

  function wire(icon, node, { read, tooltip, again, locked, close, board }) {
    const step = delta => {
      if (locked || !addTalent(read(), node, delta)) return false;
      if (delta > 0) ui.chime();
      again();
      return true;
    };
    if (!ui.touch) {
      const show = event => { tooltip.innerHTML = tip(read(), node); place(tooltip, event.clientX + 14, event.clientY + 14); };
      icon.onmousemove = show;
      icon.onmouseleave = close;
      icon.onclick = event => { step(1); show(event); };
      icon.oncontextmenu = event => { event.preventDefault(); if (step(-1)) show(event); };
      return;
    }
    const pop = () => {
      const state = thirdState(read()), rect = board.querySelector(`.talent[data-t="${node.id}"]`)?.getBoundingClientRect();
      if (!rect) return close();
      tooltip.innerHTML = `${tip(read(), node)}<div class="tp-btns"><button class="ro-btn" data-d="-1"${canRemove(state, node) ? "" : " disabled"}>−</button><span>${state.talents[node.id] ?? 0}/${node.maxRank}</span><button class="ro-btn primary" data-d="1"${canAdd(state, node) ? "" : " disabled"}>+</button></div>`;
      tooltip.classList.add("talent-pop");
      place(tooltip, rect.left + rect.width / 2 - tooltip.offsetWidth / 2, rect.bottom + 8);
      for (const button of tooltip.querySelectorAll(".tp-btns button")) button.onclick = () => { if (step(Number(button.dataset.d))) pop(); };
      const outside = event => { if (!tooltip.contains(event.target)) { document.removeEventListener("pointerdown", outside); if (!event.target.closest?.(".talent")) close(); } };
      document.addEventListener("pointerdown", outside);
    };
    icon.onclick = pop;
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
