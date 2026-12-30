// 商店「卡片」分頁裡的召喚王與卡片轉蛋。存檔、卡片資料與開戰由主程式的 ui 提供，規則在 card-uses.js。
import { GACHA, SUMMON_TIME, WAGERS, affordable, autoFill, gacha, jewelChance, spareCards, wagerOf } from "./card-uses.js";
import { UPGRADES } from "./summon-battle.js";

/**
 * ui：{ text(英, 中), escape, readStash, writeStash, name(id), image(id), info(id) → { boss, tier }, confirm, ready(), sound(),
 *   stages() 可召喚的關卡 [{ id, name, tier, boss, icon, cards:Set, ease 血量再打幾折 }], canSummon() 現在能不能開戰（不能就回傳原因）, launch({ stage, wager, picked }),
 *   pools() 轉蛋內容 { small, mini, mvp }, effects(id), skipped() 排除清單, saveSkipped(list) }
 */
export function createCardUses(root, modes, ui) {
  const { text: T, escape, readStash, name, image, info } = ui;
  let mode = "swap", picked = [], stageId = "", wagerKey = "low", note = "", excluding = false, skip = new Set();
  const small = id => !info(id).boss, percent = p => `${Math.round(p * 100)}%`;
  const kindName = kind => ({ mvp: T("MVP card", "王卡"), mini: T("Mini boss card", "小頭目卡"), small: T("Monster card", "小怪卡") })[kind];

  function grid(stash, allowed, count) {
    const rows = [...spareCards(stash, allowed)].sort((a, b) => !!info(a[0]).boss - !!info(b[0]).boss || b[1] - a[1] || a[0] - b[0]);
    const used = id => picked.filter(other => other === id).length;
    return `<div class="item-grid shop-grid cx-spare">${rows.map(([id, n]) => {
      const boss = info(id).boss, off = mode === "gacha" && skip.has(id);
      return `<button class="item-cell${used(id) ? " sel" : ""}${off ? " cu-off" : ""}" data-card="${id}" title="${escape(name(id))}" aria-label="${escape(name(id))} ${used(id)}/${n}"${off ? ` aria-description="${T("Excluded", "已排除")}"` : ""}><img src="${image(id)}" alt="">${boss ? `<span class="cu-kind ${boss}">${boss === "mvp" ? "MVP" : "Mini"}</span>` : ""}<span class="qty">${used(id) ? `${used(id)}/` : ""}${n}</span></button>`;
    }).join("") || `<p class="muted">${T("No spare cards here. One copy of each card is always kept.", "這裡沒有多餘的卡。每種卡都會留一張，多的才能用。")}</p>`}</div>`;
  }
  function bindGrid(stash, allowed, count) {
    const spare = spareCards(stash, allowed);
    for (const cell of root.querySelectorAll("[data-card]")) cell.onclick = () => {
      const id = Number(cell.dataset.card), used = picked.filter(other => other === id).length;
      if (excluding) {
        skip.has(id) ? skip.delete(id) : skip.add(id);
        picked = picked.filter(other => !skip.has(other));
        ui.saveSkipped([...skip]);
      } else if (!(mode === "gacha" && skip.has(id))) {
        if (used < (spare.get(id) ?? 0) && picked.length < count) picked.push(id); else picked = picked.filter(other => other !== id);
      }
      note = "";
      const at = root.querySelector(".cx-spare").scrollTop;
      draw();
      root.querySelector(".cx-spare").scrollTop = at;
      root.querySelector(`[data-card="${id}"]`)?.focus({ preventScroll: true });
    };
  }

  function rewards(wager, tier) {
    const jewel = jewelChance(wager, tier);
    return [T(`${wager.gear} gear`, `裝備 ${wager.gear} 件`), T("Orbs", "通貨石"),
      ...jewel ? [jewel === 1 ? T("1 jewel", "珠寶 1 顆") : T(`Jewel ${percent(jewel)}`, `珠寶 ${percent(jewel)}`)] : [],
      ...wager.mini ? [T(`Mini boss card ${percent(wager.mini)}`, `小頭目卡 ${percent(wager.mini)}`)] : [],
      ...wager.look ? [T(`New look ${percent(wager.look)}`, `外觀 ${percent(wager.look)}`)] : []].join(T(", ", "、"));
  }
  const wagerName = key => ({ low: T("Basic", "初級"), mid: T("Advanced", "中級"), high: T("Supreme", "高級") })[key];

  function drawSummon() {
    const stages = ui.stages(), stash = readStash();
    if (!stages.length) { root.innerHTML = `<p class="muted">${T("Clear a stage first. You can only summon bosses you have beaten.", "先打過任何一關，就能召喚那一關的王。")}</p>`; return; }
    const stage = stages.find(row => row.id === stageId) ?? stages.at(-1), wager = wagerOf(wagerKey), allowed = id => stage.cards.has(id);
    stageId = stage.id;
    picked = affordable(stash, picked, allowed) ? picked.slice(0, wager.cards) : [];
    const blocked = ui.canSummon();
    root.innerHTML = `<label class="cu-stage"><img src="${stage.icon}" alt=""><select class="ro-input" aria-label="${T("Boss", "要召喚的王")}">${stages.map(row => `<option value="${row.id}"${row === stage ? " selected" : ""}>${escape(row.boss)}（${escape(row.name)}）</option>`).join("")}</select></label>
      <div class="cu-wagers" role="group" aria-label="${T("Level", "級別")}">${WAGERS.map(row => `<button class="cu-wager${row === wager ? " active" : ""}" data-wager="${row.key}" aria-pressed="${row === wager}"><b>${wagerName(row.key)}</b><span>${T(`${row.cards} cards`, `${row.cards} 張卡`)}・${T(`${percent(row.hp * stage.ease)} HP`, `血量 ${percent(row.hp * stage.ease)}`)}・${T(`${percent(row.dmg)} damage`, `傷害 ${percent(row.dmg)}`)}</span><small>${rewards(row, stage.tier)}</small></button>`).join("")}</div>
      <div class="box-title">${T(`Cards from this stage (${picked.length}/${wager.cards})`, `這一關會掉的卡（已放 ${picked.length}／${wager.cards}）`)}</div>
      ${grid(stash, allowed)}
      <div class="info-panel" role="status">${note || `<span class="muted">${T(`Solo, ${SUMMON_TIME / 60} minutes. You start with all your skills, each upgraded ${UPGRADES} times. If you lose or give up, ${wager.refund} of ${wager.cards} cards come back, rarest first. If the page closes, nothing is spent.`, `單人、限時 ${SUMMON_TIME / 60} 分鐘，進場就有全部技能、每招先強化 ${UPGRADES} 次。打輸、時間到或放棄會退 ${wager.refund} 張（先退珍貴的）；斷線或關掉頁面就當沒打過，卡片都還在。`)}</span>`}</div>
      <div class="btn-row cx-tools"><button class="ro-btn small" data-auto>${T("Add monster cards", "自動放入小怪卡")}</button><button class="ro-btn small" data-clear${picked.length ? "" : " disabled"}>${T("Clear", "重選")}</button><span class="spacer"></span><button class="ro-btn primary" data-go${picked.length === wager.cards && !blocked ? "" : " disabled"}>${T("Summon", "召喚")}</button></div>
      ${blocked ? `<p class="muted">${blocked}</p>` : ""}`;
    root.querySelector("select").onchange = event => { stageId = event.target.value; picked = []; note = ""; draw(); };
    for (const button of root.querySelectorAll("[data-wager]")) button.onclick = () => { wagerKey = button.dataset.wager; note = ""; draw(); root.querySelector(`[data-wager="${wagerKey}"]`).focus({ preventScroll: true }); };
    bindGrid(stash, allowed, wager.cards);
    root.querySelector("[data-auto]").onclick = () => {
      picked = autoFill(readStash(), picked, wager.cards, { allowed, small });
      note = picked.length < wager.cards ? T("Not enough spare monster cards. You can pick mini boss or MVP cards yourself.", "多餘的小怪卡不夠。小頭目卡和王卡要自己點選。") : "";
      draw();
    };
    root.querySelector("[data-clear]").onclick = () => { picked = []; note = ""; draw(); };
    root.querySelector("[data-go]").onclick = () => {
      if (picked.length !== wager.cards) return;
      const chosen = [...picked], rare = chosen.filter(id => !small(id));
      ui.confirm(T("Summon a boss", "召喚王"), `${T("Summon", "召喚")} <b>${escape(stage.boss)}</b>（${wagerName(wager.key)}）${T("with", "，要用")} ${list(chosen)}${T("?", "。")}${warning(rare)}`, T("Summon", "召喚"), () => {
        if (!affordable(readStash(), chosen, allowed)) { picked = []; note = T("Your cards changed. Please pick again.", "卡片數量有變動，請重新選擇。"); return draw(); }
        ui.launch({ stage: stage.id, wager: wager.key, picked: chosen });
      });
    };
  }
  const list = ids => [...new Set(ids)].map(id => { const n = ids.filter(other => other === id).length; return `<b>${escape(name(id))}</b>${n > 1 ? `×${n}` : ""}`; }).join("、");
  const warning = rare => rare.length ? `<br><b class="cu-warn">${T(`This includes ${rare.length} boss cards.`, `裡面有 ${rare.length} 張小頭目卡或王卡。`)}</b>` : "";

  function drawGacha() {
    const stash = readStash();
    picked = affordable(stash, picked) ? picked.slice(0, GACHA.cards) : [];
    root.innerHTML = `<p class="cu-odds">${T(`${GACHA.cards} spare cards for 1 random card: `, `${GACHA.cards} 張多餘的卡換 1 張隨機卡：`)}${GACHA.odds.map(([kind, p]) => `${kindName(kind)} <b>${percent(p)}</b>`).join("、")}</p>
      <div class="box-title">${T(`Spare cards (${picked.length}/${GACHA.cards})`, `多餘的卡（已放 ${picked.length}／${GACHA.cards}）`)}</div>
      ${grid(stash)}
      <div class="info-panel" role="status">${note || `<span class="muted">${excluding ? T("Tap cards you never want to use here.", "點一下不想用掉的卡，自動放入會跳過它；再點一下取消。") : T("Mixed cards are fine. One copy of each card is always kept. Boss cards are never added automatically.", "可以混搭，每種卡都會留一張。小頭目卡和王卡不會自動放入，要自己點選。")}</span>`}</div>
      <div class="btn-row cx-tools"><button class="ro-btn small" data-auto>${T("Add spare cards", "自動放入多餘的卡")}</button><button class="ro-btn small${excluding ? " active" : ""}" data-skip aria-pressed="${excluding}">${excluding ? T("Done", "排除好了") : T("Exclude cards", "排除不想用的卡")}</button><button class="ro-btn small" data-clear${picked.length ? "" : " disabled"}>${T("Clear", "重選")}</button><span class="spacer"></span><button class="ro-btn primary" data-go${picked.length === GACHA.cards ? "" : " disabled"}>${T("Draw", "轉一次")}</button></div>`;
    bindGrid(stash, undefined, GACHA.cards);
    root.querySelector("[data-auto]").onclick = () => {
      picked = autoFill(readStash(), picked, GACHA.cards, { small, skip });
      note = picked.length < GACHA.cards ? T("Not enough spare monster cards.", "多餘的小怪卡不夠。") : "";
      excluding = false;
      draw();
    };
    root.querySelector("[data-skip]").onclick = () => { excluding = !excluding; note = ""; draw(); };
    root.querySelector("[data-clear]").onclick = () => { picked = []; note = ""; draw(); };
    root.querySelector("[data-go]").onclick = () => {
      if (picked.length !== GACHA.cards) return; // 連點時第一下已經清空
      const chosen = [...picked], rare = chosen.filter(id => !small(id));
      const run = () => {
        if (!ui.ready()) return;
        // 重讀一次存檔再扣，扣卡與給卡同一次寫入；連點時第二次選的卡已經清空，不會多扣。
        const now = readStash(), won = gacha(now, chosen, ui.pools());
        picked = [];
        if (!won) note = T("Your cards changed. Please pick again.", "卡片數量有變動，請重新選擇。");
        else {
          now.cards = won.cards;
          ui.writeStash(now);
          ui.sound();
          note = `<span class="cu-won ${won.kind}"><img src="${image(won.id)}" alt=""><span>${T("You got", "抽到了")} <b>${escape(name(won.id))}</b>（${kindName(won.kind)}）<small>${ui.effects(won.id)}</small></span></span>`;
        }
        draw();
      };
      rare.length ? ui.confirm(T("Card draw", "卡片轉蛋"), `${T("Use", "要用掉")} ${list(chosen)}${T("?", "嗎？")}${warning(rare)}`, T("Draw", "轉一次"), run) : run();
    };
  }

  function draw() {
    for (const button of modes.querySelectorAll("[data-mode]")) { const on = button.dataset.mode === mode; button.classList.toggle("active", on); button.setAttribute("aria-pressed", String(on)); }
    root.hidden = mode === "swap";
    ui.showSwap(mode === "swap");
    if (mode === "summon") drawSummon(); else if (mode === "gacha") drawGacha(); else root.innerHTML = "";
  }
  modes.innerHTML = [["swap", T("Exchange", "指定兌換")], ["summon", T("Summon a boss", "召喚王")], ["gacha", T("Card draw", "卡片轉蛋")]].map(([key, label]) => `<button class="inv-chip" data-mode="${key}">${label}</button>`).join("");
  for (const button of modes.querySelectorAll("[data-mode]")) button.onclick = () => { mode = button.dataset.mode; picked = []; note = ""; excluding = false; draw(); };
  return { open() { picked = []; note = ""; excluding = false; skip = new Set(ui.skipped()); draw(); } };
}
