// 卡片頁最上面的「流派套卡」：湊到幾張、還差哪些、去哪裡打，並用標籤篩選卡冊。純畫面，資料由主程式帶進來。
import { TREES } from "./data.js";
import { bondOf } from "./bonds.js";
import { hasWheel, WHEELS } from "./wheel.js";
import { AIDE, aidedCore, aidesOf, cardSets, coreOf, KING_STEPS, KINGS, linesOf, mvpSet, SIDE_CAP, STEPS, STYLES, SWARM, swarmBonus, TAGS } from "./styles.js";
import { isMvpCard, isSmallCard, taggedCards, tagsOf } from "../data/card-tags.js";

const escape = value => String(value).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
/** 流派卡推薦的套卡：天賦星盤的職業看前兩條分支，其他職業從聖物搭配要找的詞條換算。 */
const WANT = { "範圍": "area", "冷卻": "cast", "暴擊": "crit", "詠唱": "cast", "最大 HP": "counter", "減傷": "counter", "移動速度": "double" };
const USE = { "清怪": ["area", "double"], "打王": ["crit", "double"], "一擊": ["crit", "cast"], "爆發": ["crit", "double"], "近戰": ["counter", "area"], "守點": ["counter", "area"], "遠攻": ["double", "area"], "邊跑邊打": ["double", "area"], "快節奏": ["cast", "double"], "魔法": ["cast", "area"], "安全": ["freeze", "counter"] };
export function routeTags(job, key) {
  if (hasWheel(job)) return (WHEELS[job].picks[key] ?? WHEELS[job].arms).slice(0, 2);
  const want = bondOf(job, key)?.want[0].split("、").map(word => WANT[word]).filter(Boolean) ?? [];
  return [...new Set([...want, ...USE[TREES[job].routes.find(r => r.key === key)?.use[0]] ?? [], "area", "crit"])].slice(0, 2);
}

