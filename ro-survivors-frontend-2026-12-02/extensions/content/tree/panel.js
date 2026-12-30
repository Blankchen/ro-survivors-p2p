// 三轉星盤的畫面：整條職業路線一張圖，手指拖著看，點星星先看說明與要花幾點，再按按鈕確定。
import { TREES, SKILL_LIMIT, battleSkills, hasTree, blocked, cost, dropped, endOf, litSkills, route, routeNodes, routeOf, twin } from "./chart.js";
import { describeNode, SMALL } from "./effects.js";
import { savedOrder } from "../run-opening.js";
import { chartState, dropStar, jobTitle, nextStar, setClassic, setKit, setStars, switchTree, takeStar, thirdState, treeState, LEVEL_CAP } from "../jobs/state.js";
import { arrowKit, clashWith, CORES, CORE_LIMIT, coreKey, coresFor, coresIn, isArrowCore, TRAITS } from "./cores.js";
import { bondOf } from "./bonds.js";
import { routeTags } from "./card-panel.js";
import { STYLES } from "./styles.js";
import { adviseKit, AFFIX_NAMES } from "./advice.js";
import { hasWheel, KIT_SIZE, pathKit, wheelArms, wheelNodes } from "./wheel.js";
import { fitJewels, JEWEL_SLOTS, jewelLine, openArms, setWheelJewel, wornJewels } from "./wheel-jewels.js";
import { ownedJewels } from "../star/chart.js";
import { jewelIcon, jewelOf, jewelRank, nextRank } from "../star/jewels.js";
import { autoLabel, autoOn, followRoute, toggleAuto } from "../auto-build.js";
import { describeRule } from "../jobs/rules.js";

const escape = value => String(value).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const plain = html => String(html ?? "").replace(/<[^>]+>/g, "");
const RADIUS = { start: 30, path: 13, skill: 28, small: 11, end: 20, core: 24, mote: 13, big: 24, key: 31 };
const ZOOM = .82, MAX = 1.5;

