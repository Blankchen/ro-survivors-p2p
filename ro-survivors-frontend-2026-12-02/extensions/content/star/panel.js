// 天賦頁籤裡的星盤分頁。手機優先：一次看一區，點節點先看說明與要花幾點，再按按鈕確定。
import { NODES, EDGES, REGIONS, KEYSTONE_LIMIT, SOCKET_LIMIT, MAX_POINTS, LEVEL_POINTS, BOSS_POINTS, starState, regionNodes, route, blocked, dropped, take, drop, reset, restore, setMain, setCard, setStart, picksStart, plans, applyPlan } from "./chart.js";
import { nodeIcon, regionIcon, regionScene } from "./art.js";
import { describeStar, starName, mainSkill, COMPANIONS } from "./effects.js";

export const STAR_TAB = "@star";
const HEIGHT = 496;
const escape = value => String(value).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export function createPanel(ui) {
  const { text } = ui, name = row => text(row.en, row.zh), regionOf = id => REGIONS.find(r => r.id === id);
  const view = { hero: null, region: null, node: null, open: null, undo: null };

  function tabs(hero, active, html) {
    const state = starState(hero);
    if (!state) return html;
    const on = active === STAR_TAB, own = on ? html.replaceAll("tree-job active", "tree-job") : html;
    const button = `<button class="ro-btn small tree-job star-tab${on ? " active" : ""}" data-job="${STAR_TAB}">✦ ${text("Star chart", "星盤")} <b>${state.spent}/${state.points.total}</b></button>`;
    return own ? own.replace(/<\/div>\s*$/, `${button}</div>`) : `<div class="tree-jobs"><button class="ro-btn small tree-job${on ? "" : " active"}" data-job="${hero.job}">${ui.jobName(hero)}</button>${button}</div>`;
  }

  const skillName = id => ui.skills[id]?.name ?? id;
  function currentMain(hero, pool) { const id = mainSkill(hero); return pool.includes(id) ? id : null; }

  function mainRow(hero, pool) {
    const id = currentMain(hero, pool), saved = Array.isArray(hero.runSkills) ? hero.runSkills : [];
    const missing = id && saved.length && !saved.includes(id);
    return `<section class="star-main"><div class="star-main-now">${id ? `<img src="${ui.icon(ui.skills[id].icon)}" alt="">` : ""}<span><small>${text("Main skill", "主修技能")}</small><b>${id ? escape(skillName(id)) : text("Not chosen", "還沒選")}</b></span>
      <button class="ro-btn small" data-open="main">${view.open === "main" ? text("Close", "收起") : text("Choose", "更換")}</button></div>
      ${missing ? `<p class="req">${text("This skill is not in your starting skills.", "這招不在你的開場技能裡，記得帶上才會生效。")}</p>` : ""}
      ${view.open === "main" ? `<div class="star-skills">${pool.map(key => `<button data-main="${key}" class="${key === id ? "on" : ""}"><img src="${ui.icon(ui.skills[key].icon)}" alt=""><span>${escape(skillName(key))}${COMPANIONS.has(key) ? `<small>${text("companion", "夥伴")}</small>` : ""}</span></button>`).join("")}</div>` : ""}</section>`;
  }

  function planRow(hero) {
    return `<div class="star-plans">${plans(hero).map(plan => {
      const node = NODES.get(plan.id);
      return `<button class="ro-btn" data-plan="${plan.id}"><img src="${ui.icon(nodeIcon(node))}" alt=""><span><b>${escape(name(node))}</b><small>${escape(describeStar(node, null, text).lines[0])}</small></span></button>`;
    }).join("")}</div>`;
  }

  function board(state, region) {
    const nodes = regionNodes(region.id), at = new Map(nodes.map(n => [n.id, n])), path = view.node ? route(state, view.node) ?? [] : [], gone = view.node ? dropped(state, view.node) : [];
    const lines = EDGES.filter(([a, b]) => at.has(a) && at.has(b)).map(([a, b]) => {
      const [p, q] = [at.get(a), at.get(b)], lit = id => state.owned.has(id), next = id => lit(id) || path.includes(id);
      return `<line x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}" class="${lit(a) && lit(b) ? "on" : path.length && next(a) && next(b) ? "next" : ""}"/>`;
    }).join("");
    const dots = nodes.map(n => {
      const cls = ["star-node", n.type, state.owned.has(n.id) ? "on" : "", path.includes(n.id) ? "next" : "", gone.length > 1 && gone.includes(n.id) ? "gone" : "", view.node === n.id ? "picked" : ""].filter(Boolean).join(" ");
      const label = n.type === "big" || n.type === "keystone" ? `<em>${escape(name(n))}</em>` : "";
      const mark = n.type === "socket" ? `<span>${state.cards[n.id] ? "◆" : "◇"}</span>` : `<img src="${ui.icon(nodeIcon(n))}" alt="">`;
      return `<button class="${cls}" data-node="${n.id}" style="left:${n.x}%;top:${n.y}px" aria-label="${escape(starName(n, text))}"><i>${mark}</i>${label}</button>`;
    }).join("");
    const i = REGIONS.indexOf(region), side = step => REGIONS[(i + step + REGIONS.length) % REGIONS.length];
    const edge = (step, arrow) => `<button class="star-side ${step < 0 ? "left" : "right"}" data-region="${side(step).id}">${step < 0 ? arrow : ""}${name(side(step))}${step > 0 ? arrow : ""}</button>`;
    return `<div class="star-board" style="height:${HEIGHT}px;--star:${region.color};--scene:url('${regionScene(region.id)}')">
      <div class="star-crest"><img src="${ui.icon(regionIcon(region.id))}" alt=""><b>${name(region)}</b><small>${text(region.hint[1], region.hint[0])}</small></div><svg viewBox="0 0 100 ${HEIGHT}" preserveAspectRatio="none">${lines}</svg>${edge(-1, "‹ ")}${edge(1, " ›")}${dots}</div>`;
  }

  function cardPicker(hero, state, node) {
    const worn = ui.wornCards(hero), used = Object.entries(state.cards).filter(([id]) => id !== node.id).map(([, card]) => card), now = state.cards[node.id];
    const list = Object.entries(hero.cards ?? {}).filter(([id, n]) => n > 0 && !worn.includes(Number(id)) && !used.includes(Number(id))).map(([id]) => Number(id))
      .filter(id => ui.cardName(id)).sort((a, b) => ui.cardName(a).localeCompare(ui.cardName(b), "zh-Hant"));
    if (!list.length && now === undefined) return `<p class="muted">${text("No spare card in your album yet.", "卡冊裡還沒有可以放的卡片（已插在裝備上的同名卡不算）。")}</p>`;
    const lost = now !== undefined && !list.includes(now);
    return `<select class="star-card" aria-label="${text("Card", "卡片")}"><option value="">${text("— empty —", "— 不放 —")}</option>${list.map(id => `<option value="${id}"${id === now ? " selected" : ""}>${escape(ui.cardName(id))}</option>`).join("")}</select>
      ${lost ? `<p class="req">${text("That card is gone from the album or already in your gear, so it does nothing.", "原本放的卡片已不在卡冊，或裝備上已有同名卡，目前沒有作用。")}</p>` : now !== undefined ? `<div class="star-card-info">${ui.cardInfo(now)}</div>` : ""}`;
  }

  function detail(hero, state, sources) {
    const node = NODES.get(view.node);
    if (!node) return `<p class="muted">${text("Tap a star to see what it does.", "點一顆星看效果，確定後才會花點數。")}</p>`;
    const info = describeStar(node, sources, text), why = blocked(state, node.id), path = route(state, node.id), gone = dropped(state, node.id), owned = state.owned.has(node.id);
    const kind = { small: text("Minor", "小點"), big: text("Major", "大點"), keystone: text("Keystone", "基石"), socket: text("Socket", "卡片"), start: text("Start", "起點") }[node.type];
    const reason = why === "points" ? text(`Needs ${path.length} points, ${state.left} left.`, `需要 ${path.length} 點，剩下 ${state.left} 點不夠。`)
      : why === "keystones" ? text(`Only ${KEYSTONE_LIMIT} keystones at a time.`, `基石最多同時點 ${KEYSTONE_LIMIT} 個，要先退掉一個。`)
        : why === "sockets" ? text(`Only ${SOCKET_LIMIT} card stars at a time.`, `星位最多同時開 ${SOCKET_LIMIT} 個，要先退掉一個。`) : "";
    const others = node.bridge === undefined ? [] : [node.from, node.into].filter(id => id !== view.region);
    return `<div class="star-title ${node.type}">${nodeIcon(node) ? `<img src="${ui.icon(nodeIcon(node))}" alt="">` : ""}<b>${escape(starName(node, text))}</b><small>${kind}</small></div>${info.lines.map(line => `<p>${escape(line)}</p>`).join("")}
      ${info.bad ? `<p class="req">${text("Cost: ", "代價：")}${escape(info.bad)}</p>` : ""}${info.now ? `<p class="muted">${escape(info.now)}</p>` : ""}
      ${node.type === "socket" && owned ? cardPicker(hero, state, node) : ""}${reason ? `<p class="req">${reason}</p>` : ""}
      <div class="btn-row">${owned ? node.id === state.start ? "" : `<button class="ro-btn" data-act="drop">${gone.length > 1 ? text(`Refund ${gone.length} stars`, `退掉（連帶共 ${gone.length} 點）`) : text("Refund", "退掉這點")}</button>`
        : `<button class="ro-btn primary" data-act="take"${why ? " disabled" : ""}>${text(`Take (${path.length})`, `點亮（花 ${path.length} 點）`)}</button>`}
        ${others.map(id => `<button class="ro-btn" data-region="${id}">${text(`Go to ${regionOf(id).en}`, `看${regionOf(id).zh}區`)}</button>`).join("")}</div>`;
  }

  function summary(state, sources) {
    const rows = [...state.owned].map(id => NODES.get(id)).filter(n => n.type === "big" || n.type === "keystone");
    if (!rows.length) return "";
    return `<details class="star-sum"${view.open === "sum" ? " open" : ""}><summary>${text(`Active effects (${rows.length})`, `已點亮的大點與基石（${rows.length}）`)}</summary><ul>${rows.map(n => {
      const info = describeStar(n, sources, text);
      return `<li><b>${escape(name(n))}</b> ${escape(info.lines[0])}${info.bad ? `<span class="req">${text("; cost: ", "；代價：")}${escape(info.bad)}</span>` : ""}</li>`;
    }).join("")}</ul></details>`;
  }

  function render(options) {
    const { board: root, hero: read, reset: resetButton, tabs: tabHtml, onChange, onJob, close, locked } = options;
    const hero = read(), state = starState(hero);
    if (!state) return false;
    ensureStyle();
    if (view.hero !== hero.id) Object.assign(view, { hero: hero.id, region: null, node: null, open: null, undo: null });
    const start = NODES.get(state.start), region = regionOf(view.region ?? start.region ?? start.from);
    view.region = region.id;
    const pool = ui.pool(hero), sources = ui.sources(hero), { points } = state, count = id => [...state.owned].filter(n => NODES.get(n).region === id).length;
    const where = ui.rules.openAll() ? text(`All ${MAX_POINTS} points are open while testing.`, `測試期間直接開放 ${MAX_POINTS} 點。`)
      : text(`Job levels ${points.fromLevel}/${LEVEL_POINTS}, bosses ${points.fromBoss}/${BOSS_POINTS}.`, `職業等級給 ${points.fromLevel}/${LEVEL_POINTS} 點，打倒不同頭目給 ${points.fromBoss}/${BOSS_POINTS} 點。`);
    resetButton.closest(".cp-reset-row").classList.add("hidden");
    root.innerHTML = `${tabHtml}<div class="star-panel${locked ? " locked" : ""}">
      <div class="star-head"><span>${text("Points left", "剩餘點數")} <b>${state.left}</b><small>/${points.total}</small></span>
        <button class="ro-btn small" data-open="plans">${text("Suggested", "推薦路線")}</button>
        ${view.undo ? `<button class="ro-btn small" data-act="undo">${text("Undo", "復原")}</button>` : ""}
        <button class="ro-btn small" data-act="reset"${state.spent ? "" : " disabled"}>${text("Reset", "全部重置")}</button></div>
      <p class="muted">${where}${text(" Resetting is always free. Changes apply from the next run.", "隨時免費重置，下一場開始生效。")}</p>
      ${view.open === "plans" ? planRow(hero) : ""}
      ${picksStart(hero) ? `<div class="star-start"><small>${text("Start from (resets the chart)", "起點（更換會重置星盤）")}</small>${REGIONS.map(r => `<button data-start="${r.id}" class="${state.start === `${r.id}.s` ? "on" : ""}">${name(r)}</button>`).join("")}</div>` : ""}
      ${mainRow(hero, pool)}
      <div class="star-regions">${REGIONS.map(r => `<button data-region="${r.id}" class="${r === region ? "on" : ""}" style="--star:${r.color}"><img src="${ui.icon(regionIcon(r.id))}" alt=""><b>${name(r)}</b><small>${count(r.id)}/18</small></button>`).join("")}</div>
      ${board(state, region)}<div class="star-detail">${detail(hero, state, sources)}</div>${summary(state, sources)}</div>`;

    const again = () => render({ ...options, tabs: tabs(read(), STAR_TAB, tabHtml.replace(/<button class="ro-btn small tree-job star-tab.*?<\/button>/s, "")) });
    // 改動前先記住目前的節點，按錯可以復原一次。
    const change = run => {
      if (locked) return;
      const target = read(), before = starState(target), nodes = [...before.owned].filter(id => id !== before.start);
      if (run(target) === false) return;
      if (!starState(target).main) { const main = currentMain(target, pool) ?? pool[0]; if (main) setMain(target, main); }
      view.undo = null;
      const after = starState(target);
      if (nodes.some(id => !after.owned.has(id)) && before.start === after.start) view.undo = nodes;
      ui.chime();
      onChange();
    };
    const on = (selector, run) => { for (const el of root.querySelectorAll(selector)) el.onclick = () => run(el.dataset, el); };
    on(".tree-job", data => { close(); onJob(data.job); });
    on("[data-region]", data => { view.region = data.region; if (NODES.get(view.node)?.region) view.node = null; again(); });
    on("[data-node]", data => { view.node = data.node; again(); reveal(root); });
    on("[data-open]", data => { view.open = view.open === data.open ? null : data.open; again(); });
    on("[data-main]", data => { view.open = null; change(target => setMain(target, data.main)); });
    on("[data-start]", data => { view.region = data.start; view.node = null; change(target => setStart(target, data.start)); });
    on("[data-plan]", data => { view.open = null; view.node = null; view.region = data.plan.split(".")[0]; change(target => applyPlan(target, data.plan)); });
    on("[data-act=take]", () => change(target => take(target, view.node)));
    on("[data-act=drop]", () => change(target => drop(target, view.node)));
    on("[data-act=reset]", () => { view.node = null; change(target => reset(target)); });
    on("[data-act=undo]", () => { const nodes = view.undo; change(target => restore(target, nodes)); });
    const sum = root.querySelector(".star-sum");
    if (sum) sum.ontoggle = () => { view.open = sum.open ? "sum" : view.open === "sum" ? null : view.open; };
    const card = root.querySelector(".star-card");
    if (card) card.onchange = () => change(target => setCard(target, view.node, card.value ? Number(card.value) : null));
    if (locked) for (const el of root.querySelectorAll("[data-act], [data-plan], [data-main], [data-start], .star-card")) el.disabled = true;
    return true;
  }
  return { tabs, render };
}

/** 說明在星盤下方，螢幕看不到時捲過去。 */
function reveal(root) {
  const box = root.querySelector(".star-detail");
  if (box && box.getBoundingClientRect().bottom > innerHeight) box.scrollIntoView({ block: "nearest" });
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