/** ui：text、icon(技能)、name(卡片)、where(卡片) 掉落關卡名稱、level(卡片) 階級。 */
export function createCardPanel(ui) {
  const { text } = ui, name = tag => text(STYLES[tag].en, STYLES[tag].zh);
  const step = (sets, tag) => (sets.on[tag] ?? []).at(-1) ?? 0;
  function detail(tag, { sets, album, worn }) {
    const have = sets.count[tag], next = STEPS.find(n => n > have), spare = taggedCards(tag).filter(id => !worn.includes(id) && album[id] > 0);
    const missing = next ? taggedCards(tag).filter(id => !worn.includes(id) && !(album[id] > 0)).map(id => ({ id, at: ui.where(id) })).filter(row => row.at.length).sort((a, b) => ui.level(a.id) - ui.level(b.id) || isMvpCard(a.id) - isMvpCard(b.id)).slice(0, 4) : [];
    const cap = sets.side === tag ? SIDE_CAP : sets.main === tag ? 6 : 0, reached = n => cap >= n && have >= n;
    return `<div class="cs-detail" style="--tag:${STYLES[tag].color}"><header><b>${name(tag)} ${have}${next ? `／${next}` : ""}</b><small>${next ? text(`${next - have} more to go`, `還差 ${next - have} 張`) : text("Complete", "湊滿了")}</small>
        <button class="ro-btn small" data-cs="main"${sets.chosen === tag ? " disabled" : ""}>${sets.main === tag ? text("Main set", "主流派") : text("Make it the main set", "設為主流派")}</button><button class="ro-btn small primary" data-cs="wear"${spare.length || have > 1 ? "" : " disabled"}>${text("Socket this set", "一鍵裝上")}</button></header>
      <ul>${STEPS.map(n => `<li class="${reached(n) ? "on" : ""}"><b>${text(`${n} cards`, `${n} 張`)}</b><span>${linesOf(STYLES[tag].set[n], text).map(escape).join(" ")}</span></li>`).join("")}</ul>
      ${sets.side === tag && have > SIDE_CAP ? `<p>${text(`As the second set it stops at ${SIDE_CAP} cards. Make it the main set to reach 6.`, `副流派最多算到 ${SIDE_CAP} 張，設為主流派才有 6 張的效果。`)}</p>` : ""}
      ${have > 1 && !cap ? `<p>${text("Only the main set and one more count. Make this the main set to use it.", "只有主流派和一個副流派會生效，想用這組請設為主流派。")}</p>` : ""}
      ${spare.length ? `<p>${text(`${spare.length} more in your album.`, `卡冊裡還有 ${spare.length} 張沒裝。`)}</p>` : ""}
      ${missing.length ? `<p>${text("Where to find more:", "去哪裡打：")}</p><ul class="cs-where">${missing.map(({ id, at }) => `<li><b>${escape(ui.name(id))}</b><span>${escape(at.slice(0, 2).join("、"))}</span></li>`).join("")}</ul>` : ""}</div>`;
  }
  /** state：{ worn 生效的卡, album, chosen 玩家指定的主流派, tag 目前篩選的標籤 }；on：{ tag, main, wear, swarm }。 */
  function render(root, state, on) {
    const sets = { ...cardSets(state.worn, state.chosen), chosen: state.chosen }, { main, side, mvps } = sets, kings = mvpSet(mvps), small = new Set(state.worn.filter(isSmallCard)).size, nextKing = KING_STEPS.find(n => n > mvps.length), row = tag => tag ? `<span style="--tag:${STYLES[tag].color}"><b>${name(tag)}</b> ${text(`${step(sets, tag)}-card bonus`, step(sets, tag) ? `${step(sets, tag)} 張效果` : "還沒湊到")}</span>` : `<em>${text("none yet", "還沒湊到")}</em>`;
    root.innerHTML = `<div class="cs-now"><div><small>${text("Main set", "主流派")}</small>${row(main)}</div><div><small>${text("Second set", "副流派")}</small>${row(side)}</div>
        <div><small>${text("MVP cards", "MVP 卡")} ${mvps.length}</small><span style="--tag:#ffcf5a">${mvps.length ? `<b>${text("King set", "王者套卡")}</b> ${kings.steps.length ? text(`${kings.steps.at(-1)}-card bonus`, `${kings.steps.at(-1)} 張效果`) : text(`${nextKing - mvps.length} more to go`, `還差 ${nextKing - mvps.length} 張`)}` : ""}</span>${mvps.length ? "" : `<em>${text("no limit, wear as many as you own", "不限張數")}</em>`}</div>
        <div><small>${text("Monster cards", "小怪群聚")} ${small}</small><span style="--tag:#a4d65a"><b>+${Math.round(swarmBonus(state.worn) * 100)}%</b> ${text(`of ${SWARM.each * SWARM.max * 100}%`, `上限 ${SWARM.each * SWARM.max * 100}%`)}</span><button class="ro-btn small" data-cs="swarm">${text("Socket a swarm", "一鍵群聚")}</button></div></div>
      ${mvps.length ? `<details class="cs-pair"><summary><b>${text("MVP effects", "MVP 效果")}</b> ${kings.cores.map(name).join("、")}${kings.pairs.length ? text(` · resonance: ${kings.pairs.map(name).join(", ")}`, `，共鳴：${kings.pairs.map(name).join("、")}`) : ""}</summary><ul>${[...kings.cores.map(tag => [text(`${name(tag)} core · aides ${aidesOf(state.worn, tag)}/${AIDE.max}`, `${name(tag)}核心・副官 ${aidesOf(state.worn, tag)}/${AIDE.max}`), aidedCore(tag, aidesOf(state.worn, tag)), true]), ...kings.pairs.map(tag => [text(`${name(tag)} resonance`, `${name(tag)}共鳴`), STYLES[tag].pair, true]), ...KING_STEPS.map(n => [text(`King set, ${n} cards`, `王者套卡 ${n} 張`), KINGS[n], kings.steps.includes(n)])].map(([label, part, on]) => `<li class="${on ? "on" : "off"}"><b>${label}</b> ${linesOf(part, text).map(escape).join(" ")}</li>`).join("")}</ul></details>` : ""}
      <div class="cs-tags">${TAGS.map(tag => `<button class="${state.tag === tag ? "active" : ""}${step(sets, tag) ? " on" : ""}" data-tag="${tag}" style="--tag:${STYLES[tag].color}">${name(tag)} <small>${sets.count[tag]}</small></button>`).join("")}</div>
      ${state.tag ? detail(state.tag, { sets, ...state }) : `<p class="cs-tip">${text("Tap a tag to see its set bonus and which cards you still need. A card counts once no matter how many copies you wear.", "點標籤看套卡效果與還差哪些卡。同一種卡裝幾張都只算一張。")}</p>`}`;
    for (const b of root.querySelectorAll("[data-tag]")) b.onclick = () => on.tag(state.tag === b.dataset.tag ? null : b.dataset.tag);
    for (const b of root.querySelectorAll("[data-cs]")) b.onclick = () => on[b.dataset.cs](state.tag);
  }
  return { render };
}
export { coreOf, tagsOf };
