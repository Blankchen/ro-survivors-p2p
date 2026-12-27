// 重複卡片兌換：3 張重複的卡換 1 張指定的卡。換到的卡，怪物種類與階級都不能高過三張素材裡最低的那張。
export const COST = 3;
const KIND = { mini: 1, mvp: 2 };

/** 可以拿來換的張數：每種至少留一張，已經鑲在裝備上的算留著的那張。 */
export const spareCopies = (loose, socketed) => Math.max(0, loose - (socketed ? 0 : 1));

/** 三張素材能換的最高種類與階級。info(id) 回傳 { boss, tier }。 */
export function exchangeLimit(materials, info) {
  const all = materials.map(info);
  return { kind: Math.min(...all.map(card => KIND[card.boss] ?? 0)), tier: Math.min(...all.map(card => card.tier)) };
}
export const withinLimit = (card, limit) => (KIND[card.boss] ?? 0) <= limit.kind && card.tier <= limit.tier;

/** 回傳兌換後的卡片數量；條件不符就回傳 null，不動原本的資料。 */
export function exchangeCards(cards, socketed, materials, target, info, allowed) {
  if (materials.length !== COST || materials.includes(target) || !allowed(target)) return null;
  const used = new Map();
  for (const id of materials) used.set(id, (used.get(id) ?? 0) + 1);
  for (const [id, n] of used) if (n > spareCopies(cards[id] ?? 0, socketed.has(id))) return null;
  if (!withinLimit(info(target), exchangeLimit(materials, info))) return null;
  const next = { ...cards, [target]: (cards[target] ?? 0) + 1 };
  for (const [id, n] of used) if ((next[id] -= n) <= 0) delete next[id];
  return next;
}

const PAGE = 40;

