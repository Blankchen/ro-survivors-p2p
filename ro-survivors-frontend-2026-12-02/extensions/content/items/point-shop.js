// 點數商店：卡普拉點數後期每場會多出好幾萬，這裡讓它換成做裝備的材料。
// 同一樣東西當天越買越貴，隔天恢復原價，所以點數再多也不能一次買光，打關卡掉的仍然有用。
// 當天買過的數量記在共用倉庫的 shopDay，跟著存檔走。
import * as medals from "./medals.js";
import * as orbs from "./orbs.js";

/** 賣的東西：price 是當天第一份的價格，step 是每多買一份加多少（原價的比例），count 是一份幾個。 */
export const GOODS = Object.freeze({
  medal: { price: 5000, step: .1, count: 10 },
  orb_alchemy: { price: 2500, step: .2, count: 1 },
  orb_chaos: { price: 2000, step: .1, count: 1 },
  orb_divine: { price: 5000, step: .2, count: 1 },
  orb_essence: { price: 6000, step: .2, count: 1 },
  orb_annul: { price: 12000, step: .25, count: 1 },
  orb_exalt: { price: 15000, step: .25, count: 1 },
  orb_fate: { price: 60000, step: .5, count: 1 },
});
/** 賭裝備：選部位，種類、品質與詞條隨機。odds 依品質 0～4 排列，不會出普通品質。 */
export const GAMBLE = Object.freeze({ price: 3000, step: .1, growth: 1.35, odds: Object.freeze([0, .45, .35, .17, .03]) });
export const GAMBLE_SLOTS = Object.freeze({
  weapon: ["weapon"], head: ["head_top", "head_mid", "head_low"], armor: ["armor"], shield: ["shield"], garment: ["garment"], shoes: ["shoes"], acc: ["acc"],
});
const ASK_FROM = 15000; // 這個價格以上先確認再買

