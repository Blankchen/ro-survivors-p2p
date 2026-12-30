// 開場技能：玩家指定一般遠征開場先用哪一招、其他照什麼順序學會。存在角色的 runOrder（只記玩家指定的），沒指定的照系統推薦。
// 只管順序與畫面，不匯入主程式；進場時由 run-jobs.js 的 lockSkills 使用。
const strings = list => Array.isArray(list) ? [...new Set(list.filter(id => typeof id === "string"))] : [];
export const savedOrder = character => strings(character?.runOrder);
export function saveOrder(character, order) { const own = strings(order); if (own.length) character.runOrder = own; else delete character.runOrder; }

/**
 * 這個角色下一場的順序。pool 是能選的招，start 是沒指定時會帶的招（已照推薦排好），granted 是天賦在開場直接送的招，max 是技能格。
 * 傳回 own（目前有效的指定）、list（開場那招在最前面）、also（天賦另外送、開場就有的招）。
 */
export function openingOrder({ pool, start, granted = [], max, attack = () => true }, order = []) {
  const gifts = granted.filter(id => start.includes(id)), wanted = order.filter(id => pool.includes(id));
  const own = []; for (const id of wanted) if (own.length + gifts.filter(g => g !== id && !own.includes(g)).length < max) own.push(id);
  const rest = [...gifts, ...start].filter((id, i, all) => !own.includes(id) && all.indexOf(id) === i);
  const auto = [...rest.filter(id => gifts.includes(id) && attack(id)), ...rest.filter(id => !gifts.includes(id) && attack(id)), ...rest.filter(id => !attack(id))];
  const keep = auto.filter(id => gifts.includes(id)), room = max - own.length - keep.length;
  let left = room; const list = [...own, ...auto.filter(id => gifts.includes(id) || left-- > 0)];
  return { own, list, also: gifts.filter(id => id !== list[0]) };
}
/** 設成開場：排到最前面，原本指定的往後移。 */
export const openWith = (own, id) => [id, ...own.filter(other => other !== id)];
/** 提前一格：前面那幾招也一起變成指定的，順序才固定得住。 */
export function moveUp(list, own, id) {
  const at = list.indexOf(id);
  if (at < 1) return own;
  const next = list.slice(0, at + 1); [next[at - 1], next[at]] = [next[at], next[at - 1]];
  return [...next, ...own.filter(other => !next.includes(other))];
}

