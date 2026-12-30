// 大星盤的畫面：打開星盤頁才載入。點一顆星先看說明與一共要花幾點，按按鈕就連同路上的星一起點亮。
import { CORES, TRAITS } from "../tree/cores.js";
import { describeRule } from "../jobs/rules.js";
import { describeNode } from "../tree/effects.js";
import { linesOf, STYLES } from "../tree/styles.js";
import { bondOf } from "../tree/bonds.js";
import { routeTags } from "../tree/card-panel.js";
import { adviseKit, AFFIX_NAMES } from "../tree/advice.js";
import { jewelIcon, jewelOf, jewelRank, nextRank, ownedJewels } from "../star/jewels.js";
import { autoLabel, autoOn, followRoute, toggleAuto } from "../auto-build.js";
import { savedOrder } from "../run-opening.js";
import { boardSeen, boardLine, dropStar, jobTitle, LEVEL_CAP, nextStar, setKit, setPath, setStars, setStart, takeStar, thirdOptions, thirdState, treeState } from "../jobs/state.js";
import { boardBlocked, boardDrop, boardGraph, boardList, boardPath, boardThemes, CAPS, gemArea, GEM_LIMIT, JOBS, KEY_LIMIT, LEVELS, RADIUS, START_NAMES, themeOf } from "./board.js";
import { fitJewels, jewelLine, openGems, setGem, wornJewels } from "./jewels.js";
import { defaultKit, knows, learnAt, SLOTS, skillTier } from "./save.js";

const escape = value => String(value).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const plain = html => String(html ?? "").replace(/<[^>]+>/g, "");
const SIZE = { start: 24, small: 8, big: 17, key: 24, gem: 13 }, MAX = 2.4, PHONE = 1.2;
const RINGS = [[545, 3], [370, 2], [222, 1]];

