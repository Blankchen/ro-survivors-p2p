// 天賦頁籤裡的星盤分頁。手機優先：一次看一區，點節點先看說明與要花幾點，再按按鈕確定。
// 三個階段的版面順序相同：帶進場的技能（最上面那一列，挑技能時在這裡展開）→ 加強 → 進階設定（收合）。
import { NODES, EDGES, REGIONS, KEYSTONE_LIMIT, SOCKET_LIMIT, MAX_POINTS, LEVEL_POINTS, BOSS_POINTS, starState, regionNodes, route, blocked, dropped, take, drop, reset, restore, setMain, setCard, setJewel, setStart, picksStart, plans, applyPlan, jewelAt, jewelRange, ownedJewels } from "./chart.js";
import { RANKS, describeJewel, jewelIcon, jewelRank, nextRank } from "./jewels.js";
import { allowed, light, unlight } from "./sky.js";
import { SUPPORTS, activeSupports, slotsOf, supportBlocked, toggleSupport } from "./supports.js";
import { nodeIcon, regionIcon, regionScene } from "./art.js";
import { describeStar, starName, mainSkill, COMPANIONS } from "./effects.js";
import { applyRecommended, recommendedBuilds } from "./recommended.js";
import { snapshotBuild, restoreBuild } from "../build-code.js";
import { ASCENDANCIES } from "../jobs/ascend.js";
import { jobPower } from "../jobs/balance.js";

import { autoLabel, autoOn, followRoute, toggleAuto } from "../auto-build.js";

