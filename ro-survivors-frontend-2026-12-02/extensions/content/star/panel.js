// 天賦頁籤：大天賦樹（拖曳、縮放、搜尋）與三轉職業的昇華。手機優先，點節點先看說明與要花幾點，再按按鈕確定。
import { LINES, KEYSTONE_LIMIT, SOCKET_LIMIT, ASCEND_POINTS, ARM_STEPS, graph, nodeOf, lineOf, starState, route, blocked, dropped, take, drop, reset, restore, setMain, setCard, setPath, setStart, picksStart, plans, applyPlan, ascendancy, armStep, setArm, passiveRank, ascendRank, isInfusion } from "./chart.js";
import { carry, leave, starSkills } from "./sky.js";
import { nodeIcon } from "./art.js";
import { describeStar, starName, mainSkill, LIT_BONUS } from "./effects.js";

export const STAR_TAB = "@star", ASCEND_TAB = "@third";
const escape = value => String(value).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const plain = html => String(html ?? "").replace(/<[^>]+>/g, "");
const SIZE = { small: 13, skill: 34, big: 29, socket: 23, keystone: 38, start: 56 };
const MIN = .085, MAX = 1.5, EDGE = 1950;

export function createPanel(ui) {
  const { text } = ui, name = row => text(row.en, row.zh), skillName = id => ui.skills[id]?.name ?? id;
  const view = { hero: null, x: 0, y: 0, zoom: 0, node: null, find: "", open: null, undo: null, full: false, arm: null };
  const pictures = new Map();
  let paint = () => {};
  function picture(icon) {
    if (!icon) return null;
    if (!pictures.has(icon)) { const img = new Image(); img.onload = () => paint(); img.src = ui.icon(icon) ?? ""; pictures.set(icon, img); }
    const img = pictures.get(icon);
    return img.complete && img.naturalWidth ? img : null;
  }

  function tabs(hero, active, html) {
    const state = starState(hero);
    if (!state) return html;
    const asc = ascendancy(hero), button = (tab, on, body, cls) => `<button class="ro-btn small tree-job ${cls}${on ? " active" : ""}" data-job="${tab}">${body}</button>`;
    return `<div class="tree-jobs">${button(STAR_TAB, active !== ASCEND_TAB, `✦ ${text("Talent tree", "天賦樹")} <b>${state.spent}/${state.points.total}</b>`, "star-tab")}${button(ASCEND_TAB, active === ASCEND_TAB,
      `${text("Ascendancy", "昇華")} ${asc ? `<b>${asc.total - asc.left}/${asc.total}</b>` : `<span class="tree-lock">🔒</span>`}`, "third-tab")}</div>`;
  }

  // ───── 說明 ─────
  const nodeName = node => node.type === "skill" ? skillName(node.skill) : node.talents ? node.talents.map(id => ui.talent(id)?.name).join("＋") : starName(node, text);
  const needs = talent => talent.needsShield ? text("needs a shield", "要裝盾牌") : talent.weapons ? text("needs its weapon type", "要裝對應武器") : "";
  /** 技能點亮後的兩種精通各給什麼。 */
  function sides(id) {
    const own = graph().mastery[id], late = ui.lateSkill(id);
    return ["a", "b"].map(side => {
      const list = own?.[side].length ? own[side].map(t => plain(ui.talent(t).desc(ui.talent(t).maxRank))) : late.filter(n => n.path[2] === side).map(n => plain(ui.thirdText(n, n.maxRank)));
      return { side, list, title: (own?.[side].length && ui.pathName(id, side)) || late.find(n => n.path[2] === side && n.key.endsWith("f"))?.zh };
    }).filter(row => row.list.length);
  }
  function skillLines(id, state, both = false) {
    const all = graph().mastery[id]?.all ?? [], rows = sides(id), now = state.paths[id] ?? "b";
    return `<p>${escape(plain(ui.skills[id].desc?.(1)))}</p>${all.length ? `<ul class="tree-list">${all.map(t => `<li>${escape(plain(ui.talent(t).desc(ui.talent(t).maxRank)))}</li>`).join("")}</ul>` : ""}
      ${rows.length ? `<div class="tree-sides">${rows.map(row => `<button data-side="${row.side}" class="${both || row.side === now ? "on" : ""}"${both ? " disabled" : ""}><b>${escape(row.title ?? row.side.toUpperCase())}${both || row.side === now ? " ✓" : ""}</b><small>${row.list.map(escape).join("<br>")}</small></button>`).join("")}</div>` : ""}`;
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

  function carryButtons(hero, id, plan) {
    const on = plan.equipped.includes(id), main = mainSkill(hero) === id;
    return `${on ? `<button class="ro-btn" data-act="leave">${text("Leave it", "不帶這招")}</button>` : `<button class="ro-btn primary" data-act="carry"${plan.equipped.length >= plan.max ? " disabled" : ""}>${plan.equipped.length >= plan.max ? text("Slots full", "已帶滿") : text("Carry it", "帶進場")}</button>`}
      ${on ? `<button class="ro-btn" data-act="main"${main ? " disabled" : ""}>${main ? text("Main skill", "✓ 主修中") : text("Set as main", "設為主修")}</button>` : ""}`;
  }

  function detail(hero, state, plan) {
    const node = nodeOf(view.node);
    if (!node) return `<p class="muted">${text("Tap any node to see it. Drag to move, pinch to zoom.", "點任何一顆看說明；拖曳移動，兩指縮放。")}</p>`;
    const owned = state.owned.has(node.id), why = blocked(hero, state, node.id), path = route(hero, state, node.id), gone = dropped(state, node.id), icon = node.skill ? ui.skills[node.skill].icon : nodeIcon(node, ui.talent);
    const kind = node.skill ? text(["", "First", "Second", "Advanced", "Third"][node.tier], ["", "一轉", "二轉", "進階", "三轉"][node.tier]) : { small: text("Minor", "小點"), big: text("Major", "大點"), keystone: text("Keystone", "基石"), socket: text("Card", "卡片"), start: text("Start", "起點") }[node.type];
    const reason = why === "tier" ? text("Reach this job tier first.", "自己也要轉到這一階才能點。") : why === "points" ? text(`Needs ${path.length} points, ${state.left} left.`, `走到這裡要 ${path.length} 點，剩下 ${state.left} 點不夠。`)
      : why === "keystones" ? text(`Only ${KEYSTONE_LIMIT} keystones at a time.`, `基石最多同時點 ${KEYSTONE_LIMIT} 個，要先退掉一個。`) : why === "sockets" ? text(`Only ${SOCKET_LIMIT} card nodes at a time.`, `卡片星位最多同時開 ${SOCKET_LIMIT} 個，要先退掉一個。`) : "";
    const info = node.skill || node.talents ? null : describeStar(node, ui.sources(hero), text);
    const body = node.skill ? skillLines(node.skill, state)
      : node.talents ? `<ul class="tree-list">${node.talents.map(id => { const t = ui.talent(id), off = !ui.fits(hero, t); return `<li class="${off ? "off" : ""}"><b>${escape(t.name)}</b> ${escape(plain(t.desc(passiveRank(t))))}${needs(t) ? `<small>（${needs(t)}${off ? text(", inactive", "，目前沒作用") : ""}）</small>` : ""}</li>`; }).join("")}</ul>${node.talents.some(isInfusion) ? `<p class="muted">${text("Only one infusion works at a time: the last one you took.", "火焰、冰霜、雷電附加同時只有一種生效：最後點的那一種。")}</p>` : ""}`
        : `${info.lines.map(line => `<p>${escape(line)}</p>`).join("")}${info.bad ? `<p class="req">${text("Cost: ", "代價：")}${escape(info.bad)}</p>` : ""}${info.now ? `<p class="muted">${escape(info.now)}</p>` : ""}`;
    return `<div class="star-title ${node.type}">${icon ? `<img src="${ui.icon(icon)}" alt="">` : ""}<b>${escape(nodeName(node))}</b><small>${escape(name(lineOf(node.line)))}・${kind}</small><button class="tree-close" data-act="close" aria-label="${text("Close", "關閉說明")}">✕</button></div>
      <div class="tree-body">${body}${node.skill ? `<p class="muted">${text(`Every lit skill also gives +${LIT_BONUS.damageMult * 100}% damage and +${LIT_BONUS.maxHpPct * 100}% max HP.`, `每點亮一招，不帶也有所有傷害 +${LIT_BONUS.damageMult * 100}%、最大 HP +${LIT_BONUS.maxHpPct * 100}%。`)}</p>` : ""}</div>
      ${node.type === "socket" && owned ? cardPicker(hero, state, node) : ""}${reason ? `<p class="req">${reason}</p>` : ""}
      <div class="btn-row">${owned ? `${node.skill && plan.pool.includes(node.skill) ? carryButtons(hero, node.skill, plan) : ""}${node.id === state.start ? "" : `<button class="ro-btn" data-act="drop">${gone.length > 1 ? text(`Refund ${gone.length}`, `退掉（連帶 ${gone.length} 點）`) : text("Refund", "退掉")}</button>`}`
        : `<button class="ro-btn primary" data-act="take"${why ? " disabled" : ""}>${path ? text(`Light this path (${path.length})`, `點亮這條路（${path.length} 點）`) : text("Locked", "還不能點")}</button>`}
        ${node.type === "start" && picksStart(hero) && node.id !== state.start ? `<button class="ro-btn" data-start="${node.line}">${text("Start here (resets)", "改從這裡出發（會重置）")}</button>` : ""}</div>`;
  }

  // ───── 畫布 ─────
  function draw(canvas, hero, state) {
    const box = canvas.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    if (!box.width) return;
    const W = Math.round(box.width * dpr), H = Math.round(box.height * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    const c = canvas.getContext("2d"), z = view.zoom * dpr, tree = graph(), X = x => (x - view.x) * z + W / 2, Y = y => (y - view.y) * z + H / 2, path = new Set(view.node ? route(hero, state, view.node) ?? [] : []), gone = new Set(view.node ? dropped(state, view.node) : []);
    const glow = c.createRadialGradient(X(0), Y(0), 0, X(0), Y(0), EDGE * z);
    glow.addColorStop(0, "#27366c"); glow.addColorStop(.55, "#121a3b"); glow.addColorStop(1, "#070a18");
    c.fillStyle = "#070a18"; c.fillRect(0, 0, W, H); c.fillStyle = glow; c.fillRect(0, 0, W, H);
    c.fillStyle = "#fff"; // 固定的小星點
    for (let i = 0; i < 160; i++) { const sx = X((Math.sin(i * 12.9898) * 43758.5453 % 1) * EDGE * 1.1), sy = Y((Math.sin(i * 78.233) * 24634.6345 % 1) * EDGE * 1.1); c.globalAlpha = .15 + i % 5 * .08; c.fillRect(sx, sy, dpr, dpr); }
    c.globalAlpha = 1;
    const lit = id => state.owned.has(id), next = id => lit(id) || path.has(id);
    const stroke = (test, color, width, dash = []) => { c.beginPath(); for (const [a, b] of tree.edges) if (test(a, b)) { const p = tree.nodes.get(a), q = tree.nodes.get(b); c.moveTo(X(p.x), Y(p.y)); c.lineTo(X(q.x), Y(q.y)); } c.strokeStyle = color; c.lineWidth = Math.max(dpr * .7, width * z); c.setLineDash(dash.map(n => n * z)); c.stroke(); c.setLineDash([]); };
    stroke((a, b) => !(next(a) && next(b)), "#4a5a8c", 4);
    stroke((a, b) => lit(a) && lit(b), "rgba(255,180,50,.35)", 20); stroke((a, b) => lit(a) && lit(b), "#ffd772", 9);
    if (path.size) stroke((a, b) => next(a) && next(b) && !(lit(a) && lit(b)), "#8fe3ff", 8, [16, 10]);
    c.textAlign = "center"; c.textBaseline = "middle";
    const label = (words, x, y, size, color, weight = 700) => { c.font = `${weight} ${size}px "Microsoft JhengHei", "PingFang TC", sans-serif`; c.lineWidth = size * .28; c.strokeStyle = "rgba(9,14,34,.9)"; c.lineJoin = "round"; c.strokeText(words, x, y); c.fillStyle = color; c.fillText(words, x, y); };
    for (const l of tree.labels) if (view.zoom > .11) { const words = l.name.length > 4 ? [l.name.slice(0, Math.ceil(l.name.length / 2)), l.name.slice(Math.ceil(l.name.length / 2))] : [l.name], s = 23 * z; if (s > 6 * dpr) words.forEach((word, i) => label(word, X(l.x), Y(l.y) + (i - (words.length - 1) / 2) * s * 1.15, s, l.color, 800)); }
    for (const n of tree.nodes.values()) {
      const r = SIZE[n.type] * z, x = X(n.x), y = Y(n.y);
      if (x < -r * 3 || y < -r * 3 || x > W + r * 3 || y > H + r * 3) continue;
      const on = lit(n.id), ahead = path.has(n.id), color = gone.size > 1 && gone.has(n.id) ? "#ff8d7a" : on ? "#ffd772" : ahead ? "#8fe3ff" : n.type === "small" ? "#7888b8" : n.type === "socket" ? "#9fd8ff" : lineOf(n.line).color;
      c.beginPath();
      if (n.type === "keystone") { c.moveTo(x, y - r * 1.2); c.lineTo(x + r * 1.2, y); c.lineTo(x, y + r * 1.2); c.lineTo(x - r * 1.2, y); c.closePath(); } else c.arc(x, y, r, 0, 7);
      c.fillStyle = n.type === "start" ? lineOf(n.line).color : on ? "#5a4414" : "#131b39"; c.fill();
      const img = n.type === "start" || n.type === "small" && view.zoom < .55 ? null : picture(n.skill ? ui.skills[n.skill].icon : nodeIcon(n, ui.talent));
      if (img) { c.save(); c.clip(); c.globalAlpha = on || ahead ? 1 : .6; const s = r * (n.type === "keystone" ? .85 : 1.02); c.drawImage(img, x - s, y - s, s * 2, s * 2); c.restore(); }
      if (n.type === "keystone") { c.beginPath(); c.moveTo(x, y - r * 1.2); c.lineTo(x + r * 1.2, y); c.lineTo(x, y + r * 1.2); c.lineTo(x - r * 1.2, y); c.closePath(); } else { c.beginPath(); c.arc(x, y, r, 0, 7); }
      c.strokeStyle = n.type === "start" ? "#fff" : color; c.lineWidth = Math.max(dpr * .8, (on ? 6 : 4) * z); if (n.type === "socket") c.setLineDash([7 * z, 5 * z]); c.stroke(); c.setLineDash([]);
      if (n.type === "socket" && r > 6) label(state.cards[n.id] ? "◆" : "◇", x, y, r, color);
      if (n.type === "start" && view.zoom > .13) label(name(lineOf(n.line)), x, y, Math.max(24 * z, 9 * dpr) * (n.line === "novice" ? .8 : 1), "#fff", 800);
      if (view.node === n.id) { c.beginPath(); c.arc(x, y, r * 1.2 + 5 * dpr, 0, 7); c.strokeStyle = "#fff"; c.lineWidth = 2 * dpr; c.stroke(); }
      if (view.zoom > .42 && (n.type === "skill" || n.type === "big" || n.type === "keystone")) label(nodeName(n), x, y + r * (n.type === "keystone" ? 1.2 : 1) + 13 * z, Math.max(17 * z, 10 * dpr), on ? "#ffe9b0" : "#e2e9fb");
    }
  }
  const clampView = () => { view.zoom = Math.max(MIN, Math.min(MAX, view.zoom)); view.x = Math.max(-EDGE, Math.min(EDGE, view.x)); view.y = Math.max(-EDGE, Math.min(EDGE, view.y)); };
  const focus = (id, zoom) => { const n = nodeOf(id); if (n) { view.x = n.x; view.y = n.y; if (zoom) view.zoom = zoom; clampView(); } };

  function wire(canvas, pick) {
    const fingers = new Map(); let moved = 0, gap = 0;
    const spot = e => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left - b.width / 2, e.clientY - b.top - b.height / 2]; };
    const zoomAt = (factor, [px, py]) => { const before = view.zoom; view.zoom *= factor; clampView(); view.x += px / before - px / view.zoom; view.y += py / before - py / view.zoom; clampView(); };
    canvas.onpointerdown = e => { canvas.setPointerCapture(e.pointerId); if (!fingers.size) moved = 0; fingers.set(e.pointerId, spot(e)); gap = 0; };
    canvas.onpointermove = e => {
      const old = fingers.get(e.pointerId); if (!old) return;
      const now = spot(e); fingers.set(e.pointerId, now);
      if (fingers.size === 1) { const dx = now[0] - old[0], dy = now[1] - old[1]; moved += Math.abs(dx) + Math.abs(dy); if (moved > 6) { view.x -= dx / view.zoom; view.y -= dy / view.zoom; clampView(); } }
      else { const [a, b] = [...fingers.values()], wide = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoomAt(wide / gap, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); gap = wide; moved = 99; }
      paint();
    };
    canvas.onpointerup = canvas.onpointercancel = e => {
      if (!fingers.delete(e.pointerId)) return;
      gap = 0;
      if (e.type !== "pointerup" || moved > 6 || fingers.size) return;
      const [px, py] = spot(e), x = view.x + px / view.zoom, y = view.y + py / view.zoom; let best = null, close = Infinity;
      for (const n of graph().nodes.values()) { const d = Math.hypot(n.x - x, n.y - y) - SIZE[n.type]; if (d < close) { close = d; best = n; } }
      pick(close * view.zoom < 18 ? best.id : null);
    };
    canvas.onwheel = e => { e.preventDefault(); zoomAt(e.deltaY < 0 ? 1.18 : 1 / 1.18, spot(e)); paint(); };
    return factor => { zoomAt(factor, [0, 0]); paint(); };
  }

  function found(words) {
    const key = words.trim().toLowerCase();
    if (!key) return [];
    const { nodes, labels } = graph(), hits = labels.filter(l => l.name.toLowerCase().includes(key)).map(l => ({ id: [...nodes.values()].find(n => n.job === l.job && n.tier === l.tier)?.id, label: l.name }));
    for (const n of nodes.values()) if (n.type !== "start" && (n.type !== "small" || n.talents) && nodeName(n).toLowerCase().includes(key)) hits.push({ id: n.id, label: nodeName(n) });
    return hits.slice(0, 12);
  }

  // ───── 昇華 ─────
  function ascend(hero, state, asc, plan) {
    const n = asc.def.branches.length, title = text(asc.def.en, asc.def.zh), picked = view.arm && asc.arms[view.arm[0]] !== undefined ? view.arm : null;
    const X = (arm, step) => 50 + (arm - (n - 1) / 2) * [11, 20, 27, 33][step], Y = step => 292 - step * 80;
    const lines = asc.arms.map((got, arm) => Array.from({ length: ARM_STEPS }, (_, step) => `<line x1="${step ? X(arm, step - 1) : 50}" y1="${step ? Y(step - 1) : 352}" x2="${X(arm, step)}" y2="${Y(step)}" class="${step < got ? "on" : ""}"/>`).join("")).join("");
    const dots = asc.arms.map((got, arm) => { const branch = asc.def.branches[arm]; return Array.from({ length: ARM_STEPS }, (_, step) => {
      const row = armStep(asc.def, arm, step), icon = row.notable ? row.skills[row.both ? row.skills.length - 1 : 0]?.icon : row.passives[0]?.icon;
      return `<button class="star-node ${row.notable ? "big" : "small"}${step < got ? " on" : ""}${picked && picked[0] === arm && picked[1] === step ? " picked" : ""}" data-arm="${arm}.${step}" style="left:${X(arm, step)}%;top:${Y(step)}px"><i><img src="${ui.icon(icon)}" alt=""></i>${row.notable ? `<em>${escape(name(branch))}${row.both ? text(" II", "・極意") : ""}</em>` : ""}</button>`; }).join(""); }).join("");
    let info = `<p class="muted">${text(`Only ${title} can take these. ${ASCEND_POINTS} points fill two of the three paths.`, `只有${title}拿得到。${n > 2 ? `${ASCEND_POINTS} 點剛好點滿兩條路，第三條要取捨。` : ""}點一格看說明。`)}</p>`;
    if (picked) {
      const [arm, step] = picked, row = armStep(asc.def, arm, step), got = asc.arms[arm], cost = step + 1 - got, branch = asc.def.branches[arm];
      info = `<div class="star-title big"><b>${escape(name(branch))}${row.both ? text(" II", "・極意") : ""}</b><small>${row.notable ? text("Major", "大點") : text("Minor", "小點")}</small></div>
        <div class="tree-body">${row.both ? `<p>${text("These skills also gain their other mastery (except its final talent):", "這兩招的另一種精通也一起生效（最後的終極天賦除外）：")}<b>${row.skills.map(s => escape(skillName(s.id))).join("、")}</b></p>` : row.skills.length ? `<p>${text("Learn both skills without walking the tree:", "不用走天賦樹，直接學會：")}<b>${row.skills.map(s => escape(skillName(s.id))).join("、")}</b></p>${row.skills.map(s => `<p class="muted">${escape(skillName(s.id))}：${escape(plain(ui.skills[s.id].desc?.(1)))}</p>`).join("")}` : ""}
        ${row.passives.length ? `<ul class="tree-list">${row.passives.map(p => `<li><b>${escape(name(p))}</b> ${escape(plain(ui.thirdText(p, ascendRank(p))))}</li>`).join("")}</ul>` : ""}</div>
        <div class="btn-row">${step < got ? `<button class="ro-btn" data-arm-set="${arm}.${step}">${text("Refund to here", `退掉（${got - step} 點）`)}</button>` : `<button class="ro-btn primary" data-arm-set="${arm}.${step + 1}"${cost > asc.left ? " disabled" : ""}>${text(`Take (${cost})`, `點亮（${cost} 點）`)}</button>`}</div>${step >= got && cost > asc.left ? `<p class="req">${text("Not enough points. Refund another path first.", "點數不夠，先退掉另一條路。")}</p>` : ""}`;
    }
    const taught = asc.arms.flatMap((got, arm) => got >= 2 ? asc.def.branches[arm].skills.map(s => s.id) : []).filter(id => plan.pool.includes(id));
    return `<div class="star-panel asc-panel"><div class="star-head"><span>${text("Points left", "剩餘點數")} <b>${asc.left}</b><small>/${asc.total}</small></span></div>${slots(plan)}
      <div class="star-board asc-board"><svg viewBox="0 0 100 400" preserveAspectRatio="none">${lines}</svg>${dots}<div class="asc-core"><b>${escape(title)}</b></div></div>
      <div class="star-detail">${info}</div>${taught.length ? `<div class="tree-taught">${taught.map(id => `<button data-carry="${id}" class="${plan.equipped.includes(id) ? "on" : ""}"><img src="${ui.icon(ui.skills[id].icon)}" alt=""><span>${escape(skillName(id))}<small>${plan.equipped.includes(id) ? text("carried", "✓ 帶著") : text("tap to carry", "點一下帶上")}</small></span></button>`).join("")}</div>` : ""}</div>`;
  }
  const slots = plan => `<div class="sky-slots"><small>${text("Carried", "帶進場")} ${plan.equipped.length}/${plan.max}</small>${Array.from({ length: plan.max }, (_, i) => { const id = plan.equipped[i]; return id ? `<button class="on" data-go="${id}" aria-label="${escape(skillName(id))}"><img src="${ui.icon(ui.skills[id].icon)}" alt=""></button>` : "<span></span>"; }).join("")}</div>`;

  function render(options) {
    const { board: root, hero: read, job, reset: resetButton, specReset, onChange, onJob, onAdvance, close, locked } = options;
    const hero = read(), state = starState(hero), asc = state && ascendancy(hero);
    // 開著天賦樹時，其他職業分頁都由這裡接手；還沒三轉的昇華頁交給轉職畫面。
    if (!state || job === ASCEND_TAB && !asc) return false;
    ensureStyle();
    if (view.hero !== hero.id) { Object.assign(view, { hero: hero.id, node: null, find: "", open: null, undo: null, arm: null }); focus(state.start, .3); const n = nodeOf(state.start), far = Math.hypot(n.x, n.y); if (far) { view.x += n.x / far * 420; view.y += n.y / far * 420; } }
    resetButton.closest(".cp-reset-row").classList.add("hidden");
    specReset?.classList.add("hidden");
    const plan = ui.plan(hero), tabHtml = tabs(hero, job, ""), again = () => render(options);
    const step = !locked && onAdvance ? ui.advance(hero) : null;
    const advance = step ? `<div class="btn-row job-advance"><button class="ro-btn primary" id="cp-advance"${step.ready ? "" : " disabled"}>${text("Change job", "轉職")}・${step.label}</button>${step.ready ? "" : `<span class="muted">Job Lv ${step.level}（${hero.jobLevel}）</span>`}</div>` : "";
    if (job === ASCEND_TAB) root.innerHTML = tabHtml + ascend(hero, state, asc, plan);
    else {
      const hits = found(view.find);
      root.innerHTML = `${advance}${tabHtml}<div class="star-panel tree-panel${view.full ? " full" : ""}">
        <div class="star-head"><span>${text("Points left", "剩餘點數")} <b>${state.left}</b><small>/${state.points.total}</small></span>
          <button class="ro-btn small" data-open="plans">${text("Suggested", "推薦路線")}</button>${view.undo ? `<button class="ro-btn small" data-act="undo">${text("Undo", "復原")}</button>` : ""}
          <button class="ro-btn small" data-act="reset"${state.spent ? "" : " disabled"}>${text("Reset", "重置")}</button></div>
        ${state.auto ? `<p class="muted">${text("Filled in for you with the suggested route. Change anything, it is always free.", "已先照推薦路線幫你點好，隨時免費更改。")}</p>` : ""}
        ${view.open === "plans" ? `<div class="star-plans">${plans(hero).map(p => `<button class="ro-btn" data-plan="${p.id}"><span><b>${name(p)}</b><small>${text(p.noteEn, p.noteZh)}</small></span></button>`).join("")}</div>` : ""}
        ${slots(plan)}
        <div class="tree-find"><input type="search" placeholder="${text("Find a skill, talent or class", "找技能、能力或職業")}" value="${escape(view.find)}" enterkeyhint="search">${hits.length ? `<div>${hits.map(h => `<button data-go="${h.id}">${escape(h.label)}</button>`).join("")}</div>` : view.find.trim() ? `<p class="muted">${text("Nothing found.", "找不到。")}</p>` : ""}</div>
        <div class="tree-canvas"><canvas></canvas><div class="tree-tools"><button data-tool="in" aria-label="${text("Zoom in", "放大")}">＋</button><button data-tool="out" aria-label="${text("Zoom out", "縮小")}">−</button><button data-tool="home" aria-label="${text("My start", "回起點")}">⌂</button><button data-tool="all" aria-label="${text("Whole tree", "看全圖")}">◎</button><button data-tool="full" aria-label="${text("Full screen", "全螢幕")}">${view.full ? "✕" : "⛶"}</button></div></div>
        <div class="star-detail${view.node ? "" : " idle"}">${detail(hero, state, plan)}</div></div>`;
    }

    // 改動前先記住目前的節點，按錯可以復原一次。
    const change = run => {
      if (locked) return;
      const target = read(), nodes = [...starState(target).owned], from = starState(target).start;
      if (run(target) === false) return;
      const after = starState(target);
      view.undo = after.start === from && nodes.some(id => !after.owned.has(id)) ? nodes.filter(id => id !== from) : null;
      ui.chime();
      onChange();
    };
    // 說明框固定在畫面下方，選到的節點被蓋住時把樹往上移。
    const reveal = () => {
      const n = view.node && nodeOf(view.node), area = root.querySelector(".tree-canvas"), box = root.querySelector(".star-detail");
      if (!n || !area) return;
      const a = area.getBoundingClientRect(), low = Math.min(a.bottom, box.getBoundingClientRect().top) - 46, y = a.top + a.height / 2 + (n.y - view.y) * view.zoom;
      if (y > low) { view.y += (y - Math.max(low, a.top + 46)) / view.zoom; clampView(); paint(); }
    };
    const on = (selector, run) => { for (const el of root.querySelectorAll(selector)) el.onclick = () => run(el.dataset, el); };
    const tryCarry = (target, id) => { const now = ui.plan(target); if (!carry(target, id, now)) return false; if (!starState(target).main) setMain(target, id); return true; };
    const advanceButton = root.querySelector("#cp-advance");
    if (advanceButton) advanceButton.onclick = () => { close(); onAdvance(step.stage); };
    on(".tree-job", data => { close(); onJob(data.job); });
    on("[data-arm]", data => { view.arm = data.arm.split(".").map(Number); again(); });
    on("[data-arm-set]", data => { const [arm, level] = data.armSet.split(".").map(Number); change(target => setArm(target, arm, level)); });
    on("[data-carry]", data => change(target => { if (ui.plan(target).equipped.includes(data.carry)) leave(target, data.carry, ui.plan(target)); else return tryCarry(target, data.carry); }));
    on("[data-go]", data => { if (!nodeOf(data.go)) return; view.find = ""; view.node = data.go; focus(data.go, Math.max(.6, view.zoom)); if (job !== ASCEND_TAB) { again(); root.querySelector(".tree-canvas").scrollIntoView({ block: "start" }); reveal(); } else onJob(STAR_TAB); });
    on("[data-act=close]", () => { view.node = null; again(); });
    on("[data-open]", data => { view.open = view.open === data.open ? null : data.open; again(); });
    on("[data-plan]", data => { view.open = null; change(target => applyPlan(target, data.plan)); });
    on("[data-side]", data => change(target => setPath(target, nodeOf(view.node).skill, data.side)));
    on("[data-start]", data => change(target => setStart(target, data.start)));
    on("[data-act=take]", () => change(target => { if (!take(target, view.node)) return false; const { skill } = nodeOf(view.node); if (skill) tryCarry(target, skill); }));
    on("[data-act=drop]", () => change(target => { if (!drop(target, view.node)) return false; const lit = starSkills(target), native = ui.pool(target); if (Array.isArray(target.runSkills)) target.runSkills = target.runSkills.filter(id => lit.includes(id) || native.includes(id)); }));
    on("[data-act=carry]", () => change(target => tryCarry(target, nodeOf(view.node).skill)));
    on("[data-act=leave]", () => change(target => leave(target, nodeOf(view.node).skill, ui.plan(target))));
    on("[data-act=main]", () => change(target => setMain(target, nodeOf(view.node).skill)));
    on("[data-act=reset]", () => { view.node = null; change(target => reset(target)); });
    on("[data-act=undo]", () => { const nodes = view.undo; change(target => restore(target, nodes)); });
    const card = root.querySelector(".star-card");
    if (card) card.onchange = () => change(target => setCard(target, view.node, card.value ? Number(card.value) : null));
    const search = root.querySelector(".tree-find input");
    if (search) search.oninput = () => { view.find = search.value; if (search.composing) return; again(); const box = root.querySelector(".tree-find input"); box.focus(); box.setSelectionRange(box.value.length, box.value.length); };
    if (search) { search.addEventListener("compositionstart", () => { search.composing = true; }); search.addEventListener("compositionend", () => { search.composing = false; search.oninput(); }); }
    const canvas = root.querySelector(".tree-canvas canvas");
    if (canvas) {
      let queued = false;
      paint = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; if (canvas.isConnected) draw(canvas, read(), starState(read())); }); };
      const zoom = wire(canvas, id => { view.node = id; again(); reveal(); });
      on("[data-tool]", ({ tool }) => {
        if (tool === "in") zoom(1.35); else if (tool === "out") zoom(1 / 1.35);
        else if (tool === "home") { view.node = null; focus(state.start, .5); again(); } else if (tool === "all") { view.node = null; again(); view.x = view.y = 0; const b = root.querySelector(".tree-canvas").getBoundingClientRect(); view.zoom = Math.min(b.width, b.height) / 3900; clampView(); paint(); }
        else { view.full = !view.full; again(); }
      });
      new ResizeObserver(() => paint()).observe(canvas);
      paint();
    }
    if (locked) for (const el of root.querySelectorAll("[data-act], [data-plan], [data-side], [data-start], [data-arm-set], [data-carry], .star-card")) el.disabled = true;
    return true;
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