/** view 和「更換技能」按鈕共用：{ hero, kit }。 */
export function createBoardPanel(ui, view) {
  const { text } = ui, name = row => text(row.en, row.zh), skillName = id => ui.skills[id]?.name ?? id, icon = id => ui.skills[id] ? ui.icon(ui.skills[id].icon) : "";
  const FRESH = { node: null, zoom: 0, at: null, routes: false, kit: false, jewels: false, advice: false, more: false, undo: null, find: "" };
  const tierName = tier => text(["First", "Second", "Third"][tier - 1] + " job", `${"一二三"[tier - 1]}轉`);

  // ───── 說明 ─────
  const lines = node => node.core ? [text(CORES[node.core].gain[1], CORES[node.core].gain[0]), text(`Price: ${CORES[node.core].loss[1]}`, `代價：${CORES[node.core].loss[0]}`)] : node.gain ? linesOf(node.gain, text) : [];
  const words = new Map();
  /** 搜尋比對用：名稱、主題與說明。 */
  const wordsOf = node => { if (!words.has(node.id)) words.set(node.id, [node.zh, node.en, ...lines(node)].join(" ").toLowerCase()); return words.get(node.id); };
  const found = term => new Set(term ? [...boardGraph().nodes.values()].filter(n => n.type !== "start" && wordsOf(n).includes(term)).map(n => n.id) : []);
  function why(state, id, reason) {
    const node = state.graph.nodes.get(id);
    if (reason === "points") return text(`Needs ${boardPath(state, id).length} points; ${state.left} left.`, `要 ${boardPath(state, id).length} 點，還剩 ${state.left} 點。`);
    return ({ start: text("Another job's starting point.", "這是別的職業的起點。"), ring: text(`Opens at your ${node.ring === 2 ? "second" : "third"} job.`, `${node.ring === 2 ? "二" : "三"}轉之後才能點。`), job: text("Only for the mage line.", "只有法師一系能點。"),
      keys: KEY_LIMIT[state.tier] ? text(`At most ${KEY_LIMIT[state.tier]} keystones for now. Refund one first.`, `現在最多 ${KEY_LIMIT[state.tier]} 顆基石，先退掉一顆。`) : text("Keystones open at your second job.", "二轉之後才能點基石。"),
      clash: text("Does not work with a keystone you already have.", "和已經點的基石互相衝突，不能一起點。"), far: text("No way to reach it yet.", "目前走不到這裡。") })[reason] ?? "";
  }
  function sheet(state, worn) {
    const node = state.graph.nodes.get(view.node);
    if (!node) return `<div class="tm-sheet"><p class="tm-tip">${text("Tap any star to see what it does and what the way there costs.", "點任何一顆星，看它的效果，以及走到那裡一共要花幾點。")}</p></div>`;
    if (node.type === "start") {
      const trait = TRAITS[state.job], mine = node.id === state.start, pick = state.job === "super_novice" && !mine && JOBS.includes(node.id);
      return `<div class="tm-sheet"><header><span><b>${escape(text(START_NAMES[node.id][1], START_NAMES[node.id][0]))}</b><small>${mine ? text("Your starting point, free", "你的起點，不花點數") : text("Another job's starting point", "別的職業的起點")}</small></span>${pick ? `<div class="tm-act"><button class="ro-btn small primary" data-start="${node.id}">${text("Start here", "改從這裡出發")}</button></div>` : ""}</header>${mine && trait ? `<p class="tm-trait"><b>${text("Job trait", "職業專屬")}・${escape(name(trait))}</b>${escape(text(trait.line[1], trait.line[0]))}</p>` : ""}</div>`;
    }
    const on = state.owned.has(node.id), reason = on ? null : boardBlocked(state, node.id), path = on ? null : boardPath(state, node.id), gone = on ? boardDrop(state, node.id).length : 0, theme = node.theme && themeOf(node.theme), gem = worn.find(row => row.gem === node.id);
    const kind = { small: text("Minor star", "小點"), big: text("Major star", "大點"), key: text("Keystone", "基石"), gem: text("Jewel socket", "珠寶插槽") }[node.type];
    const pic = node.core ? icon(CORES[node.core].icon) : gem ? jewelIcon(jewelOf(gem.id)) : theme ? icon(theme.icon) : "";
    const body = node.type === "gem" ? gemBody(state, node, on, worn, gem) : lines(node).map((line, i) => `<p${node.core && i ? ` class="tm-loss"` : ""}>${escape(line)}</p>`).join("");
    return `<div class="tm-sheet" style="--lane:${node.color}"><header>${pic ? `<img src="${pic}" alt="">` : ""}<span><b>${escape(name(node))}${on ? " ✓" : ""}</b><small>${kind}${theme && node.type !== "small" ? `・${escape(name(theme))}` : ""}・${tierName(node.ring)}</small></span><div class="tm-act">${on
      ? `<button class="ro-btn small" data-off="${node.id}">${text(`Refund (+${gone})`, `退掉・還 ${gone} 點`)}</button>`
      : `<button class="ro-btn small primary" data-on="${node.id}"${reason ? " disabled" : ""}>${path ? path.length > 1 ? text(`Light the way · ${path.length}`, `連路一起點亮・${path.length} 點`) : text("Light up · 1", "點亮・1 點") : text("Light up", "點亮")}</button>${reason ? `<em>${escape(why(state, node.id, reason))}</em>` : ""}`}</div></header>${body}</div>`;
  }
  function gemBody(state, node, on, worn, gem) {
    const themes = [...new Set(gemArea(node.id).map(n => n.theme))].map(id => name(themeOf(id))).join(text(" and ", "、")), own = ownedJewels().filter(row => row.count);
    return `<p>${text(`A jewel here changes the ${themes} stars in the same ring.`, `嵌在這裡的珠寶，影響同一圈的${themes}星。`)}</p>${!on ? "" : !own.length ? `<p class="tm-tip">${text("Beat stage bosses to find jewels. Your first win always drops one.", "打贏關卡頭目會掉珠寶，第一次打贏一定掉一顆。")}</p>`
      : `<div class="tm-jewels">${own.map(({ jewel, count }) => { const here = gem?.id === jewel.id, rank = jewelRank(count), next = nextRank(count), used = worn.some(row => row.id === jewel.id), full = !here && !gem && !used && worn.length >= GEM_LIMIT; return `<article class="${here ? "on" : ""}"><img src="${jewelIcon(jewel)}" alt=""><div><b>${escape(name(jewel))} <small>${text(`rank ${rank}`, `${rank} 階`)}${next ? text(` · ${count}/${next} to the next`, `・${count}/${next} 顆升階`) : ""}</small></b><p>${escape(jewelLine(jewel.id, rank, text))}</p></div><button class="ro-btn small${here ? "" : " primary"}" data-jewel="${jewel.id}"${full ? " disabled" : ""}>${here ? text("Take out", "拿下") : used ? text("Move here", "移到這裡") : text("Set", "嵌上")}</button></article>`; }).join("")}</div>`}`;
  }

  // ───── 星圖 ─────
  function map(state, worn) {
    const { graph, owned } = state, target = view.node && !owned.has(view.node) ? view.node : null, plan = new Set(target ? boardPath(state, target) ?? [] : []), hits = found(view.find);
    const seen = (a, b) => owned.has(a) && owned.has(b) ? "on" : (plan.has(a) || owned.has(a)) && (plan.has(b) || owned.has(b)) ? "plan" : "";
    const rings = RINGS.map(([r, tier]) => `<circle class="bd-ring t${tier}${state.tier < tier ? " shut" : ""}" cx="${RADIUS}" cy="${RADIUS}" r="${r}"/>`).join("");
    const paths = graph.edges.map(([a, b]) => { const p = graph.nodes.get(a), q = graph.nodes.get(b); return `<line class="${seen(a, b)}" x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}"/>`; }).join("");
    const stars = [...graph.nodes.values()].map(n => {
      const r = SIZE[n.type], on = owned.has(n.id), gem = worn.find(row => row.gem === n.id), pic = n.core ? icon(CORES[n.core].icon) : n.type === "big" || n.type === "key" ? icon(themeOf(n.theme).icon) : gem ? jewelIcon(jewelOf(gem.id)) : "";
      const shape = n.type === "key" ? `<path class="tm-ring" d="M0 ${-r * 1.2}L${r * 1.2} 0L0 ${r * 1.2}L${-r * 1.2} 0Z"/>` : n.type === "gem" ? `<rect class="tm-ring" x="${-r}" y="${-r}" width="${r * 2}" height="${r * 2}" rx="4"/>` : `<circle class="tm-ring" r="${r}"/>`, side = n.type === "gem" ? r * 2 - 4 : r * 1.35;
      const label = n.type === "start" ? `<text class="bd-start" y="6">${escape(text(START_NAMES[n.id][1].slice(0, 3), START_NAMES[n.id][0][0]))}</text>` : n.type === "big" || n.type === "key" ? `<text class="tm-name" y="${r + (n.type === "key" ? 18 : 14)}">${escape(name(n))}</text>` : "";
      return `<g class="tm-star ${n.type}${on ? " on" : plan.has(n.id) ? " plan" : ""}${n.id === state.start ? " mine" : ""}${n.ring > state.tier ? " closed" : ""}${view.node === n.id ? " picked" : ""}${hits.has(n.id) ? " hit" : ""}" data-star="${n.id}" style="--lane:${n.color ?? "#ffd76a"}" transform="translate(${n.x} ${n.y})">${shape}${pic ? `<image href="${pic}" x="${-side / 2}" y="${-side / 2}" width="${side}" height="${side}"/>` : ""}${label}</g>`;
    }).join("");
    const names = [...new Set([...graph.nodes.values()].map(n => n.theme).filter(Boolean))].map((id, i) => `<text class="tm-arm" style="--lane:${themeOf(id).color}" x="${RADIUS + Math.sin(i * Math.PI / 6) * 572}" y="${RADIUS - Math.cos(i * Math.PI / 6) * 566 + 8}">${escape(name(themeOf(id)))}</text>`).join("");
    return `<svg class="tm-svg${view.find ? " finding" : ""}" viewBox="0 0 ${graph.width} ${graph.height}">${rings}<g class="tm-lines">${paths}</g>${stars}${names}</svg>`;
  }

  // ───── 帶進場的招 ─────
  const kitOwn = whole => JSON.stringify(whole.kit.map(r => r[0]).sort()) !== JSON.stringify(defaultKit(whole.line, whole.wheel.path).map(r => r[0]).sort());
  function kitList(whole, hero) {
    const { kit, graph, line, size } = whole, full = kit.length >= size, at = learnAt(line.id), later = graph.data.skills.filter(row => skillTier(row) > line.tier).length;
    const row = r => {
      const id = r[2], skill = ui.skills[id], on = kit.find(k => k[0] === id), can = knows(line, id);
      return `<article class="${on ? "on" : ""}${can ? "" : " none"}" data-kit-row="${id}"><header><img src="${ui.icon(skill.icon)}" alt=""><span><b>${escape(skillName(id))}${on ? " ✓" : ""}${can ? "" : `<em>${id.startsWith("advanced_") && !line.advanced && line.level >= at[id][1] ? text("Advanced second job", "進階二轉後學會") : text(`Job ${at[id][1]}`, `Job ${at[id][1]} 學會`)}</em>`}</b><small>${escape(plain(skill.desc?.(1)))}</small></span></header>${can ? `<div class="tm-ends">${["a", "b"].map(end => { const node = graph.nodes.get(`${id}.${end}`), used = on?.[1] === end;
        return `<button data-kit="${id}.${end}" class="${used ? "on" : ""}" aria-pressed="${used}"${!on && full ? " disabled" : ""}><b>${escape(name(node))}</b><small>${describeNode(whole, node, text, skillName).map(escape).join(" ")}</small></button>`; }).join("")}</div>` : ""}</article>`;
    };
    return `<section class="sk-pick"><div class="star-head"><span>${text("You bring", "帶進場")} <b>${kit.length}</b><small>/${size}</small></span><button class="ro-btn small" data-do="kitback"${kitOwn(whole) || savedOrder(hero).length ? "" : " disabled"}>${text("Reset skills", "重置帶進場")}</button><button class="ro-btn small primary" data-do="kit">${text("Done", "選好了")}</button></div><div class="tm-sheet tm-pick"><p class="tm-tip">${text(`Pick ${size} skills and how each one plays. Skills are learned by themselves as your job level rises. The first one is your main skill.`, `挑 ${size} 招，每招選一種打法。招式到了職業等級就自動學會；排第一的是主招，順序按最上面的「調整順序」改。`)}</p>${[3, 2, 1].filter(t => t <= line.tier).map(t => { const list = graph.data.skills.filter(r => skillTier(r) === t); return list.length ? `<h4>${tierName(t)}</h4>${list.map(row).join("")}` : ""; }).join("")}${later ? `<p class="tm-tip">${text(`${later} more skills after your next job change.`, `轉職後還有 ${later} 招可以學。`)}</p>` : ""}${full ? `<p class="tm-tip">${text("Full: tap a chosen one again to take it off.", "已經帶滿，再點一次選好的那一種就能拿下。")}</p>` : ""}</div></section>`;
  }

  // ───── 推薦路線與搭配 ─────
  function gear(job, r, hero) {
    const b = bondOf(job, r.key);
    if (!b) return "";
    const relic = ui.relic(hero, b.item), own = relic.worn ? ["on", text("Worn", "穿著")] : relic.owned ? ["have", text("In your bag", "背包裡有")] : ["", text(`Drops from: ${relic.from.join(", ")}`, `去打：${relic.from.join("、")}`)];
    return `<div class="tm-gear ${own[0]}"><img src="${relic.icon}" alt=""><span><b>${escape(relic.name)}</b><em>${escape(own[1])}</em><p>${b.rules.map(rule => escape(describeRule(rule, text, skillName))).join("")}</p><small>${text(`Bonuses and cards: ${b.want[1]}`, `詞條和卡片找：${b.want[0]}`)}</small></span></div>`;
  }
  function routes(whole, hero) {
    const { line, graph, wheel } = whole;
    return `<div class="tm-routes">${graph.data.routes.map(r => { const tags = routeTags(line.id, r.key); return `<article class="${r.key === wheel.path ? "on" : ""}"><b>${escape(name(r))}<em>${escape(text(r.use[1], r.use[0]))}</em></b>${line.tier === 3 ? `<p>${escape(text(r.play[1], r.play[0]))}</p>` : ""}
      <div class="tm-kit">${defaultKit(line, r.key).map(([id]) => `<img src="${icon(id)}" alt="${escape(skillName(id))}" title="${escape(skillName(id))}">`).join("")}</div>${line.tier === 3 ? gear(line.id, r, hero) : ""}
      <div class="tm-tags"><span>${text("Card sets", "套卡找")}</span>${tags.map(tag => `<i style="--tag:${STYLES[tag].color}">${name(STYLES[tag])}</i>`).join("")}<button class="ro-btn small" data-cards="${tags.join(" ")}">${text("Socket what I have", "手上有的裝上")}</button></div>
      <button class="ro-btn small primary" data-route="${r.key}">${text("Fill it for me", "一鍵點好")}</button></article>`; }).join("")}<button class="ro-btn small tm-builds" data-do="builds">${text("Save or switch whole builds (stars, gear, stats)", "存下或切換整套流派（星盤、裝備、素質）")}</button></div>`;
  }
  /** 依帶的招建議該配的卡片、聖物與詞條：平常一行，打開看缺什麼、去哪打。 */
  function adviceRow(whole, hero) {
    if (!whole.kit.length) return "";
    const own = ui.gear(hero), { sets, relics, affixes } = adviseKit({ job: whole.graph.id, kit: whole.kit, path: whole.wheel.path }, own), go = stage => ui.canGo() && stage ? `<button class="ro-btn small" data-go-stage="${stage}">${text("Go there", "去這關")}</button>` : "";
    const chip = s => `<i style="--tag:${STYLES[s.tag].color}">${escape(name(STYLES[s.tag]))} ${s.have}/${s.goal}</i>`;
    const head = `<div class="tm-lit tm-advice-row"><small>${text("Fits these skills", "這組技能該配")}</small><span>${sets.map(chip).join("")}${relics.slice(0, 1).map(r => `<i class="${r.worn ? "on" : ""}" style="--tag:#45d3cf">${escape(r.name)}${r.worn ? " ✓" : ""}</i>`).join("")}</span><button class="ro-btn small${view.advice ? " active" : ""}" data-do="advice" aria-expanded="${view.advice}">${view.advice ? text("Close", "收起") : text("Cards & gear", "看怎麼配")}</button></div>`;
    if (!view.advice) return head;
    const set = (s, i) => `<article><header><b style="color:${STYLES[s.tag].color}">${text(i ? "Second set" : "Main set", i ? "副套卡" : "主套卡")}・${escape(name(STYLES[s.tag]))}</b><small>${text(`${s.have} of ${s.goal} worn`, `裝了 ${s.have}／${s.goal} 張`)}${s.can > s.have ? text(`, ${s.can} possible with what you own`, `，手上的卡湊得到 ${s.can} 張`) : ""}</small></header>
      ${!s.need ? `<p>${s.have >= s.goal ? text("Complete.", "湊滿了。") : text("You own enough cards. Socket them below.", "卡片夠了，按下面的按鈕裝上。")}</p>` : `${s.full ? `<p>${text("Your gear has no free slot for these cards. Wear gear with more slots.", "身上沒有空孔能放這種卡，要換孔數多一點的裝備。")}</p>` : ""}${s.where.length ? `<ul>${s.where.map(at => `<li><span><b>${escape(at.name)}</b>${at.cards.slice(0, 3).map(c => escape(ui.cardName(c.id))).join("、")}${at.cards.length > 3 ? text(` and ${at.cards.length - 3} more`, ` 等 ${at.cards.length} 種`) : ""}</span>${go(at.stage)}</li>`).join("")}</ul>` : `<p>${text("No stage you have opened drops these yet. Keep clearing stages.", "目前打得到的關卡還沒有這種卡，先往後推關卡。")}</p>`}`}</article>`;
    const relic = r => `<article><header><img src="${r.icon}" alt=""><b style="color:#45d3cf">${text("Relic", "聖物")}・${escape(r.name)}</b><small>${r.worn ? text("Worn", "穿著") : r.owned ? text("In your bag, wear it", "背包裡有，記得穿上") : r.spots.length ? "" : text(`Drops later: ${r.from.join(", ")}`, `之後會掉：${r.from.join("、")}`)}</small></header>
      <p>${r.bond.rules.map(rule => escape(describeRule(rule, text, skillName))).join("")}</p>${r.owned || r.worn ? "" : `<ul>${r.spots.map(at => `<li><span><b>${escape(at.name)}</b>${text("stage boss", "關卡頭目")}</span>${go(at.stage)}</li>`).join("")}</ul>`}</article>`;
    return `${head}<div class="tm-sheet tm-advice">${sets.map(set).join("")}<button class="ro-btn small primary" data-cards="${sets.map(s => s.tag).join(" ")}">${text("Socket what I have", "手上的卡一鍵裝上")}</button>
      ${relics.map(relic).join("") || `<p class="tm-tip">${text("No relic is tied to these skills. Any relic works.", "這組技能沒有專屬聖物，挑喜歡的就好。")}</p>`}
      <article><header><b>${text("Gear bonuses to look for", "裝備詞條找")}</b><small>${affixes.map(a => `${text(AFFIX_NAMES[a.stat][1], AFFIX_NAMES[a.stat][0])}${a.count ? text(` (${a.count} worn)`, `（身上 ${a.count} 條）`) : ""}`).join(text(", ", "、"))}</small></header></article></div>`;
  }
  function jewelRow(state, worn) {
    const gems = openGems(state), own = ownedJewels().some(row => row.count);
    return `<div class="tm-lit tm-jewel-row"><small>${text("Jewels", "珠寶")} ${worn.length}/${GEM_LIMIT}</small>${worn.map(row => `<button data-go="${row.gem}" class="full" aria-label="${escape(name(jewelOf(row.id)))}"><img src="${jewelIcon(jewelOf(row.id))}" alt=""></button>`).join("")}<span>${!gems.length ? text("Light a socket on the chart first.", "先在星盤點到珠寶插槽。") : own ? "" : text("Stage bosses drop jewels.", "打贏關卡頭目會掉珠寶。")}</span><button class="ro-btn small" data-do="fit"${gems.length && own ? "" : " disabled"}>${text("Best fit", "自動嵌好")}</button></div>`;
  }

  function render(options) {
    const { board, hero: read, reset, specReset, onChange, onJob, locked, advance } = options, hero = read(), whole = treeState(hero), state = whole.wheel, { line } = whole, third = thirdState(hero), worn = wornJewels(hero), { graph } = state;
    ensureStyle();
    if (view.hero !== hero.id) Object.assign(view, FRESH, { hero: hero.id, routes: !state.spent });
    if (view.node && !graph.nodes.has(view.node)) view.node = null;
    const need = third && third.level < LEVEL_CAP ? ui.expNeeded(third.level + 30) : 0, title = third ? name(jobTitle(third.def, hero.look?.gender)) : ui.jobName(hero), now = whole.graph.data.routes.find(r => r.key === state.path), next = nextStar(hero), themes = boardThemes(state).slice(0, 4), keys = [...state.owned].filter(id => graph.nodes.get(id).type === "key").length, news = hero.board?.news;
    const change = !third && !locked && thirdOptions(hero).length ? ui.third.html(hero) : "";
    board.innerHTML = `<div class="tm bd">
      ${advance ? `<div class="btn-row job-advance"><button class="ro-btn primary" data-do="advance"${advance.ready ? "" : " disabled"}>${escape(advance.label)}</button>${advance.note ? `<span class="muted">${escape(advance.note)}</span>` : ""}</div>` : ""}
      ${change ? `<details class="bd-third"${/third-change" data-third="\d+">/.test(change) ? " open" : ""}><summary>${text("Third job", "三轉轉職")}</summary>${change}</details>` : ""}
      ${news ? `<section class="tm-offer bd-news"><b>${text("One star chart for every job", "星盤換新了：從一轉到三轉同一張")}</b><p>${text(`Talents and the old star charts are now one big chart. Your old points were returned and put into the closest suggested build${now ? `, ${name(now)}` : ""}. Levels, gear, cards and jewels are unchanged, and the old points stay saved.`, `天賦和舊星盤合成一張大星盤。舊點數已全部退回，並照最像的推薦路線${now ? `「${name(now)}」` : ""}點好。等級、裝備、卡片、珠寶都沒變，舊的配點也留著備份。`)}</p><button class="ro-btn primary" data-do="seen">${text("Got it", "知道了")}</button></section>` : ""}
      <div class="tm-head"><b>${escape(title)} Lv ${line.level}</b>${third ? `<span class="third-exp"><i style="width:${need ? Math.min(100, third.exp / need * 100) : 100}%"></i></span>` : ""}${now ? `<em>${escape(name(now))}</em>` : ""}</div>
      ${view.kit ? kitList(whole, hero) : ""}
      <div class="tm-bar sk-bar"><h3 class="sk-h"><u>2</u>${text("Boost: star chart", "加強：星盤")}</h3><strong>${text("Star points left", "剩餘星盤點數")} <b class="${state.left ? "has" : ""}">${state.left}</b>/${state.points}${next ? `<small class="tm-next">${text(`+1 in ${next} level${next > 1 ? "s" : ""}`, `再升 ${next} 級 +1`)}</small>` : ""}</strong>
        <button class="ro-btn small${view.routes ? " active" : ""}" data-do="routes">${text("Suggested builds", "推薦路線")}</button><button class="ro-btn small${autoOn(hero, "stars") ? " active" : ""}" data-do="auto">${autoLabel(hero, "stars")}</button><button class="ro-btn small" data-do="undo"${view.undo ? "" : " disabled"}>${text("Undo", "復原")}</button><button class="ro-btn small" data-do="reset"${state.spent ? "" : " disabled"}>${text("Reset star chart", "重置星盤")}</button></div>
      ${view.routes ? routes(whole, hero) : ""}
      <div class="tm-lit bd-sum">${themes.map(([id, n]) => `<i style="--tag:${themeOf(id).color}">${escape(name(themeOf(id)))} ${n}</i>`).join("")}<span>${text(`Keystones ${keys}/${KEY_LIMIT[line.tier]}`, `基石 ${keys}/${KEY_LIMIT[line.tier]}`)}</span><input type="search" class="bd-find" value="${escape(view.find)}" placeholder="${text("Find a star", "找星星，例：暴擊")}" aria-label="${text("Find a star", "找星星")}"><small class="bd-hits" aria-live="polite"></small></div>
      <div class="sk-split"><div class="tm-frame"><div class="tm-map wheel">${map(state, worn)}</div><div class="tm-zoom"><button data-zoom="1.35" aria-label="${text("Zoom in", "放大")}">＋</button><button data-zoom=".74" aria-label="${text("Zoom out", "縮小")}">－</button><button data-zoom="0">${text("All", "全圖")}</button><button data-zoom="home">${text("Mine", "我的")}</button></div></div>
      ${sheet(state, worn)}</div>
      ${line.tier < 3 ? `<p class="tm-how">${text(`The inner ring is for the first job (${CAPS[1]} points), the middle for the second (${CAPS[2]}), the outer for the third (${CAPS[3]}). Points carry over when you change jobs.`, `內圈是一轉（共 ${CAPS[1]} 點）、中圈是二轉（共 ${CAPS[2]} 點）、外圈是三轉（共 ${CAPS[3]} 點），轉職後點過的都留著。`)}</p>` : ""}
      <details class="sk-more"${view.more ? " open" : ""}><summary><u>3</u><b>${text("Jewels, cards and gear", "珠寶與裝備搭配")}</b><small>${text("jewels", "珠寶")} ${worn.length}/${GEM_LIMIT}</small></summary>${jewelRow(state, worn)}${adviceRow(whole, hero)}</details></div>`;
    reset.closest(".cp-reset-row").classList.add("hidden");
    specReset.classList.add("hidden");

    const box = board.querySelector(".tm-map"), svg = box.firstElementChild, all = selector => board.querySelectorAll(selector);
    const fit = () => Math.min(box.clientWidth / graph.width, box.clientHeight / graph.height) || .5, small = () => innerWidth < 700;
    const center = ([x, y]) => { box.scrollLeft = x * view.zoom - box.clientWidth / 2; box.scrollTop = y * view.zoom - box.clientHeight / 2; view.at = [x, y]; };
    const zoom = value => { const { at } = view; view.zoom = Math.max(fit(), Math.min(MAX, value)); svg.setAttribute("width", graph.width * view.zoom); svg.setAttribute("height", graph.height * view.zoom); svg.classList.toggle("far", view.zoom < .7); center(at); };
    const keep = () => { if (view.zoom) view.at = [(box.scrollLeft + box.clientWidth / 2) / view.zoom, (box.scrollTop + box.clientHeight / 2) / view.zoom]; };
    /** 自己點過的那一塊的中心。 */
    const home = () => { const mine = [...state.owned].map(id => graph.nodes.get(id)), at = graph.nodes.get(state.start), mid = k => mine.reduce((n, p) => n + p[k], 0) / mine.length; return [(at.x + mid("x")) / 2, (at.y + mid("y")) / 2]; };
    const first = !view.zoom;
    view.at ??= small() ? home() : [RADIUS, RADIUS];
    zoom(view.zoom || (small() ? PHONE : 0));
    // 樣式晚一步載入或畫面轉向時，框的大小會變，要重新對準剛才看的位置。
    let wide = box.clientWidth, high = box.clientHeight, full = !small() && (first || view.zoom <= fit() + .01);
    new ResizeObserver(() => { if (box.clientWidth === wide && box.clientHeight === high) return; wide = box.clientWidth; high = box.clientHeight; zoom(full ? 0 : view.zoom); }).observe(box);
    box.onscroll = keep;
    const again = () => { keep(); render(options); };
    const save = run => { if (locked) return; const before = { nodes: boardList(state), path: state.path, board: hero.board }; keep(); if (run() === false) return; view.undo = before; ui.chime(); onChange(); };
    // 點附近也算：找離手指最近的那顆星。
    svg.onclick = event => {
      const rect = svg.getBoundingClientRect(), scale = rect.width / graph.width, x = (event.clientX - rect.left) / scale, y = (event.clientY - rect.top) / scale;
      const [near, gap] = [...graph.nodes.values()].map(n => [n, Math.max(0, Math.hypot(n.x - x, n.y - y) - SIZE[n.type])]).sort((a, b) => a[1] - b[1])[0];
      if (gap * scale > 26) return;
      view.node = near.id; again();
    };
    for (const b of all("[data-on]")) b.onclick = () => save(() => { const done = takeStar(read(), b.dataset.on); if (done) fitJewels(read()); return done; });
    for (const b of all("[data-off]")) b.onclick = () => save(() => dropStar(read(), b.dataset.off));
    for (const b of all("[data-start]")) b.onclick = () => save(() => { followRoute(read()); view.at = null; return setStart(read(), b.dataset.start); });
    for (const b of all("[data-go]")) b.onclick = () => { const n = graph.nodes.get(b.dataset.go); view.node = n.id; view.at = [n.x, n.y]; view.zoom = Math.max(view.zoom, PHONE); render(options); board.querySelector(".tm-frame").scrollIntoView({ block: "nearest" }); };
    const changeKit = kit => { if (locked) return; keep(); if (setKit(read(), kit)) { ui.chime(); onChange(); } };
    for (const b of all("[data-kit]")) b.onclick = () => { const [id, end] = b.dataset.kit.split("."), old = whole.kit.find(row => row[0] === id); changeKit(!old ? [...whole.kit, [id, end]] : old[1] === end ? whole.kit.filter(row => row !== old) : whole.kit.map(row => row === old ? [id, end] : row)); };
    const changeJewels = run => { if (locked) return; keep(); if (run(read())) { ui.chime(); onChange(); } };
    for (const b of all("[data-jewel]")) b.onclick = () => changeJewels(hero => setGem(hero, view.node, worn.some(row => row.gem === view.node && row.id === b.dataset.jewel) ? null : b.dataset.jewel));
    for (const b of all("[data-route]")) b.onclick = () => save(() => { followRoute(read()); Object.assign(view, { routes: false, node: null, at: null, zoom: 0 }); const done = setPath(read(), b.dataset.route); fitJewels(read(), true); return done; });
    for (const b of all("[data-cards]")) b.onclick = () => { if (!locked) ui.socketCards(read(), b.dataset.cards.split(" "), onChange); };
    for (const b of all("[data-go-stage]")) b.onclick = () => ui.goStage(read(), b.dataset.goStage);
    for (const b of all("[data-zoom]")) b.onclick = () => { if (b.dataset.zoom === "home") { view.at = home(); zoom(Math.max(PHONE, view.zoom)); } else zoom(Number(b.dataset.zoom) * view.zoom); };
    const act = { advance: () => advance.go(), seen: () => { if (boardSeen(read())) onChange(); }, routes: () => { view.routes = !view.routes; again(); }, kit: () => { keep(); view.kit = !view.kit; onJob(); }, advice: () => { view.advice = !view.advice; again(); }, fit: () => changeJewels(hero => fitJewels(hero, true)),
      auto: () => { if (locked) return; keep(); toggleAuto(read(), "stars"); ui.chime(); onChange(); }, kitback: () => { if (!locked) { delete read().runOrder; changeKit(defaultKit(line, state.path)); } },
      reset: () => save(() => setStars(read(), [])), undo: () => { const back = view.undo; save(() => { if (!back.board) return setStars(read(), back.nodes); read().board = back.board; }); }, builds: () => !locked && ui.openBuilds(read(), () => { view.hero = null; onChange(); }) };
    for (const b of all("[data-do]")) b.onclick = act[b.dataset.do];
    if (change) ui.third.wire(board, options);
    const more = board.querySelector(".sk-more"); more.ontoggle = event => { if (event.target === more) view.more = more.open; };
    // 搜尋時只換標記，不重畫，輸入框才不會失去焦點。
    const find = board.querySelector(".bd-find"), count = board.querySelector(".bd-hits"), mark = () => { const hits = found(view.find); svg.classList.toggle("finding", !!view.find); for (const g of svg.querySelectorAll("[data-star]")) g.classList.toggle("hit", hits.has(g.dataset.star)); count.textContent = view.find ? text(`${hits.size} found`, `找到 ${hits.size} 顆`) : ""; return hits; };
    find.oninput = () => { view.find = find.value.trim().toLowerCase(); mark(); };
    find.onkeydown = event => { event.stopPropagation(); if (event.key !== "Enter") return; const hits = [...mark()].map(id => graph.nodes.get(id)), n = hits.sort((a, b) => Math.hypot(a.x - view.at[0], a.y - view.at[1]) - Math.hypot(b.x - view.at[0], b.y - view.at[1]))[0]; if (n) { view.at = [n.x, n.y]; zoom(Math.max(PHONE, view.zoom)); } };
    mark();
    // 兩指縮放；單指拖曳交給瀏覽器捲動。
    let pinch = null;
    const gap = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    box.addEventListener("touchstart", e => { pinch = e.touches.length === 2 ? { gap: gap(e.touches), zoom: view.zoom } : null; }, { passive: true });
    box.addEventListener("touchmove", e => { if (pinch && e.touches.length === 2) { e.preventDefault(); zoom(pinch.zoom * gap(e.touches) / pinch.gap); } }, { passive: false });
    box.addEventListener("wheel", e => { if (e.ctrlKey) { e.preventDefault(); zoom(view.zoom * (e.deltaY < 0 ? 1.12 : .9)); } }, { passive: false });
    if (!ui.touch) mouseDrag(box);
    return true;
  }
  return { render };
}

/** 電腦版用滑鼠拖著看；拖動之後那一下不算點擊。 */
function mouseDrag(box) {
  let from = null, moved = false;
  box.onpointerdown = e => { if (e.pointerType === "mouse" && e.button === 0) { from = [e.clientX + box.scrollLeft, e.clientY + box.scrollTop]; moved = false; } };
  box.onpointermove = e => { if (!from || !e.buttons) { from = null; return; } const x = from[0] - e.clientX, y = from[1] - e.clientY; if (moved || Math.abs(x - box.scrollLeft) + Math.abs(y - box.scrollTop) > 5) { moved = true; box.scrollLeft = x; box.scrollTop = y; } };
  box.addEventListener("click", e => { if (moved) { e.stopPropagation(); moved = false; } from = null; }, true);
}

let styled = false;
function ensureStyle() {
  if (styled) return;
  styled = true;
  for (const file of ["../tree/panel.css", "../jobs/panel.css", "./panel.css"]) { const link = document.createElement("link"); link.rel = "stylesheet"; link.href = new URL(file, import.meta.url).href; document.head.append(link); }
}