export const STAR_TAB = "@star";
const HEIGHT = 496;
const escape = value => String(value).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export function createPanel(ui) {
  const { text } = ui, name = row => text(row.en, row.zh), regionOf = id => REGIONS.find(r => r.id === id);
  const view = { mode: "chart", more: false, line: null, job: null, skill: null, hero: null, region: null, node: null, open: null, undo: null };

  function tabs(hero, active, html) {
    const state = starState(hero);
    // 選了流派的角色沒有星盤，整個頁籤都不顯示；要帶的技能在職業星盤那一頁選。
    if (!state || ui.stage(hero) < 2) return html;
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
      ${missing ? `<p class="req">${text("You are not carrying this skill.", "這招還沒帶進場，按最上面的「更換技能」帶上才會生效。")}</p>` : ""}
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
    // 選到星位時畫出珠寶的影響範圍；已嵌珠寶的星位一直畫著。
    const socket = `${region.id}.o`, gem = state.jewels[socket]?.jewel, near = gem || view.node === socket ? jewelRange(socket) : [];
    const dots = nodes.map(n => {
      const cls = ["star-node", n.type, state.owned.has(n.id) ? "on" : "", path.includes(n.id) ? "next" : "", gone.length > 1 && gone.includes(n.id) ? "gone" : "", view.node === n.id ? "picked" : "", near.includes(n.id) ? "near" : ""].filter(Boolean).join(" ");
      const label = n.type === "big" || n.type === "keystone" ? `<em>${escape(name(n))}</em>` : "";
      const mark = n.type === "socket" && gem ? `<img src="${jewelIcon(gem)}" alt="">` : n.type === "socket" ? `<span>${state.cards[n.id] ? "◆" : "◇"}</span>` : `<img src="${ui.icon(nodeIcon(n))}" alt="">`;
      return `<button class="${cls}" data-node="${n.id}" style="left:${n.x}%;top:${n.y}px" aria-label="${escape(starName(n, text))}"><i>${mark}</i>${label}</button>`;
    }).join("");
    const i = REGIONS.indexOf(region), side = step => REGIONS[(i + step + REGIONS.length) % REGIONS.length];
    const edge = (step, arrow) => `<button class="star-side ${step < 0 ? "left" : "right"}" data-region="${side(step).id}">${step < 0 ? arrow : ""}${name(side(step))}${step > 0 ? arrow : ""}</button>`;
    return `<div class="star-board" style="${gem ? `--jewel:${gem.color};` : ""}height:${HEIGHT}px;--star:${region.color};--scene:url('${regionScene(region.id)}')">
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

  function jewelPicker(state, node) {
    const now = state.jewels[node.id], open = view.open === "jewels", info = now && describeJewel(now.jewel, now.rank, text);
    const stars = rank => "★".repeat(rank) + "☆".repeat(RANKS.length - rank);
    const lit = jewelRange(node.id).filter(id => state.owned.has(id)).length;
    const head = `<div class="star-jewel">${now ? `<img src="${jewelIcon(now.jewel)}" alt="">` : ""}<span>${now ? `<b>${name(now.jewel)} ${stars(now.rank)}</b><small>${info.line}</small>${info.bad ? `<small class="req">${text("Cost: ", "代價：")}${info.bad}</small>` : ""}` : `<b>${text("No jewel", "還沒嵌珠寶")}</b>`}
      <small>${text(`${lit} of ${jewelRange(node.id).length} stars in range are lit`, `範圍（圈起來的星）點亮 ${lit}/${jewelRange(node.id).length}`)}</small></span><button class="ro-btn small" data-open="jewels">${open ? text("Close", "收起") : now ? text("Change", "更換") : text("Set jewel", "嵌珠寶")}</button></div>`;
    if (!open) return head;
    const rows = ownedJewels().sort((a, b) => !!b.count - !!a.count);
    return `${head}${rows.some(row => row.count) ? "" : `<p class="muted">${text("Beat stage bosses to find star jewels. Your first win always drops one.", "打贏關卡頭目會掉珠寶，第一次打贏一定掉一顆。")}</p>`}<div class="star-jewels">${now ? `<button data-jewel="">${text("Take it out", "拿下珠寶")}</button>` : ""}${rows.map(({ jewel, count }) => {
      const rank = jewelRank(count), next = nextRank(count), d = describeJewel(jewel, rank, text), at = Object.entries(state.jewels).find(([id, row]) => row.jewel === jewel && id !== node.id);
      return `<button data-jewel="${jewel.id}" class="${now?.jewel === jewel ? "on" : ""}"${count && now?.jewel !== jewel ? "" : " disabled"}><img src="${jewelIcon(jewel)}" alt=""><span><b>${name(jewel)} ${stars(rank)}</b><small>${d.line}</small>${d.bad ? `<small class="req">${text("Cost: ", "代價：")}${d.bad}</small>` : ""}
        <small>${count ? next ? text(`${count}/${next} for the next rank`, `${count} 顆，${next} 顆升下一階`) : text("Highest rank", "已滿階") : text("Not found yet", "還沒打到")}${at ? text("; moves here from another socket", `；會從${regionOf(at[0].split(".")[0]).zh}區搬過來`) : ""}</small></span></button>`;
    }).join("")}</div>`;
  }

  /** 這一點被珠寶改成什麼，沒受影響是空字串。 */
  function jewelNote(state, node) {
    const row = jewelAt(state, node.id), kind = row?.jewel.kind;
    if (!row || !(node.type === "small" ? ["boost", "full", "turn"] : node.type === "big" ? ["boost", "facet"] : []).includes(kind)) return "";
    return `<p class="star-touched">◆ ${name(row.jewel)}${text(": ", "：")}${node.type === "big" && kind === "boost" ? text("this star does nothing", "這顆大點失效") : describeJewel(row.jewel, row.rank, text).line}</p>`;
  }

  function detail(hero, state, sources) {
    const node = NODES.get(view.node);
    if (!node) return `<p class="muted">${text("Tap a star to see what it does.", "點一顆星看效果，確定後才會花點數。")}</p>`;
    const info = describeStar(node, sources, text), why = blocked(state, node.id), path = route(state, node.id), gone = dropped(state, node.id), owned = state.owned.has(node.id);
    const kind = { small: text("Minor", "小點"), big: text("Major", "大點"), keystone: text("Keystone", "基石"), socket: text("Socket", "珠寶與卡片"), start: text("Start", "起點") }[node.type];
    const reason = why === "points" ? text(`Needs ${path.length} points, ${state.left} left.`, `需要 ${path.length} 點，剩下 ${state.left} 點不夠。`)
      : why === "keystones" ? text(`Only ${KEYSTONE_LIMIT} keystones at a time.`, `基石最多同時點 ${KEYSTONE_LIMIT} 個，要先退掉一個。`)
        : why === "sockets" ? text(`Only ${SOCKET_LIMIT} star sockets at a time.`, `星位最多同時開 ${SOCKET_LIMIT} 個，要先退掉一個。`) : "";
    const others = node.bridge === undefined ? [] : [node.from, node.into].filter(id => id !== view.region);
    return `<div class="star-title ${node.type}">${nodeIcon(node) ? `<img src="${ui.icon(nodeIcon(node))}" alt="">` : ""}<b>${escape(starName(node, text))}</b><small>${kind}</small></div>${info.lines.map(line => `<p>${escape(line)}</p>`).join("")}
      ${info.bad ? `<p class="req">${text("Cost: ", "代價：")}${escape(info.bad)}</p>` : ""}${info.now ? `<p class="muted">${escape(info.now)}</p>` : ""}
      ${jewelNote(state, node)}${node.type === "socket" && owned ? jewelPicker(state, node) + cardPicker(hero, state, node) : ""}${reason ? `<p class="req">${reason}</p>` : ""}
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

  // ───── 技能星圖 ─────
  const TIER = { 1: ["一轉", "First"], 2: ["二轉", "Second"], 3: ["進階", "Advanced"], 4: ["三轉", "Third"] };
  const TYPE = { single: ["單體", "Single"], aoe: ["範圍", "Area"], control: ["控制", "Control"], projectile: ["投射", "Projectile"], buff: ["增益", "Buff"], multi: ["多段", "Multi-hit"], zone: ["地面", "Zone"], orbit: ["環繞", "Orbit"] };
  const LINES = { swordsman: "swordsman", acolyte: "acolyte", mage: "mage", thief: "thief", archer: "archer", merchant: "merchant", taekwon: "swordsman", ninja: "thief", gunslinger: "archer", novice: "acolyte" };
  const stripped = html => String(html ?? "").replace(/<[^>]+>/g, "");

  function sky(hero) {
    const rows = ui.sky(), plan = ui.plan(hero), foreign = ui.foreign(hero), native = plan.pool.filter(id => !foreign.includes(id));
    const lines = Object.keys(LINES).filter(line => rows.some(row => row.line === line)), mine = ui.rules.chain(hero.job);
    if (!lines.includes(view.line)) view.line = lines.includes(mine[0]) ? mine[0] : lines[0];
    const inLine = rows.filter(row => row.line === view.line), jobs = [...new Set(inLine.map(row => row.job))];
    if (!jobs.includes(view.job)) view.job = jobs.includes(mine.at(-1)) ? mine.at(-1) : jobs[0];
    const title = job => (inLine.find(row => row.job === job) ?? rows.find(row => row.job === job)).name, lineName = line => rows.find(row => row.line === line).name;
    const lit = id => plan.equipped.includes(id), sum = list => list.reduce((n, row) => n + row.skills.filter(lit).length, 0), badge = n => n ? `<small>${n}</small>` : "";
    const sections = inLine.filter(row => row.job === view.job).map(row => {
      const place = i => [12.5 + i % 4 * 25, Math.floor(i / 4) * 88 + 34 + (i % 2 ? 14 : 0)], height = Math.ceil(row.skills.length / 4) * 88 + 14;
      // 同一排由左到右相連，換排時接到正下方，看起來像一條星座。
      const order = row.skills.map((_, i) => Math.floor(i / 4) % 2 ? Math.min(row.skills.length - 1, Math.floor(i / 4) * 4 + 3) - i % 4 : i);
      const path = order.slice(1).map((to, i) => { const [a, b] = [place(order[i]), place(to)], on = lit(row.skills[order[i]]) && lit(row.skills[to]); return `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" class="${on ? "on" : ""}"/>`; }).join("");
      const open = native.includes(row.skills[0]) || allowed(hero, row.skills[0]);
      return `<div class="sky-title"><b>${escape(row.name)}</b><small>${text(TIER[row.tier][1], TIER[row.tier][0])}${open ? "" : ` 🔒 ${text("reach this tier first", "自己也要轉到這一階")}`}</small></div>
        <div class="sky-stars" style="height:${height}px"><svg viewBox="0 0 100 ${height}" preserveAspectRatio="none">${path}</svg>${row.skills.map((id, i) => { const [x, y] = place(i);
          return `<button class="star-node big sky-node${lit(id) ? " on" : ""}${view.skill === id ? " picked" : ""}" data-skill="${id}" style="left:${x}%;top:${y}px"><i><img src="${ui.icon(ui.skills[id].icon)}" alt=""></i><em>${escape(skillName(id))}</em></button>`; }).join("")}</div>`;
    }).join("");
    const slots = Array.from({ length: plan.max }, (_, i) => { const id = plan.equipped[i]; return id ? `<button class="on" data-skill="${id}" aria-label="${escape(skillName(id))}"><img src="${ui.icon(ui.skills[id].icon)}" alt=""></button>` : "<span></span>"; }).join("");
    return `<div class="star-head sky-head"><span>${text("You chose", "你選了")} <b>${plan.equipped.length}</b><small>/${plan.max}</small></span><button class="ro-btn small primary" data-act="picked">${text("Done", "選好了")}</button></div><div class="sky-slots">${slots}</div>
      <p class="muted">${text("Bring any skill of any class. Empty slots are filled with suggested skills when a run starts.", "所有職業的技能都能帶，不限自己的職業。沒選滿的格子，進場時由系統推薦補滿。")}</p>
      <div class="sky-lines">${lines.map(line => `<button data-line="${line}" class="${line === view.line ? "on" : ""}"><b>${escape(lineName(line))}</b>${badge(sum(rows.filter(row => row.line === line)))}</button>`).join("")}</div>
      ${jobs.length > 1 ? `<div class="sky-jobs">${jobs.map(job => `<button data-skyjob="${job}" class="${job === view.job ? "on" : ""}">${escape(title(job))}${badge(sum(inLine.filter(row => row.job === job)))}</button>`).join("")}</div>` : ""}
      <div class="star-board sky-board" style="--star:${regionOf(LINES[view.line]).color};--scene:url('${regionScene(LINES[view.line])}')">${sections}</div>
      <div class="star-detail">${skyDetail(hero, plan, native, rows)}</div>`;
  }
  function skyDetail(hero, plan, native, rows) {
    const id = view.skill, skill = ui.skills[id], row = rows.find(r => r.skills.includes(id));
    if (!skill || !row) return `<p class="muted">${text("Tap a skill to see it.", "點一招看說明，再決定要不要帶。")}</p>`;
    const on = plan.equipped.includes(id), fixed = plan.fixed.includes(id), own = native.includes(id), full = plan.equipped.length >= plan.max, open = own || allowed(hero, id), type = TYPE[skill.type], main = mainSkill(hero) === id;
    return `<div class="star-title"><img src="${ui.icon(skill.icon)}" alt=""><b>${escape(skillName(id))}</b><small>${escape(row.name)}${type ? `・${text(type[1], type[0])}` : ""}</small></div>
      <p>${escape(stripped(skill.desc?.(1)))}</p>
      ${own ? "" : `<p class="muted">${text("From another class: no weapon or shield needed, and it uses your highest attack.", "外職技能：不用換武器或盾牌，用你最高的攻擊力計算。")}</p>`}
      ${fixed ? `<p class="muted">${text("Granted by a talent, always carried.", "天賦給的技能，固定帶進場。")}</p>` : !on && !open ? `<p class="req">${text("Reach this job tier first.", "自己也要轉到這一階才能帶。")}</p>` : !on && full ? `<p class="req">${text(`All ${plan.max} slots are used. Remove one first.`, `已經帶滿 ${plan.max} 招，先拿下一招。`)}</p>` : ""}
      <div class="btn-row">${fixed ? "" : on ? `<button class="ro-btn" data-act="unlight">${text("Remove", "拿下這招")}</button>` : `<button class="ro-btn primary" data-act="light"${full || !open ? " disabled" : ""}>${text("Bring it", "帶進場")}</button>`}
      ${on ? `<button class="ro-btn" data-act="main"${main ? " disabled" : ""}>${main ? text("Main skill", "✓ 主修中") : text("Set as main", "設為主修")}</button>` : ""}</div>`;
  }

  // ───── 輔助寶石 ─────
  function supports(hero, pool) {
    const active = activeSupports(hero), max = slotsOf(hero), main = currentMain(hero, pool);
    const why = { unfit: text("Does nothing for this skill", "對這招沒有作用"), clash: text("Clashes with another support", "和已嵌的輔助互斥"), full: "", main: "" };
    const order = SUPPORTS.map(s => ({ s, on: active.includes(s), no: supportBlocked(hero, s.id) })).sort((a, b) => (a.no === "unfit") - (b.no === "unfit"));
    return `<p class="muted">${text("Supports change how your main skill plays. Swap them free at any time; changes apply from the next run.", "輔助寶石會改變主修技能的打法，隨時免費更換，下一場生效。")}</p>${mainRow(hero, pool)}
      <div class="gem-slots">${Array.from({ length: max }, (_, i) => active[i] ? `<button class="on" data-gem="${active[i].id}"><img src="${ui.icon(active[i].icon)}" alt=""><b>${name(active[i])}</b></button>` : `<span>${text("Empty", "空格")}</span>`).join("")}</div>
      ${max < 3 ? `<p class="muted">${text("Your third job opens a third slot.", "三轉後多開第 3 格。")}</p>` : ""}
      ${main ? `<div class="gem-list">${order.map(({ s, on, no }) => `<button data-gem="${s.id}" class="${on ? "on" : ""}" aria-pressed="${on}"${no ? " disabled" : ""}><img src="${ui.icon(s.icon)}" alt=""><span><b>${on ? "✓ " : ""}${name(s)}</b><small>${text(s.den, s.dzh)}</small><small class="req">${text("Cost: ", "代價：")}${text(s.cen, s.czh)}</small>${why[no] ? `<small>${why[no]}</small>` : ""}</span></button>`).join("")}</div>` : `<p class="req">${text("Choose a main skill first.", "先在上面選一招主修技能。")}</p>`}`;
  }

  // ───── 推薦流派 ─────
  const USE = { boss: ["打王", "Bosses"], clear: ["清怪", "Crowds"], alt: ["另一種打法", "Another style"] };
  /** 目前就是這一套：主修、輔助、帶進場的技能與昇華都一樣。 */
  function using(hero, build) {
    const same = (a, b) => a?.length === b.length && b.every(id => a.includes(id));
    return hero.starChart?.main === build.main && same(hero.starChart.supports, build.supports) && same(hero.runSkills, build.skills) && (build.branch < 0 || same(hero.thirdJob?.ascend, build.ascend));
  }
  function buildCards(hero) {
    const list = recommendedBuilds(hero), power = Math.round((jobPower(hero) - 1) * 100);
    if (!list.length) return `<p class="muted">${text("Change to a second job to see suggested builds.", "轉職到二轉後，這裡會有推薦流派可以一鍵套用。")}</p>`;
    return `<p class="muted">${text("Tested setups for your job. One tap sets the talents, ascendancy, stars, supports and carried skills. Your gear is never touched.", "實測過的搭配，按一下就配好三轉天賦、昇華、星盤、輔助寶石和帶進場的技能，不會動到裝備。之後可以自己再改。")}</p>
      ${view.before ? `<div class="build-undo"><span>${text("Applied. Changes start next run.", "已套用，下一場生效。")}</span><button class="ro-btn small" data-act="unbuild">${text("Undo", "復原成原本的")}</button></div>` : ""}
      <div class="build-list">${list.map((b, i) => {
        const on = using(hero, b), star = NODES.get(b.plan), gems = b.supports.map(id => SUPPORTS.find(s => s.id === id)).filter(Boolean);
        const picked = (ASCENDANCIES[b.def.id] ?? []).filter(row => b.ascend.includes(row[0])).map(row => text(row[2], row[1]));
        const line = (label, value) => value ? `<small><i>${label}</i>${escape(value)}</small>` : "";
        return `<article class="${on ? "on" : ""}"><header><img src="${ui.icon(ui.skills[b.main].icon)}" alt=""><span><em class="use-${b.use}">${text(USE[b.use][1], USE[b.use][0])}</em><b>${escape(skillName(b.main))}</b></span>
          <button class="ro-btn small${on ? "" : " primary"}" data-build="${i}">${on ? text("Apply again", "重新套用") : text("Apply", "套用")}</button></header>
          ${line(text("Branch", "分支"), b.title && text(b.title.en, b.title.zh))}${line(text("Ascendancy", "昇華"), picked.join(text(", ", "、")))}${line(text("Stars", "星盤"), star && name(star))}${line(text("Supports", "輔助"), gems.map(name).join(text(", ", "、")))}
          <div class="build-skills">${b.skills.map(id => `<img src="${ui.icon(ui.skills[id].icon)}" alt="${escape(skillName(id))}" title="${escape(skillName(id))}">`).join("")}</div></article>`;
      }).join("")}</div>
      ${power ? `<p class="muted">${text(`Job balance: damage ${power > 0 ? "+" : ""}${power}%.`, `職業平衡：這個職業目前傷害 ${power > 0 ? "+" : "−"}${Math.abs(power)}%。`)}</p>` : ""}`;
  }

  const enter = hero => { if (view.hero !== hero.id) Object.assign(view, { mode: "chart", more: false, line: null, job: null, skill: null, hero: hero.id, region: null, node: null, open: null, undo: null, before: null }); };
  /** 最上面那一列的「更換技能」：進階二轉起才能挑；傳回現在是不是開著與切換的方法。 */
  function picker(hero, active) {
    if (!starState(hero) || ui.stage(hero) < 3) return null;
    return { open: active === STAR_TAB && view.hero === hero.id && view.mode === "sky", toggle() { const open = this.open; enter(hero); view.mode = open ? "chart" : "sky"; return STAR_TAB; } };
  }

  /** 進階設定那一行：不用打開就知道目前配了什麼、哪裡還空著。 */
  function moreNote(hero, state, pool, stage) {
    const main = currentMain(hero, pool), max = slotsOf(hero), on = activeSupports(hero).length;
    return `${text("Main", "主修")}：${main ? escape(skillName(main)) : `<em>${text("not chosen", "還沒選")}</em>`}${stage < 3 ? "" : `・${text("supports", "輔助寶石")} ${on < max ? `<em>${on}/${max}</em>` : `${on}/${max}`}`}`;
  }

  function render(options) {
    const { board: root, hero: read, reset: resetButton, tabs: tabHtml, onChange, onJob, close, locked } = options;
    const hero = read(), state = starState(hero);
    if (!state) return false;
    ensureStyle();
    enter(hero);
    const start = NODES.get(state.start), region = regionOf(view.region ?? start.region ?? start.from);
    view.region = region.id;
    const pool = ui.pool(hero), sources = ui.sources(hero), { points } = state, count = id => [...state.owned].filter(n => NODES.get(n).region === id).length;
    const where = ui.rules.openAll(hero) ? text(`This hero keeps all ${MAX_POINTS} points.`, `這個角色保留全部 ${MAX_POINTS} 點。`)
      : text(`Job levels ${points.fromLevel}/${LEVEL_POINTS}, bosses ${points.fromBoss}/${BOSS_POINTS}.`, `職業等級給 ${points.fromLevel}/${LEVEL_POINTS} 點，打倒不同頭目給 ${points.fromBoss}/${BOSS_POINTS} 點。`);
    resetButton.closest(".cp-reset-row").classList.add("hidden");
    const stage = ui.stage(hero);
    if (stage < 3 && view.mode !== "chart") view.mode = "chart";
    if (view.mode === "gems") view.more = true;
    const tool = (mode, label) => stage < 3 ? "" : `<button class="ro-btn small${view.mode === mode ? " active" : ""}" data-mode="${mode}">${label}</button>`;
    root.innerHTML = `${tabHtml}<div class="star-panel${locked ? " locked" : ""}">
      ${view.mode === "sky" ? `<section class="sk-pick">${sky(hero)}</section>` : ""}
      <div class="star-head sk-bar"><h3 class="sk-h"><u>2</u>${text("Boost: star chart", "加強：星盤")}</h3><span>${text("Star points left", "剩餘星盤點數")} <b>${state.left}</b><small>/${points.total}</small></span>
        ${tool("builds", text("Suggested builds", "推薦流派"))}<button class="ro-btn small${view.open === "plans" ? " active" : ""}" data-open="plans">${text("Suggested points", "推薦點法")}</button>
        <button class="ro-btn small${autoOn(hero, "stars") ? " active" : ""}" data-act="auto">${autoLabel(hero, "stars")}</button>
        <button class="ro-btn small" data-act="undo"${view.undo ? "" : " disabled"}>${text("Undo", "復原")}</button>
        <button class="ro-btn small" data-act="reset"${state.spent ? "" : " disabled"}>${text("Reset star chart", "重置星盤")}</button></div>
      ${view.mode === "builds" ? `<section class="sk-pick">${buildCards(hero)}</section>` : ""}${view.open === "plans" ? planRow(hero) : ""}
      <p class="muted sk-tip">${where}${text(" Resetting is always free. Changes apply from the next run.", "隨時免費重置，下一場開始生效。")}</p>
      <div class="star-regions">${REGIONS.map(r => `<button data-region="${r.id}" class="${r === region ? "on" : ""}" style="--star:${r.color}"><img src="${ui.icon(regionIcon(r.id))}" alt=""><b>${name(r)}</b><small>${count(r.id)}/18</small></button>`).join("")}</div>
      <div class="sk-split">${board(state, region)}<div class="star-detail">${detail(hero, state, sources)}</div></div>
      <details class="sk-more"${view.more ? " open" : ""}><summary><u>3</u><b>${text("Advanced settings", "進階設定")}</b><small>${moreNote(hero, state, pool, stage)}</small></summary>
        ${stage < 3 ? `${mainRow(hero, pool)}<p class="muted">${text("Your advanced second job opens skill choice, support gems and suggested builds.", "進階二轉後會開放更換技能、輔助寶石與推薦流派。")}</p>` : supports(hero, pool)}
        ${picksStart(hero) ? `<div class="star-start"><small>${text("Start from (resets the chart)", "星盤起點（更換會重置星盤）")}</small>${REGIONS.map(r => `<button data-start="${r.id}" class="${state.start === `${r.id}.s` ? "on" : ""}">${name(r)}</button>`).join("")}</div>` : ""}
        ${summary(state, sources)}</details></div>`;

    const again = () => render({ ...options, tabs: tabs(read(), STAR_TAB, tabHtml.replace(/<button class="ro-btn small tree-job star-tab.*?<\/button>/s, "")) });
    // 改動前先記住目前的節點，按錯可以復原一次。
    const change = (run, applied = null) => {
      if (locked) return;
      const target = read(), before = starState(target), nodes = [...before.owned].filter(id => id !== before.start), jewels = Object.fromEntries(Object.entries(before.jewels).map(([id, row]) => [id, row.jewel.id]));
      if (run(target) === false) return;
      if (!starState(target).main) { const main = currentMain(target, pool) ?? pool[0]; if (main) setMain(target, main); }
      view.undo = null; view.before = applied;
      const after = starState(target);
      if (nodes.some(id => !after.owned.has(id)) && before.start === after.start) view.undo = { nodes, jewels };
      ui.chime();
      onChange();
    };
    const on = (selector, run) => { for (const el of root.querySelectorAll(selector)) el.onclick = () => run(el.dataset, el); };
    on(".tree-job", data => { close(); onJob(data.job); });
    on("[data-mode]", data => { view.mode = view.mode === data.mode ? "chart" : data.mode; again(); });
    on("[data-act=picked]", () => { view.mode = "chart"; close(); onJob(STAR_TAB); });
    on("[data-build]", data => { const target = read(), before = snapshotBuild(target); view.node = null; change(own => { const build = recommendedBuilds(own)[data.build]; if (build) followRoute(own, build.plan); return !!build && applyRecommended(own, build, hero => ui.plan(hero).pool); }, before); });
    on("[data-act=unbuild]", () => { const { before } = view; change(target => { restoreBuild(target, before, text); }); });
    on("[data-gem]", data => change(target => { if (!starState(target).main && currentMain(target, pool)) setMain(target, currentMain(target, pool)); return toggleSupport(target, data.gem); }));
    on("[data-line]", data => { view.line = data.line; view.job = view.skill = null; again(); });
    on("[data-skyjob]", data => { view.job = data.skyjob; view.skill = null; again(); });
    on("[data-skill]", data => { view.skill = data.skill; const row = ui.sky().find(r => r.skills.includes(data.skill)); if (row) { view.line = row.line; view.job = row.job; } again(); reveal(root); });
    on("[data-act=light]", () => change(target => { const plan = ui.plan(target), foreign = ui.foreign(target); return light(target, view.skill, { native: plan.pool.filter(id => !foreign.includes(id)), carried: plan.equipped, max: plan.max }); }));
    on("[data-act=unlight]", () => change(target => unlight(target, view.skill)));
    on("[data-act=main]", () => change(target => setMain(target, view.skill)));
    on("[data-region]", data => { view.region = data.region; if (NODES.get(view.node)?.region) view.node = null; again(); });
    on("[data-node]", data => { view.node = data.node; again(); reveal(root); });
    on("[data-open]", data => { view.open = view.open === data.open ? null : data.open; again(); });
    on("[data-main]", data => { view.open = null; change(target => setMain(target, data.main)); });
    on("[data-start]", data => { view.region = data.start; view.node = null; change(target => setStart(target, data.start)); });
    on("[data-plan]", data => { view.open = null; view.node = null; view.region = data.plan.split(".")[0]; change(target => { followRoute(target, data.plan); return applyPlan(target, data.plan); }); });
    on("[data-act=take]", () => change(target => take(target, view.node)));
    on("[data-act=drop]", () => change(target => drop(target, view.node)));
    on("[data-act=auto]", () => { view.node = null; change(target => toggleAuto(target, "stars")); });
    on("[data-act=reset]", () => { view.node = null; change(target => { delete target.runOrder; return reset(target); }); });
    on("[data-act=undo]", () => { const { nodes, jewels } = view.undo; change(target => restore(target, nodes, jewels)); });
    on("[data-jewel]", data => { view.open = null; change(target => setJewel(target, view.node, data.jewel || null)); });
    const more = root.querySelector(".sk-more");
    more.ontoggle = event => { if (event.target === more) { view.more = more.open; if (!more.open && view.mode === "gems") view.mode = "chart"; } };
    const sum = root.querySelector(".star-sum");
    if (sum) sum.ontoggle = () => { view.open = sum.open ? "sum" : view.open === "sum" ? null : view.open; };
    const card = root.querySelector(".star-card");
    if (card) card.onchange = () => change(target => setCard(target, view.node, card.value ? Number(card.value) : null));
    if (locked) for (const el of root.querySelectorAll("[data-act]:not([data-act=picked]), [data-build], [data-plan], [data-main], [data-start], [data-gem], [data-jewel], .star-card")) el.disabled = true;
    return true;
  }
  return { tabs, render, picker };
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