export const today = (now = new Date()) => `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
export function boughtToday(stash, id, day = today()) {
  const count = stash.shopDay?.day === day ? stash.shopDay.bought?.[id] : 0;
  return Number.isInteger(count) && count > 0 ? count : 0;
}
export const priceAfter = ({ price, step }, bought) => Math.round(price * (1 + step * bought) / 10) * 10;
export const goodPrice = (stash, id, day) => priceAfter(GOODS[id], boughtToday(stash, id, day));
export const gamblePrice = (stash, tier, day) =>
  priceAfter({ price: GAMBLE.price * GAMBLE.growth ** (Math.max(1, tier) - 1), step: GAMBLE.step }, boughtToday(stash, "gamble", day));

/** 扣點數並記一次；點數不夠就回傳 false，不改倉庫。 */
function pay(stash, id, price, day) {
  if (!((stash.kafra ?? 0) >= price)) return false;
  const bought = stash.shopDay?.day === day ? stash.shopDay.bought : {};
  stash.kafra -= price;
  stash.shopDay = { day, bought: { ...bought, [id]: boughtToday(stash, id, day) + 1 } };
  return true;
}
export function buy(stash, id, day = today()) {
  if (!Object.hasOwn(GOODS, id) || !pay(stash, id, goodPrice(stash, id, day), day)) return false;
  if (id === "medal") medals.add(stash, GOODS.medal.count); else orbs.add(stash, { [id]: GOODS[id].count });
  return true;
}
export function rollQuality(random = Math.random) {
  let n = random();
  const at = GAMBLE.odds.findIndex(chance => (n -= chance) < 0);
  return at < 0 ? GAMBLE.odds.length - 1 : at;
}
/** 付錢賭一件。pool 是這個部位可能出的裝備 id；make(itemId, quality) 做出裝備。沒有東西可出或點數不夠回傳 null。 */
export function gamble(stash, pool, tier, make, { day = today(), random = Math.random } = {}) {
  if (!pool.length || !pay(stash, "gamble", gamblePrice(stash, tier, day), day)) return null;
  const item = make(pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))], rollQuality(random));
  stash.inventory.push(item);
  return item;
}

/** 商店的「材料」與「賭裝備」。ui 由主程式提供存檔、名稱、圖示與做裝備的方法。 */
export function createPointShop(ui) {
  const { S, escape, format, readStash, writeStash, icon, name, confirm, ready, bought, points } = ui;
  const T = (en, zh) => S(en, en, zh, en, en);
  const ABOUT = {
    medal: ["Upgrades gear.", "強化裝備用"], orb_alchemy: ["Turns gear epic with new bonuses.", "把裝備變成史詩，詞條重抽"],
    orb_chaos: ["Rerolls bonuses; lock the ones you want to keep.", "重抽詞條，可以鎖住想留的"], orb_divine: ["Rerolls the values.", "只重抽詞條的數值"],
    orb_essence: ["Rerolls with one bonus you choose.", "重抽，並指定其中一條"], orb_annul: ["Removes one random bonus.", "隨機拿掉一條詞條"],
    orb_exalt: ["Adds one bonus to epic gear or better.", "史詩以上多加一條詞條"], orb_fate: ["Turns epic gear into a unique.", "把史詩以上的裝備變成傳奇"],
  };
  const SLOTS = { weapon: ["Weapon", "武器"], head: ["Headgear", "頭飾"], armor: ["Armor", "身體"], shield: ["Shield", "盾牌"], garment: ["Garment", "披肩"], shoes: ["Shoes", "鞋子"], acc: ["Accessory", "飾品"] };
  const price = n => `${format(n)} ${points()}`;
  let last = null;

  /** 先確認貴的，再用最新的存檔扣款；開著視窗時價格變了就只重畫。 */
  function charge(cost, what, now, run, redraw) {
    const go = () => { if (ready() && now(readStash()) === cost) run(readStash()); redraw(); };
    if (cost < ASK_FROM) go(); else confirm(T("Point shop", "點數商店"), T(`Buy ${what} for <b>${price(cost)}</b>?`, `要用 <b>${price(cost)}</b>買 ${what} 嗎？`), T("Buy", "購買"), go);
  }
  return {
    goods(stash) {
      return `<div class="box-title">${T("Crafting materials (prices rise with each purchase and reset tomorrow)", "做裝備的材料（當天越買越貴，隔天恢復原價）")}</div><div class="ore-list">${Object.entries(GOODS).map(([id, { count }]) => {
        const cost = goodPrice(stash, id), have = id === "medal" ? medals.held(stash) : orbs.held(stash, id);
        return `<div class="ore-row"><img src="${icon(id)}" alt=""><div class="cand-info"><b>${escape(name(id))}${count > 1 ? ` ×${count}` : ""}</b><small>${T(...ABOUT[id])}</small></div>
          <span class="qty-tag">${T(`Owned ${format(have)}`, `已有 ${format(have)}`)}</span><div class="ore-buy"><button class="ro-btn small" data-good="${id}"${stash.kafra >= cost ? "" : " disabled"}>${format(cost)}</button></div></div>`;
      }).join("")}</div>`;
    },
    bindGoods(root, redraw) {
      for (const button of root.querySelectorAll("[data-good]")) button.onclick = () => {
        const id = button.dataset.good, cost = goodPrice(readStash(), id), count = GOODS[id].count, what = `${escape(name(id))}${count > 1 ? ` ×${count}` : ""}`;
        let note = "";
        charge(cost, what, stash => goodPrice(stash, id), stash => {
          if (!buy(stash, id)) return;
          writeStash(stash); bought();
          note = T(`You bought ${what} for ${price(cost)}.`, `用 ${price(cost)}買了 <b>${what}</b>。`);
        }, () => redraw(note));
      };
    },
    renderGamble(root, header) {
      const stash = readStash(), tier = ui.tier(), cost = gamblePrice(stash, tier), render = () => this.renderGamble(root, header);
      header(stash);
      const odds = GAMBLE.odds.map((chance, quality) => chance ? `<span style="color:${ui.color(quality)}">${escape(ui.quality(quality))} ${Math.round(chance * 100)}%</span>` : "").filter(Boolean).join("　");
      root.innerHTML = `<div class="box-title">${T(`Mystery gear, tier ${tier}`, `賭裝備（第 ${tier} 階）`)}</div>
        <p class="muted">${T("Pick a slot. You get a random piece this character can wear; its tier follows the highest stage you have cleared. The price rises with each purchase and resets tomorrow.", "選一個部位，會拿到一件這個角色能穿的隨機裝備。階級看你打過的最高關卡，當天越買越貴，隔天恢復原價。")}</p>
        <p class="ps-odds">${odds}</p>
        <div class="ps-slots">${Object.keys(GAMBLE_SLOTS).map(slot => `<button class="ro-btn" data-slot="${slot}"${stash.kafra >= cost && ui.pool(slot, tier).length ? "" : " disabled"}>${T(...SLOTS[slot])}<small>${format(cost)}</small></button>`).join("")}</div>
        <div class="info-panel ps-result" role="status">${last ? ui.tip(last) : `<span class="muted">${T("Your gear appears here and goes straight to your bag.", "開出的裝備會顯示在這裡，並直接放進背包。")}</span>`}</div>`;
      for (const button of root.querySelectorAll("[data-slot]")) button.onclick = () => {
        const slot = button.dataset.slot;
        charge(cost, T(`mystery gear (${SLOTS[slot][0]})`, `隨機裝備（${SLOTS[slot][1]}）`), now => gamblePrice(now, tier), now => {
          const item = gamble(now, ui.pool(slot, tier), tier, (itemId, quality) => ui.make(itemId, quality, tier));
          if (!item) return;
          last = item; writeStash(now); bought(item);
        }, render);
      };
    },
    close() { last = null; },
  };
}