/** 商店的「卡片兌換」分頁。ui 由主程式提供存檔、卡片資料與對話框。 */
export function createCardExchange(root, ui) {
  const { S, escape, readStash, writeStash, info, name, image, effects, targets, usable, confirm, ready, done, tagsOf = () => [], tags = [] } = ui;
  const allowed = new Set(targets), T = (en, zh) => S(en, en, zh, en, en);
  let picked = [], note = "", query = "", tag = "", socketed = new Set();
  const face = id => `<img src="${image(id)}" alt="">`;
  const label = id => `${escape(name(id))} <small>${{ mvp: "MVP", mini: "Mini" }[info(id).boss] ?? ""} T${info(id).tier}</small>`;

  function rows(stash) {
    if (picked.length < COST) return `<p class="muted">${T(`Pick ${COST} spare cards first.`, `先選 ${COST} 張重複的卡。每種卡會替你留一張。`)}</p>`;
    const limit = exchangeLimit(picked, info), words = query.trim().toLowerCase();
    const have = id => (stash.cards[id] ?? 0) + (socketed.has(id) ? 1 : 0);
    const list = targets.filter(id => !picked.includes(id) && withinLimit(info(id), limit) && (!tag || tagsOf(id).includes(tag)) && (!words || name(id).toLowerCase().includes(words) || effects(id).replace(/<[^>]*>/g, "").toLowerCase().includes(words)))
      .sort((a, b) => !!have(a) - !!have(b) || info(b).tier - info(a).tier || a - b);
    const more = list.length - PAGE;
    return list.slice(0, PAGE).map(id => `<div class="ore-row cx-row">${face(id)}<div class="cand-info"><b>${label(id)}</b><small>${effects(id)}</small></div>
      <span class="qty-tag">${have(id) ? T(`Owned ${have(id)}`, `已有 ${have(id)}`) : T("New", "還沒有")}</span><button class="ro-btn small" data-target="${id}">${T("Exchange", "兌換")}</button></div>`).join("")
      + (more > 0 ? `<p class="muted">${T(`${more} more. Search to narrow the list.`, `還有 ${more} 張，輸入名稱或效果來縮小範圍。`)}</p>` : list.length ? "" : `<p class="muted">${T("No card matches.", "沒有符合的卡。")}</p>`);
  }

  function renderTargets(stash = readStash()) {
    const box = root.querySelector(".cx-targets");
    box.innerHTML = rows(stash);
    for (const button of box.querySelectorAll("[data-target]")) button.onclick = () => {
      const target = Number(button.dataset.target), materials = [...picked];
      confirm(T("Card exchange", "卡片兌換"), `${T("Trade", "用")} ${materials.map(id => `<b>${escape(name(id))}</b>`).join("、")} ${T("for", "換")} <b>${escape(name(target))}</b>${T("?", "？")}`, T("Exchange", "兌換"), () => {
        if (!ready()) return;
        const now = readStash(), cards = exchangeCards(now.cards, wornCards(now), materials, target, info, id => allowed.has(id));
        note = cards ? `${T("You got", "換到了")} <b>${escape(name(target))}</b>${T(".", "。")}` : T("Your cards changed. Please pick again.", "卡片數量有變動，請重新選擇。");
        if (cards) { now.cards = cards; writeStash(now); done(); }
        picked = [];
        render();
      });
    };
  }

  const wornCards = stash => new Set(stash.inventory.flatMap(item => (item.cards ?? []).filter(Boolean)));

  function render() {
    const stash = readStash();
    socketed = wornCards(stash);
    const spare = Object.entries(stash.cards).map(([id, n]) => [Number(id), spareCopies(n, socketed.has(Number(id)))])
      .filter(([id, n]) => n > 0 && usable(id)).sort((a, b) => info(b[0]).tier - info(a[0]).tier || a[0] - b[0]);
    const used = id => picked.filter(other => other === id).length;
    root.innerHTML = `<div class="box-title">${T(`Spare cards (${picked.length}/${COST})`, `重複的卡（已選 ${picked.length}／${COST}）`)}</div>
      <div class="item-grid shop-grid cx-spare">${spare.map(([id, n]) => `<button class="item-cell${used(id) ? " sel" : ""}" data-card="${id}" title="${escape(name(id))}" aria-label="${escape(name(id))} ${used(id)}/${n}"><img src="${image(id)}" alt=""><span class="qty">${used(id) ? `${used(id)}/` : ""}${n}</span></button>`).join("")
        || `<p class="muted">${T("No spare cards yet. One copy of each card is always kept.", "目前沒有重複的卡。每種卡都會留一張，多的才能換。")}</p>`}</div>
      <div class="info-panel" role="status">${note || `<span class="muted">${T("The new card cannot be a higher monster class or tier than the lowest card you trade.", "換到的卡，種類（小怪、Mini、MVP）與階級都不能高過素材裡最低的那張。")}</span>`}</div>
      <div class="btn-row cx-tools"><input type="search" class="ro-input" placeholder="${T("Search name or effect", "搜尋名稱或效果")}" aria-label="${T("Search", "搜尋")}" value="${escape(query)}"><button class="ro-btn small" data-clear${picked.length ? "" : " disabled"}>${T("Clear", "重選")}</button></div>
      ${tags.length ? `<div class="btn-row cx-tags" role="group" aria-label="${T("Card tag", "卡片標籤")}">${[["", T("All", "全部")], ...tags].map(([key, label]) => `<button class="inv-chip${key === tag ? " active" : ""}" data-tag="${key}" aria-pressed="${key === tag}">${label}</button>`).join("")}</div>` : ""}
      <div class="cx-targets"></div>`;
    for (const cell of root.querySelectorAll("[data-card]")) cell.onclick = () => {
      const id = Number(cell.dataset.card), limit = spare.find(row => row[0] === id)[1];
      if (used(id) < limit && picked.length < COST) picked.push(id); else picked = picked.filter(other => other !== id);
      note = "";
      const at = root.querySelector(".cx-spare").scrollTop;
      render();
      root.querySelector(".cx-spare").scrollTop = at;
    };
    root.querySelector("input").oninput = event => { query = event.target.value; renderTargets(); };
    for (const button of root.querySelectorAll("[data-tag]")) button.onclick = () => {
      tag = button.dataset.tag;
      for (const other of root.querySelectorAll("[data-tag]")) { const on = other === button; other.classList.toggle("active", on); other.setAttribute("aria-pressed", String(on)); }
      renderTargets();
    };
    root.querySelector("[data-clear]").onclick = () => { picked = []; note = ""; render(); };
    renderTargets(stash);
  }
  return { open() { picked = []; note = tag = ""; render(); } };
}