export function createTreePanel(ui) {
  const { text } = ui, name = row => text(row.en, row.zh), skillName = id => ui.skills[id]?.name ?? id;
  const view = { hero: null, node: null, zoom: ZOOM, at: null, routes: false, kit: false, jewels: false, advice: false, more: false, undo: null };

  /** 嵌著的珠寶與更換的按鈕。 */
  function jewelRow(worn) {
    return `<div class="tm-lit tm-jewel-row"><small>${text("Jewels", "珠寶")} ${worn.length}/${JEWEL_SLOTS}</small>${worn.map(row => `<button data-do="jewels" class="full" style="border-color:${STYLES[row.tag].color}" aria-label="${escape(name(jewelOf(row.id)))}"><img src="${jewelIcon(jewelOf(row.id))}" alt=""></button>`).join("")}<button class="ro-btn small${view.jewels ? " active" : ""}" data-do="jewels">${view.jewels ? text("Done", "嵌好了") : text("Set jewels", "嵌珠寶")}</button></div>`;
  }
  function jewelList(state, worn) {
    const arms = openArms(state), rows = ownedJewels().sort((a, b) => !!b.count - !!a.count), own = rows.filter(row => row.count);
    return `<div class="tm-sheet tm-jewels"><header><span><b>${text("Jewels", "珠寶")}</b><small>${text(`One per branch, ${JEWEL_SLOTS} at most. A branch opens at its first major star.`, `一條分支嵌一顆，最多 ${JEWEL_SLOTS} 顆。分支點到第一顆大星就能嵌。`)}</small></span><div class="tm-act"><button class="ro-btn small primary" data-do="fit"${own.length && arms.length ? "" : " disabled"}>${text("Best fit", "自動嵌好")}</button></div></header>
      ${own.length ? "" : `<p class="tm-tip">${text("Beat stage bosses to find jewels. Your first win always drops one.", "打贏關卡頭目會掉珠寶，第一次打贏一定掉一顆。")}</p>`}
      ${rows.map(({ jewel, count }) => { const rank = jewelRank(count), next = nextRank(count), at = worn.find(row => row.id === jewel.id)?.tag;
        return `<article class="${at ? "on" : ""}${count ? "" : " none"}"><img src="${jewelIcon(jewel)}" alt=""><div><b>${escape(name(jewel))} <small>${count ? text(`rank ${rank}`, `${rank} 階`) + (next ? text(` · ${count}/${next} to the next`, `・${count}/${next} 顆升階`) : "") : text("not found yet", "還沒拿到")}</small></b><p>${escape(jewelLine(jewel.id, rank, text))}</p>${count ? `<span>${arms.map(tag => `<button data-jewel="${jewel.id}" data-arm="${tag}" class="${at === tag ? "on" : ""}" aria-pressed="${at === tag}" style="--tag:${STYLES[tag].color}"${at !== tag && !at && worn.length >= JEWEL_SLOTS && !worn.some(row => row.tag === tag) ? " disabled" : ""}>${escape(name(STYLES[tag]))}</button>`).join("")}</span>` : ""}</div></article>`; }).join("")}</div>`;
  }

  function map(state, worn = []) {
    const { graph, owned } = state, plan = view.node && !owned.has(view.node) ? new Set(route(state, view.node)) : new Set(), gone = twin(graph.nodes.get(view.node) ?? {});
    const seen = (a, b) => owned.has(a) && owned.has(b) ? "on" : (plan.has(a) || owned.has(a)) && (plan.has(b) || owned.has(b)) && (plan.has(a) || plan.has(b)) ? "plan" : "";
    const dust = Array.from({ length: 150 }, (_, i) => `<circle cx="${(i * 397.3) % graph.width | 0}" cy="${(i * 611.7) % graph.height | 0}" r="${i % 9 ? .9 : 1.8}"/>`).join("");
    const bands = graph.bands.map(b => `<g class="tm-band t${b.tier}"><rect x="8" y="${b.y}" width="${graph.width - 16}" height="${b.height - 12}" rx="26"/>${[.17, .5, .83].map(x => `<text x="${graph.width * x}" y="${b.y + 26}">${escape(text(b.name[1], b.name[0]))}</text>`).join("")}</g>`).join("");
    const lines = graph.edges.map(([a, b]) => { const p = graph.nodes.get(a), q = graph.nodes.get(b), side = p.type === "path" && q.type === "path" && p.lane !== q.lane; return `<line class="${seen(a, b)}${side ? " side" : ""}" x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}"/>`; }).join("");
    const stars = [...graph.nodes.values()].map(n => {
      const on = owned.has(n.id), r = RADIUS[n.type], closed = n.type === "end" && owned.has(twin(n)), icon = n.skill || n.core || n.type === "big" || n.type === "key" ? ui.icon(ui.skills[n.skill ?? (n.core ? CORES[n.core] : STYLES[n.tag]).icon].icon) : null;
      const cls = `tm-star ${n.type}${on ? " on" : plan.has(n.id) ? " plan" : ""}${closed || n.id === gone && plan.size ? " closed" : ""}${view.node === n.id ? " picked" : ""}`;
      const label = n.type === "skill" ? skillName(n.skill) : ["end", "core", "big", "key"].includes(n.type) ? name(n) : "";
      const inside = ["skill", "core", "big", "key"].includes(n.type) ? `<image href="${icon}" x="${-r + 5}" y="${-r + 5}" width="${r * 2 - 10}" height="${r * 2 - 10}"/>`
        : n.type === "end" ? `<text class="tm-mark" y="6">${n.end === "a" ? "甲" : "乙"}</text>`.replace("甲", text("A", "甲")).replace("乙", text("B", "乙"))
        : n.type === "small" ? `<text class="tm-mark s" y="4">${text(SMALL[n.kind][3][0].toUpperCase(), { d: "傷", c: "速", a: "廣", n: "次", t: "久" }[n.kind])}</text>`
        : n.type === "start" ? `<text class="tm-mark" y="6">★</text>` : `<circle class="tm-dot" r="4"/>`;
      const tall = label && n.type === "end" ? r + 16 : r + 17;
      return `<g class="${cls}" data-star="${n.id}" style="--lane:${n.color ?? "#ffd76a"}" transform="translate(${n.x} ${n.y})"><circle class="tm-hit" r="${Math.max(r + 4, 21)}"/><circle class="tm-ring" r="${r}"/>${inside}${label ? `<text class="tm-name" y="${tall}">${escape(label)}</text>` : ""}</g>`;
    }).join("");
    return `<svg class="tm-svg" viewBox="0 0 ${graph.width} ${graph.height}" width="${graph.width * view.zoom}" height="${graph.height * view.zoom}"><g class="tm-dust">${dust}</g>${bands}${graph.wheel ? arms(graph, worn) : ""}<g class="tm-lines">${lines}</g>${stars}</svg>`;
  }

  /** 天賦星盤每條分支外圍的名稱。 */
  const arms = (graph, worn) => graph.arms.map(tag => { const n = graph.nodes.get(`${tag}.k`), gem = worn.find(row => row.tag === tag); return `${gem ? `<image class="tm-gem" href="${jewelIcon(jewelOf(gem.id))}" x="${n.x + 22}" y="${n.y - 46}" width="34" height="34"/>` : ""}<text class="tm-arm" style="--lane:${STYLES[tag].color}" x="${Math.max(60, Math.min(graph.width - 60, n.x))}" y="${n.y > graph.height / 2 ? n.y + 82 : n.y - 44}">${escape(name(STYLES[tag]))}</text>`; }).join("");

  const leaning = state => { const on = wheelArms(state); return on.length ? `<span>${on.map(([tag, n]) => `<i style="--tag:${STYLES[tag].color}">${name(STYLES[tag])} ${n}</i>`).join("")}</span>` : ""; };
  const why = (reason, need, left) => ({ points: text(`Needs ${need} points; ${left} left.`, `要 ${need} 點，還剩 ${left} 點。`), skills: text(`At most ${SKILL_LIMIT} skills. Turn one off first.`, `最多點亮 ${SKILL_LIMIT} 招，先退掉一招。`),
    cores: text(`At most ${CORE_LIMIT} core stars.`, `最多 ${CORE_LIMIT} 顆，先退掉一顆。`), })[reason] ?? "";
  const clash = (state, key) => { const other = clashWith(state.owned, key); return other ? text(`${CORES[key].en} and ${CORES[other].en} do not mix.`, `${CORES[key].zh}和${CORES[other].zh}不能一起點。`) : ""; };
  function action(state, id, primary = true) {
    const node = state.graph.nodes.get(id);
    if (coreKey(id)) { const on = state.owned.has(id), reason = on ? null : blocked(state, id); return `<button class="ro-btn small${on ? "" : " primary"}" data-${on ? "off" : "on"}="${id}"${reason ? " disabled" : ""}>${on ? text("Refund", "退掉") : text("Light up · free", "點亮・免費")}</button>${reason ? `<em>${reason === "clash" ? clash(state, coreKey(id)) : why(reason)}</em>` : ""}`; }
    if (state.owned.has(id)) return id === "start" ? "" : `<button class="ro-btn small" data-off="${id}">${text(`Turn off (+${dropped(state, id).length})`, `退掉・還 ${dropped(state, id).length} 點`)}</button>`;
    const need = cost(state, id), reason = blocked(state, id), swap = state.owned.has(twin(node));
    return `<button class="ro-btn small${primary ? " primary" : ""}" data-on="${id}"${reason ? " disabled" : ""}>${swap ? text("Swap to this (free)", "換成這個・免費") : text(`Light up · ${need}`, `點亮・${need} 點`)}</button>${reason ? `<em>${why(reason, need, state.left)}</em>` : ""}`;
  }
  /** 核心星一覽：點起點看全部，點某一顆就把它排到最前面。 */
  function cores(state, first) {
    const trait = TRAITS[state.graph.id], keys = coresFor(state.graph.id, !state.graph.wheel).sort((a, b) => (b === first) - (a === first)), on = coresIn(state.owned);
    return `<div class="tm-sheet tm-cores"><header><span><b>${text("Core stars", "核心星")} ${on.length}/${CORE_LIMIT}</b><small>${text("Free. Each one changes how the whole character plays.", "不花點數，每一顆都會改變整個角色的打法。")}</small></span></header>
      ${trait ? `<p class="tm-trait"><b>${text("Job trait", "職業專屬")}・${escape(name(trait))}</b>${escape(text(trait.line[1], trait.line[0]))}</p>` : ""}
      <div class="tm-ends">${keys.map(key => { const c = CORES[key], id = `core.${key}`; return `<article class="${state.owned.has(id) ? "on" : ""}${key === first ? " first" : ""}" data-core="${key}"><b><img src="${ui.icon(ui.skills[c.icon].icon)}" alt="">${escape(name(c))}${state.owned.has(id) ? " ✓" : ""}</b><p>${escape(text(c.gain[1], c.gain[0]))}</p><p class="tm-loss">${escape(text(c.loss[1], c.loss[0]))}</p><div class="tm-act">${action(state, id)}</div></article>`; }).join("")}</div></div>`;
  }
  function sheet(state) {
    const node = state.graph.nodes.get(view.node);
    if (!node) return `<div class="tm-sheet"><p class="tm-tip">${text("Tap a big star to see what it does.", "點大顆的星星看效果。")}</p></div>`;
    const lines = id => describeNode(state, state.graph.nodes.get(id), text, skillName).map(line => `<p>${escape(line)}</p>`).join("");
    if (node.type === "start" || node.core) return cores(state, node.core);
    if (node.gain) return `<div class="tm-sheet"><header><img src="${ui.icon(ui.skills[STYLES[node.tag].icon].icon)}" alt=""><span><b>${escape(name(node))}</b><small>${escape(name(STYLES[node.tag]))}${node.type === "key" ? text(" · end of the branch", "・分支頂點") : ""}</small></span><div class="tm-act">${action(state, node.id)}</div></header>${lines(node.id)}</div>`;
    if (!node.skill) return `<div class="tm-sheet"><header><span><b>${node.type === "start" ? text("Start", "起點") : text("Path", "路徑星")}</b></span><div class="tm-act">${action(state, node.id)}</div></header>${lines(node.id)}</div>`;
    const skill = ui.skills[node.skill], big = node.type !== "small", head = node.type === "small" ? node.id : node.skill;
    return `<div class="tm-sheet"><header><img src="${ui.icon(skill.icon)}" alt=""><span><b>${escape(skill.name)}</b><small>${node.type === "small" ? text("Small star: only affects this skill", "小星：只強化這一招") : text("Lit skills come with you into battle", "點亮就會帶進場")}</small></span><div class="tm-act">${action(state, head, !big || !state.owned.has(head))}</div></header>
      ${big ? `<p class="tm-desc">${escape(plain(skill.desc?.(1)))}</p><div class="tm-ends"><i>${text("Two endings, pick one", "兩個終點，只能選一個")}</i>${["a", "b"].map(end => {
        const id = `${node.skill}.${end}`, on = state.owned.has(id), row = state.graph.nodes.get(id);
        return `<article class="${on ? "on" : ""}"><b><u>${end === "a" ? text("A", "甲") : text("B", "乙")}</u>${escape(name(row))}${on ? " ✓" : ""}</b>${lines(id)}<div class="tm-act">${action(state, id, !on)}</div></article>`;
      }).join("")}</div>` : lines(node.id)}</div>`;
  }
  /** 帶進場的技能：全部都能挑，每招選一種打法。目前帶哪幾招顯示在最上面那一列。 */
  const kitOwn = ({ kit, wheel, graph }) => JSON.stringify(kit) !== JSON.stringify(arrowKit(pathKit(graph.id, wheel.path), wheel.owned, KIT_SIZE));
  /** 玩家自己換過的招（和流派推薦的不同），最上面那一列標「你選的」。 */
  function chosen(hero) {
    const whole = treeState(hero);
    if (!whole?.wheel) return [];
    const base = arrowKit(pathKit(whole.graph.id, whole.wheel.path), whole.wheel.owned, KIT_SIZE).map(([id]) => id);
    return whole.kit.map(([id]) => id).filter(id => !base.includes(id));
  }
  const enter = (hero, state) => { if (view.hero !== hero.id) Object.assign(view, { hero: hero.id, node: null, zoom: ZOOM, at: null, undo: null, kit: false, jewels: false, advice: false, more: false, routes: !state.spent }); };
  /** 最上面那一列的「更換技能」；舊版星盤是點亮哪幾招就帶哪幾招，沒有這顆按鈕。 */
  function picker(hero) {
    if (!treeState(hero)?.wheel) return null;
    return { open: view.hero === hero.id && view.kit, toggle() { const open = this.open; enter(hero, chartState(hero)); view.kit = !open; } };
  }
  function kitList(whole, hero) {
    const { kit, graph, owned } = whole, full = kit.length >= KIT_SIZE;
    return `<section class="sk-pick"><div class="star-head"><span>${text("You bring", "帶進場")} <b>${kit.length}</b><small>/${KIT_SIZE}</small></span><button class="ro-btn small" data-do="kitback"${kitOwn(whole) || savedOrder(hero).length ? "" : " disabled"} title="${text("Back to the build's skills and the suggested opening skill", "技能與開場順序都改回流派推薦的")}">${text("Reset skills", "重置帶進場")}</button><button class="ro-btn small primary" data-do="kit">${text("Done", "選好了")}</button></div><div class="tm-sheet tm-pick"><p class="tm-tip">${text(`Pick ${KIT_SIZE} skills and how each one plays. A run starts with one and you learn the rest as you level; set the order with “Change order” above. Third-class skills hit hardest, then second-class, then first-class.`, `挑 ${KIT_SIZE} 招，每招選一種打法。開場先用一招，其他在場內升級時學會，順序按最上面的「調整順序」改。三轉技能底子最強，二轉次之，一轉最低。`)}${isArrowCore(owned) ? text(" Your core star always brings the three bolts.", "核心星會固定帶著三種箭術。") : ""}</p>${graph.data.tiers.map((tier, t) => `<h4>${escape(text(tier[1], tier[0]))}</h4>${graph.data.skills.filter(row => row[1] === t + 1).map(row => {
      const id = row[2], skill = ui.skills[id], on = kit.find(k => k[0] === id);
      return `<article class="${on ? "on" : ""}" data-kit-row="${id}"><header><img src="${ui.icon(skill.icon)}" alt=""><span><b>${escape(skillName(id))}${on ? " ✓" : ""}</b><small>${escape(plain(skill.desc?.(1)))}</small></span></header><div class="tm-ends">${["a", "b"].map(end => { const node = graph.nodes.get(`${id}.${end}`), used = on?.[1] === end;
        return `<button data-kit="${id}.${end}" class="${used ? "on" : ""}" aria-pressed="${used}"${!on && full ? " disabled" : ""}><b>${escape(name(node))}</b><small>${node.rules.map(rule => escape(describeRule(rule, text, skillName))).join(" ")}</small></button>`; }).join("")}</div></article>`; }).join("")}`).join("")}${full ? `<p class="tm-tip">${text("Full: tap a chosen one again to take it off.", "已經帶滿，再點一次選好的那一種就能拿下。")}</p>` : ""}</div></section>`;
  }

  /** 依帶的 6 招建議該配的卡片、聖物與詞條：平常一行，打開看缺什麼、去哪打。 */
  function adviceRow(whole, hero) {
    if (!whole.kit.length) return "";
    const gear = ui.gear(hero), { sets, relics, affixes } = adviseKit({ job: whole.graph.id, kit: whole.kit, path: whole.wheel.path }, gear), go = stage => ui.canGo() && stage ? `<button class="ro-btn small" data-go-stage="${stage}">${text("Go there", "去這關")}</button>` : "";
    const chip = s => `<i style="--tag:${STYLES[s.tag].color}">${escape(name(STYLES[s.tag]))} ${s.have}/${s.goal}</i>`;
    const head = `<div class="tm-lit tm-advice-row"><small>${text("Fits these skills", "這組技能該配")}</small><span>${sets.map(chip).join("")}${relics.slice(0, 1).map(r => `<i class="${r.worn ? "on" : ""}" style="--tag:#45d3cf">${escape(r.name)}${r.worn ? " ✓" : ""}</i>`).join("")}</span><button class="ro-btn small${view.advice ? " active" : ""}" data-do="advice" aria-expanded="${view.advice}">${view.advice ? text("Close", "收起") : text("Cards & gear", "看怎麼配")}</button></div>`;
    if (!view.advice) return head;
    const set = (s, i) => `<article><header><b style="color:${STYLES[s.tag].color}">${text(i ? "Second set" : "Main set", i ? "副套卡" : "主套卡")}・${escape(name(STYLES[s.tag]))}</b><small>${text(`${s.have} of ${s.goal} worn`, `裝了 ${s.have}／${s.goal} 張`)}${s.can > s.have ? text(`, ${s.can} possible with what you own`, `，手上的卡湊得到 ${s.can} 張`) : ""}</small></header>
      ${!s.need ? `<p>${s.have >= s.goal ? text("Complete.", "湊滿了。") : text("You own enough cards. Socket them below.", "卡片夠了，按下面的按鈕裝上。")}</p>` : `${s.full ? `<p>${text("Your gear has no free slot for these cards. Wear gear with more slots.", "身上沒有空孔能放這種卡，要換孔數多一點的裝備。")}</p>` : ""}${s.where.length ? `<ul>${s.where.map(at => `<li><span><b>${escape(at.name)}</b>${at.cards.slice(0, 3).map(c => escape(ui.cardName(c.id))).join("、")}${at.cards.length > 3 ? text(` and ${at.cards.length - 3} more`, ` 等 ${at.cards.length} 種`) : ""}</span>${go(at.stage)}</li>`).join("")}</ul>` : `<p>${text("No stage you have opened drops these yet. Keep clearing stages.", "目前打得到的關卡還沒有這種卡，先往後推關卡。")}</p>`}`}</article>`;
    const relic = r => `<article><header><img src="${r.icon}" alt=""><b style="color:#45d3cf">${text("Relic", "聖物")}・${escape(r.name)}</b><small>${r.worn ? text("Worn", "穿著") : r.owned ? text("In your bag, wear it", "背包裡有，記得穿上") : r.spots.length ? "" : text(`Drops later: ${r.from.join(", ")}`, `之後會掉：${r.from.join("、")}`)}</small></header>
      <p>${r.bond.rules.map(rule => escape(describeRule(rule, text, skillName))).join("")}</p>${r.owned || r.worn ? "" : `<ul>${r.spots.map(at => `<li><span><b>${escape(at.name)}</b>${text("stage boss", "關卡頭目")}</span>${go(at.stage)}</li>`).join("")}</ul>`}</article>`;
    return `${head}<div class="tm-sheet tm-advice">${sets.map(set).join("")}<button class="ro-btn small primary" data-cards="${sets.map(s => s.tag).join(" ")}">${text("Socket what I have", "手上的卡一鍵裝上")}</button>
      ${relics.map(relic).join("") || `<p class="tm-tip">${text("No relic is tied to these skills. Any relic works.", "這組技能沒有專屬聖物，挑喜歡的就好。")}</p>`}
      <article><header><b>${text("Gear bonuses to look for", "裝備詞條找")}</b><small>${affixes.map(a => `${text(AFFIX_NAMES[a.stat][1], AFFIX_NAMES[a.stat][0])}${a.count ? text(` (${a.count} worn)`, `（身上 ${a.count} 條）`) : ""}`).join(text(", ", "、"))}</small></header></article>
      <p class="tm-tip">${text("Suggestions follow the skills you bring. Other mixes work too; test them in free practice.", "建議是照你帶進場的技能算的，不照著配也能玩，想比較就去自由練習試打。")}</p></div>`;
  }

  /** 流派卡的裝備：核心聖物做什麼、手上有沒有、去哪裡打。 */
  function gear(state, r, hero) {
    const b = bondOf(state.graph.id, r.key);
    if (!b) return "";
    const relic = ui.relic(hero, b.item), own = relic.worn ? ["on", text("Worn", "穿著")] : relic.owned ? ["have", text("In your bag", "背包裡有")] : ["", text(`Drops from: ${relic.from.join(", ")}`, `去打：${relic.from.join("、")}`)];
    return `<div class="tm-gear ${own[0]}"><img src="${relic.icon}" alt=""><span><b>${escape(relic.name)}</b><em>${escape(own[1])}</em><p>${b.rules.map(rule => escape(describeRule(rule, text, skillName))).join("")}</p><small>${text(`Bonuses and cards: ${b.want[1]}`, `詞條和卡片找：${b.want[0]}`)}</small></span></div>`;
  }
  /** 流派卡推薦的套卡，手上有的一鍵裝上。 */
  function tags(state, r) {
    const list = routeTags(state.graph.id, r.key);
    return `<div class="tm-tags"><span>${text("Card sets", "套卡找")}</span>${list.map(tag => `<i style="--tag:${STYLES[tag].color}">${name(STYLES[tag])}</i>`).join("")}<button class="ro-btn small" data-cards="${list.join(" ")}">${text("Socket what I have", "手上有的裝上")}</button></div>`;
  }
  function routes(state, hero) {
    return `<div class="tm-routes">${state.graph.data.routes.map(r => `<article><b>${name(r)}<em>${text(r.use[1], r.use[0])}</em></b><p>${text(r.play[1], r.play[0])}</p>
      <div class="tm-kit">${[...new Set(r.targets.map(id => id.replace(/\.\w$/, "")))].map(id => `<img src="${ui.icon(ui.skills[id].icon)}" alt="${escape(skillName(id))}" title="${escape(skillName(id))}">`).join("")}</div>${gear(state, r, hero)}
      ${tags(state, r)}
      <button class="ro-btn small primary" data-route="${r.key}">${text("Use this", "套用")}</button></article>`).join("")}<button class="ro-btn small tm-builds" data-do="builds">${text("Save or switch whole builds (stars, gear, stats)", "存下或切換整套流派（星盤、裝備、素質）")}</button></div>`;
  }

  function render({ board, hero: read, reset, specReset, onChange, onJob, close, locked }) {
    const hero = read(), whole = treeState(hero), state = chartState(hero), { def, level, exp } = thirdState(hero);
    ensureStyle();
    enter(hero, state);
    if (view.node && !state.graph.nodes.has(view.node)) view.node = null;
    const { wheel } = state.graph, lit = battleSkills(whole), picked = coresIn(state.owned), worn = wornJewels(hero), need = level < LEVEL_CAP ? ui.expNeeded(level + 30) : 0, now = wheel ? state.graph.data.routes.find(r => r.key === state.path) : routeOf(state);
    board.innerHTML = `<div class="tm">
      <div class="tm-head"><b>${name(jobTitle(def, hero.look?.gender))} Lv ${level}</b><span class="third-exp"><i style="width:${need ? Math.min(100, exp / need * 100) : 100}%"></i></span>${now ? `<em>${name(now)}</em>` : ""}</div>
      ${wheel && view.kit ? kitList(whole, hero) : ""}
      <div class="tm-bar sk-bar"><h3 class="sk-h"><u>2</u>${text("Boost: star chart", "加強：星盤")}</h3><strong>${text("Star points left", "剩餘星盤點數")} <b class="${state.left ? "has" : ""}">${state.left}</b>/${state.points}${nextStar(hero) ? `<small class="tm-next">${text(`+1 in ${nextStar(hero)} level${nextStar(hero) > 1 ? "s" : ""}`, `再升 ${nextStar(hero)} 級 +1`)}</small>` : ""}</strong>
        <button class="ro-btn small${view.routes ? " active" : ""}" data-do="routes">${text("Suggested builds", "推薦流派")}</button>${wheel ? `<button class="ro-btn small${autoOn(hero, "stars") ? " active" : ""}" data-do="auto">${autoLabel(hero, "stars")}</button>` : ""}<button class="ro-btn small" data-do="undo"${view.undo ? "" : " disabled"}>${text("Undo", "復原")}</button><button class="ro-btn small" data-do="reset"${state.owned.size > 1 ? "" : " disabled"}>${text("Reset star chart", "重置星盤")}</button></div>
      ${wheel && !hero.thirdJob.tree?.style ? `<p class="tm-how tm-new">${text("New chart: pick your skills at the top, and let the chart set your style. It is already filled for your build. Your old chart is kept; bring it back under Advanced settings.", "星盤改版了：最上面挑帶進場的技能，這張圖決定施法風格，都已經照你的流派配好。舊版星盤還留著，到「進階設定」可以切回去。")}</p>` : ""}
      ${view.routes ? routes(state, hero) : ""}
      ${wheel ? `<p class="tm-how sk-tip">${text("This chart decides how you cast your skills. Battle cards that match your main branches rank up twice as fast.", "這張星盤決定施法風格。場內抽到同風格的戰場卡，一次升 2 階。")}${leaning(state)}</p>` : `<div class="tm-lit"><small>${text("Lit skills", "點亮的技能")} ${lit.length}/${SKILL_LIMIT}</small>${lit.map(id => `<button data-go="${id}" class="${endOf(state, id) ? "full" : ""}" aria-label="${escape(skillName(id))}"><img src="${ui.icon(ui.skills[id].icon)}" alt=""></button>`).join("") || `<span>${text("Nothing lit yet", "還沒點亮任何技能")}</span>`}</div>`}
      <div class="sk-split"><div class="tm-frame"><div class="tm-map${wheel ? " wheel" : ""}">${map(state, worn)}</div><div class="tm-zoom"><button data-zoom="1.3" aria-label="${text("Zoom in", "放大")}">＋</button><button data-zoom=".77" aria-label="${text("Zoom out", "縮小")}">－</button><button data-zoom="0">${text("All", "全圖")}</button></div></div>
      ${sheet(state)}</div>
      <details class="sk-more"${view.more ? " open" : ""}><summary><u>3</u><b>${text("Advanced settings", "進階設定")}</b><small>${text("Core stars", "核心星")} ${picked.length ? `${picked.length}/${CORE_LIMIT}` : `<em>0/${CORE_LIMIT}</em>`}${wheel ? `・${text("jewels", "珠寶")} ${worn.length < JEWEL_SLOTS ? `<em>${worn.length}/${JEWEL_SLOTS}</em>` : `${worn.length}/${JEWEL_SLOTS}`}` : ""}</small></summary>
      <div class="tm-lit tm-core-row"><small>${text("Core stars", "核心星")} ${picked.length}/${CORE_LIMIT}</small>${picked.map(key => `<button data-core-go="${key}" class="full" aria-label="${escape(name(CORES[key]))}"><img src="${ui.icon(ui.skills[CORES[key].icon].icon)}" alt=""></button>`).join("")}<button class="ro-btn small${picked.length ? "" : " primary"}" data-core-go="">${picked.length ? text("Change", "更換") : text("Pick a core star", "挑核心星")}</button></div>
      ${wheel ? `${jewelRow(worn)}${view.jewels ? jewelList(state, worn) : ""}${adviceRow(whole, hero)}` : ""}
      <div class="tm-foot"><small>${text("Older versions keep their own points and can be switched any time.", "舊版的配點都各自留著，隨時可以切換。")}</small>${hasWheel(def.id) ? `<button class="ro-btn small" data-do="classic">${wheel ? text("Switch to the old star chart", "切回舊版星盤") : text("Use the new star chart", "改用新版星盤")}</button>` : ""}<button class="ro-btn small" data-do="old">${text("Switch to the old talents", "切回舊版天賦")}</button></div></details></div>`;
    reset.closest(".cp-reset-row").classList.add("hidden");
    specReset.classList.add("hidden");
    const box = board.querySelector(".tm-map"), svg = box.firstElementChild, { graph } = state, all = selector => board.querySelectorAll(selector);
    const keep = () => { view.at = [(box.scrollLeft + box.clientWidth / 2) / view.zoom, (box.scrollTop + box.clientHeight / 2) / view.zoom]; };
    const center = ([x, y]) => { box.scrollLeft = x * view.zoom - box.clientWidth / 2; box.scrollTop = y * view.zoom - box.clientHeight / 2; view.at = [x, y]; };
    const zoom = value => { const at = view.at; view.zoom = Math.max(Math.min(box.clientWidth / graph.width, box.clientHeight / graph.height), Math.min(MAX, value)); svg.setAttribute("width", graph.width * view.zoom); svg.setAttribute("height", graph.height * view.zoom); center(at); };
    const focus = id => { const n = graph.nodes.get(id); view.at = [n.x, n.y + 50]; };
    if (!view.at) { if (wheel) view.at = [graph.width / 2, graph.height / 2]; else focus(lit[0] ?? "start"); }
    center(view.at);
    // 樣式晚一步載入或畫面轉向時，框的大小會變，要重新對準剛才看的位置。
    let wide = box.clientWidth, high = box.clientHeight;
    new ResizeObserver(() => { if (box.clientWidth === wide && box.clientHeight === high) return; wide = box.clientWidth; high = box.clientHeight; center(view.at); }).observe(box);
    box.onscroll = keep;
    // 只換畫面、不動存檔。
    const again = () => { keep(); render({ board, hero: read, reset, specReset, onChange, onJob, close, locked }); };
    const save = run => { if (locked) return; const before = [...state.owned].filter(id => id !== "start"); keep(); if (run() === false) return; view.undo = before; ui.chime(); onChange(); };
    svg.onclick = event => { const id = event.target.closest("[data-star]")?.dataset.star; if (id) { view.node = id; again(); } };
    for (const b of all("[data-on]")) b.onclick = () => save(() => takeStar(read(), b.dataset.on));
    for (const b of all("[data-off]")) b.onclick = () => save(() => dropStar(read(), b.dataset.off));
    for (const b of all("[data-go]")) b.onclick = () => { view.node = b.dataset.go; view.zoom = Math.max(view.zoom, ZOOM); focus(b.dataset.go); render({ board, hero: read, reset, specReset, onChange, onJob, close, locked }); };
    // 只換帶的招，星星不動，復原按鈕也不受影響。
    const changeKit = kit => { if (locked) return; keep(); if (setKit(read(), kit)) { ui.chime(); onChange(); } };
    for (const b of all("[data-kit-go]")) b.onclick = () => { view.kit = true; again(); board.querySelector(`[data-kit-row="${b.dataset.kitGo}"]`)?.scrollIntoView({ block: "center" }); };
    for (const b of all("[data-kit]")) b.onclick = () => { const [id, end] = b.dataset.kit.split("."), old = whole.kit.find(row => row[0] === id); changeKit(!old ? [...whole.kit, [id, end]] : old[1] === end ? whole.kit.filter(row => row !== old) : whole.kit.map(row => row === old ? [id, end] : row)); };
    const changeJewels = run => { if (locked) return; keep(); if (run(read())) { ui.chime(); onChange(); } };
    for (const b of all("[data-jewel]")) b.onclick = () => changeJewels(hero => setWheelJewel(hero, b.dataset.arm, b.classList.contains("on") ? null : b.dataset.jewel));
    for (const b of all("[data-core-go]")) b.onclick = () => { view.node = b.dataset.coreGo ? `core.${b.dataset.coreGo}` : "start"; view.zoom = Math.max(view.zoom, ZOOM); focus(view.node); render({ board, hero: read, reset, specReset, onChange, onJob, close, locked }); board.querySelector(".tm-sheet").scrollIntoView({ block: "nearest" }); };
    for (const b of all("[data-route]")) b.onclick = () => save(() => { followRoute(read()); if (wheel) { view.routes = false; view.kit = false; view.node = null; view.at = null; const done = setStars(read(), [...wheelNodes(def.id, b.dataset.route, level), ...picked.map(key => `core.${key}`)], b.dataset.route); fitJewels(read()); return done; } const nodes = routeNodes(def.id, b.dataset.route, level), main = nodes.find(id => ui.skills[id]); view.routes = false; view.node = null; view.zoom = ZOOM; setStars(read(), [...nodes, ...picked.map(key => `core.${key}`)]); focus(litSkills(treeState(read()))[0] ?? main ?? "start"); });
    for (const b of all("[data-cards]")) b.onclick = () => { if (!locked) ui.socketCards(read(), b.dataset.cards.split(" "), onChange); };
    for (const b of all("[data-go-stage]")) b.onclick = () => ui.goStage(read(), b.dataset.goStage);
    for (const b of all("[data-zoom]")) b.onclick = () => zoom(Number(b.dataset.zoom) * view.zoom);
    const act = { auto: () => { if (locked) return; keep(); toggleAuto(read(), "stars"); ui.chime(); onChange(); }, routes: () => { view.routes = !view.routes; again(); }, kit: () => { keep(); view.kit = !view.kit; onJob(); }, advice: () => { view.advice = !view.advice; again(); }, jewels: () => { view.jewels = !view.jewels; again(); }, fit: () => changeJewels(hero => fitJewels(hero, true)), kitback: () => { if (!locked) { delete read().runOrder; changeKit(pathKit(def.id, whole.wheel.path)); } }, reset: () => save(() => { if (!wheel) delete read().runOrder; return setStars(read(), []); }), builds: () => !locked && ui.openBuilds(read(), () => { view.hero = null; onChange(); }), undo: () => { const nodes = view.undo; save(() => setStars(read(), nodes)); },
      classic: () => { if (!locked && setClassic(read(), !!wheel)) { ui.chime(); view.hero = null; onChange(); } },
      old: () => { if (!locked && switchTree(read(), false)) { ui.chime(); view.hero = null; onChange(); } } };
    for (const b of all("[data-do]")) b.onclick = act[b.dataset.do];
    const more = board.querySelector(".sk-more"); more.ontoggle = event => { if (event.target === more) view.more = more.open; };
    // 兩指縮放；單指拖曳交給瀏覽器捲動。
    let pinch = null;
    const gap = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    box.addEventListener("touchstart", e => { pinch = e.touches.length === 2 ? { gap: gap(e.touches), zoom: view.zoom } : null; }, { passive: true });
    box.addEventListener("touchmove", e => { if (pinch && e.touches.length === 2) { e.preventDefault(); zoom(pinch.zoom * gap(e.touches) / pinch.gap); } }, { passive: false });
    box.addEventListener("wheel", e => { if (e.ctrlKey) { e.preventDefault(); zoom(view.zoom * (e.deltaY < 0 ? 1.12 : .9)); } }, { passive: false });
    if (!ui.touch) mouseDrag(box);
    return true;
  }

  /** 還在用舊天賦時，三轉頁最上面的邀請。 */
  const offer = {
    html: def => !hasTree(def.id) ? "" : `<section class="tm-offer"><b>${text("New star chart", "新版星盤")}</b><p>${text("Every skill from first to third job on one chart. Each skill ends in one of two play styles. Your old talents stay saved.", "一轉到三轉的技能全在一張圖，點亮才會帶進場；每招走到底有兩種打法選一個。舊的配點會留著，隨時換得回來。")}</p><button class="ro-btn primary" data-tree-on>${text("Use the new star chart", "改用新版星盤")}</button></section>`,
    wire: (board, read, again, locked) => { const b = board.querySelector("[data-tree-on]"); if (b) b.onclick = () => { if (!locked && switchTree(read(), true)) { ui.chime(); view.hero = null; again(); } }; },
  };
  return { render, offer, picker, chosen };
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
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = new URL("./panel.css", import.meta.url).href;
  document.head.append(link);
}
export { TREES };