/** ui：text(en, zh, pt)、name(id)、icon(id)、attack(id)。plan(character) 傳回 openingOrder 的參數與 fixed（招式由星盤決定，這裡只排順序）。 */
export function createOpening({ text, name, icon, attack, plan, escape }) {
  const look = character => { const parts = plan(character); return { ...parts, ...openingOrder({ ...parts, attack }, savedOrder(character)) }; };
  const picture = id => `<img src="${escape(icon(id))}" alt="">`;
  const origin = (view, id) => view.own.includes(id) ? text("your pick", "你選的", "sua escolha") : text("suggested", "系統推薦", "sugerida");
  /** 最上面那一列：帶進場的每一招、誰決定的、照什麼順序學。沒選招時直接列出系統會帶哪幾招。picker 是「更換技能」的按鈕狀態，不能另外挑時是 null。 */
  function summary(character, picker = null) {
    const view = look(character), { list, own, chosen = [] } = view;
    if (!list.length) return "";
    const mine = id => own.includes(id) || chosen.includes(id), tag = id => `<em class="${mine(id) ? "own" : ""}">${mine(id) ? text("your pick", "你選的", "sua escolha") : text("suggested", "系統推薦", "sugerida")}</em>`;
    const chip = (id, i) => `<li class="${i ? "opening-next" : "opening-now"}" title="${escape(name(id))}">${picture(id)}<span><b>${escape(name(id))}</b><small>${i ? i + 1 : `<i>${text("1st", "開場", "1ª")}</i>`} ${tag(id)}</small></span></li>`;
    return `<h3 class="sk-h"><u>1</u>${text("Skills you bring", "帶進場的技能", "Habilidades levadas")}<small>${text("A run starts with the first; you learn the rest in this order.", "進場先用第一招，其他照順序在場內學會。", "A partida começa com a primeira; as outras vêm nesta ordem.")}</small></h3>
      <ol class="opening-chips">${list.map(chip).join("")}</ol><div class="opening-tools">${picker ? `<button type="button" class="ro-btn small${picker.open ? " active" : ""}" data-pick>${picker.open ? text("Done", "選好了", "Pronto") : text("Change skills", "更換技能", "Trocar habilidades")}</button>` : ""}<button type="button" class="ro-btn small" data-opening>${picker || view.fixed ? text("Change order", "調整順序", "Mudar a ordem") : text("Change skills and order", "更換技能與順序", "Trocar habilidades e ordem")}</button></div>`;
  }
  /** 出發畫面按鈕上的字。 */
  function label(character) {
    const view = look(character), [first] = view.list;
    return first ? `${text("Opening: ", "開場：", "Início: ")}${name(first)}${view.own.includes(first) ? "" : text(" (suggested)", "（推薦）", " (sugerida)")}` : "";
  }
  let shut = null;
  /** 打開選擇視窗。read() 讀目前的角色（可能每次都是新的一份），save(角色) 存檔，done() 關閉後重畫原本的畫面。 */
  function open({ read, save, done = () => {} }) {
    shut?.();
    const root = document.createElement("div"); root.id = "opening-popup"; root.className = "overlay";
    const draw = () => {
      const view = look(read()), more = view.fixed ? [] : view.pool.filter(id => !view.list.includes(id)), scroll = root.querySelector(".ro-body")?.scrollTop ?? 0;
      const row = (id, i) => `<li class="${view.own.includes(id) ? "own" : ""}${i ? "" : " first"}" data-id="${escape(id)}"><u>${i ? i + 1 : text("1st", "開場", "1ª")}</u>${picture(id)}<span><b>${escape(name(id))}</b><small>${origin(view, id)}${view.also.includes(id) ? text(" · talents also give it at the start", "・天賦在開場就會送", " · talento dá no início") : ""}${attack(id) ? "" : text(" · does not attack", "・這招不會攻擊", " · não ataca")}</small></span>${i ? `<button type="button" class="ro-btn small" data-first="${escape(id)}">${text("Open with it", "設為開場", "Começar com ela")}</button>` : ""}${i > 1 ? `<button type="button" class="ro-btn small" data-up="${escape(id)}" aria-label="${text("Earlier", "提前", "Antes")}">▲</button>` : ""}</li>`;
      root.innerHTML = `<div class="ro-window opening-window" role="dialog" aria-modal="true"><div class="ro-title"><span>${text("Skills you bring and their order", "帶進場的技能與順序", "Habilidades levadas e ordem")}</span></div><div class="ro-body">
        <p>${text("A run starts with the first skill. You learn the others in this order as you level. Changes apply from the next run.", "進場先用第一招，其他照順序在場內升級時學會。改了從下一場開始生效。", "A partida começa com a primeira. As outras vêm nesta ordem ao subir de nível. Vale a partir da próxima partida.")}${view.fixed ? ` ${text("Which skills you bring is set on the star chart page.", "要帶哪幾招，在星盤頁決定。", "As habilidades são definidas no mapa estelar.")}` : ""}</p>
        <ol class="opening-list">${view.list.map(row).join("")}</ol>
        ${more.length ? `<h4>${text("Other skills you know: tap to open with one", "其他會用的技能：點一下設為開場", "Outras habilidades: toque para começar com ela")}</h4><div class="opening-more">${more.map(id => `<button type="button" data-first="${escape(id)}">${picture(id)}<b>${escape(name(id))}</b></button>`).join("")}</div>` : ""}</div>
        <div class="btn-row"><button type="button" class="ro-btn" data-auto${view.own.length ? "" : " disabled"}>${text("Use the suggestion", "改回系統推薦", "Usar a sugestão")}</button><span class="spacer"></span><button type="button" class="ro-btn primary" data-done>${text("Done", "完成", "Pronto")}</button></div></div>`;
      root.querySelector(".ro-body").scrollTop = scroll;
      const change = order => { const character = read(); saveOrder(character, order); save(character); draw(); };
      for (const b of root.querySelectorAll("[data-first]")) b.onclick = () => change(openWith(view.own, b.dataset.first));
      for (const b of root.querySelectorAll("[data-up]")) b.onclick = () => change(moveUp(view.list, view.own, b.dataset.up));
      root.querySelector("[data-auto]").onclick = () => change([]);
      root.querySelector("[data-done]").onclick = () => shut();
    };
    const key = event => { if (event.key === "Escape") { event.preventDefault(); event.stopImmediatePropagation(); shut(); } };
    shut = () => { shut = null; window.removeEventListener("keydown", key, true); root.remove(); done(); };
    window.addEventListener("keydown", key, true);
    root.onclick = event => { if (event.target === root) shut(); };
    document.body.append(root); draw(); root.querySelector("[data-done]").focus({ preventScroll: true });
  }
  return { look, summary, label, open };
}
