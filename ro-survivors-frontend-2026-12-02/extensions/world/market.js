// 交易分頁：出售清單、邀請、以及把遊戲內建的交易視窗接到 trade.js。
import { createTrade, readOffer } from "./trade.js";
import { MAX_SELLING, MAX_PRICE, tagOf } from "./rules.js";
import { gearPiece } from "../content/import/foreign.js";
import { ORBS, held } from "../content/items/orbs.js";

const SELL = "sell", LOG = "ro-trade:log", MAX_LOG = 20, MAX_AFFIXES = 8;
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const money = n => Number(n).toLocaleString("zh-TW");

/** 別人傳來的裝備：格式、數值都要是這一版做得出來的。 */
export function createGearCheck(game) {
  let rules, limits;
  // 同一詞綴的數值由階級決定，抽樣最高階就知道上限；留三倍餘裕給活動裝備。
  function limitOf({ stat }) {
    if (!limits) {
      limits = new Map();
      for (let i = 0; i < 400; i++) for (const { stat, value } of game.rollAffixes(rules.maxQuality, rules.maxTier))
        limits.set(stat, Math.max(limits.get(stat) ?? 0, value));
    }
    return 3 * (limits.get(stat) ?? Math.max(...limits.values()));
  }
  return item => {
    try {
      rules ??= game.rules();
      if (!item || !Number.isSafeInteger(item.itemId) || !Object.hasOwn(rules.gear, item.itemId) || rules.gear[item.itemId].starter || item.jewels?.some?.(Boolean)) return null;
      const read = gearPiece(item, rules);
      if (!read || read.owner || read.extra.length) return null;
      const { uid, ...piece } = read.piece, affixes = piece.affixes ?? [];
      if (affixes.length > MAX_AFFIXES || affixes.some(a => a.stat.length > 40 || !(a.value >= 0) || a.value > limitOf(a) || a.skill !== undefined && !/^[\w.:-]{1,60}$/.test(a.skill))) return null;
      return game.knownAffixes(affixes) ? piece : null;
    } catch { return null; }
  };
}

/** view：{ me, clock, net(), store, place(), question(text, options), toast(text), leave(), draw(), beacon() } */
export function createMarket({ game, box, view, cleanText }) {
  const validGear = createGearCheck(game), isCard = game.isCard;
  const worn = () => game.equipped();
  const free = (item, equipped = worn()) => !!item?.uid && !item.owner && !equipped.has(item.uid) && !!validGear(item);
  const stash = { read: game.read, write: game.write, validGear, isCard, tradable: item => free(item), newUid: game.newUid };
  const label = (name, key) => `${cleanText(name)}#${tagOf(key)}`;
  let win = null, buying = null, picking = false, picked = null, asked = false, partner = "";

  const account = () => {
    const all = game.read(), equipped = worn();
    return { ...all, inventory: all.inventory.filter(item => free(item, equipped)), materials: Object.fromEntries(Object.keys(ORBS).filter(id => held(all, id)).map(id => [id, held(all, id)])) };
  };
  const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
  const history = () => { const rows = read(LOG, []); return Array.isArray(rows) ? rows : []; };

  // ── 我要賣的東西：只存編號與價格，公布時才查背包，賣掉或裝上身就自動下架。
  const listed = () => { try { const rows = JSON.parse(view.store.get(SELL) ?? "[]"); return Array.isArray(rows) ? rows : []; } catch { return []; } };
  function selling() {
    const bag = account();
    return listed().flatMap(({ uid, price }) => {
      const card = /^c(\d+)$/.exec(uid)?.[1], item = !card && bag.inventory.find(row => row.uid === uid);
      if (card ? !(bag.cards[card] > 0) : !item) return [];
      return [card ? { uid, price, card: Number(card) } : { uid, price, item }];
    }).slice(0, MAX_SELLING);
  }
  function sell(rows) { view.store.set(SELL, JSON.stringify(rows.map(({ uid, price }) => ({ uid, price })))); view.beacon(); draw(); }
  const publicRows = () => selling().map(row => row.item ? { uid: row.uid, price: row.price, item: { ...validGear(row.item), uid: row.uid, ...(row.item.hands ? { hands: row.item.hands } : {}) } } : row);

  const trade = createTrade({
    me: view.me, clock: view.clock, stash, storage: localStorage, name: () => view.place().name || "冒險者", busy,
    lock: run => navigator.locks ? navigator.locks.request("ro-trade", run) : run(),
    net: {
      get quorum() { return view.net()?.quorum ?? 2; },
      send: (...args) => view.net()?.send(...args) ?? Promise.resolve(null),
      query: (...args) => view.net()?.query(...args) ?? Promise.resolve({ events: [], answered: 0 }),
    },
    ui: {
      asked({ from, name, listing }) {
        const row = selling().find(row => row.uid === listing);
        asked = true;
        view.question(`${label(name, from)} 想和你交易${row ? `，要買「${nameOf(row)}」（開價 ${money(row.price)} 點）` : ""}。`,
          { yes: "開始交易", no: "拒絕", run: () => { asked = false; trade.answer(true); }, refuse: () => { asked = false; trade.answer(false); } });
      },
      askEnd(text) { asked = false; view.closeQuestion(); if (text) view.toast(text); },
      open(name, listing, leads, orbs) {
        asked = false;
        view.closeQuestion(); view.leave();
        partner = cleanText(name);
        const row = leads ? buying : selling().find(row => row.uid === listing);
        buying = null;
        win = game.window(partner, { account, missing, orbs }, {
          offer(mine) { if (trade.offer(mine) === false) win?.setNote("這樣東西不能交易。"); },
          lock() { const problem = trade.lock(); if (problem) win.setNote(problem); },
          confirm: () => trade.confirm(), cancel: () => trade.cancel(), chat: text => trade.say(text),
        });
        // 從出售清單來的：先幫雙方放好東西與開價，仍可再改。
        if (!row) return;
        win.change(() => {
          if (leads) document.getElementById("tr-kafra").value = String(win.mine.kafra = Math.min(row.price, account().kafra));
          else if (row.card) win.mine.cards.push([row.card, 1]);
          else win.mine.gear.push(row.item);
        });
        if (leads && account().kafra < row.price) win.setNote(`你的卡普拉點數不夠開價 ${money(row.price)} 點，可以和對方商量。`);
      },
      theirs: offer => win?.theirOffer(offer, []),
      state: (me, them) => win?.state(me, them, 1, 1),
      chat: (name, text, self) => win?.chat(cleanText(name), cleanText(text), self),
      copy: list => win?.setNote(`對方的「${list.map(game.gearName).join("、")}」已經賣給別人過，可能是還原舊存檔的複製品，不能成交。`),
      waiting() { shut(); view.toast("交易處理中，請先不要關閉遊戲…"); draw(); },
      done(done, record) {
        const gave = game.summary(record.give), got = game.summary(record.get), who = cleanText(record.otherName);
        try { localStorage.setItem(LOG, JSON.stringify([{ at: Math.floor(view.clock()), who, gave, got, done }, ...history()].slice(0, MAX_LOG))); } catch { /* 沒有紀錄不影響交易。 */ }
        view.toast(done ? `和 ${who} 交易完成。給出：${gave}。得到：${got}。` : `${who} 沒有完成交易，東西已經退回背包。`);
        sell(selling()); // 賣掉的從清單拿掉，並通知其他人。
      },
      end(reason) { shut(); if (reason) view.toast(reason); draw(); },
    },
  });
  function shut() { win?.close(); win = null; }
  function busy() {
    if (view.place().at === "battle") return "戰鬥結束後才能交易。";
    if (!document.getElementById("splash")?.matches(".hidden")) return "還沒進入遊戲，到角色列表或廣場才能交易。";
    return asked || win ? "正在忙，請稍後再試。" : "";
  }
  function missing(offer) {
    const bag = account(), list = offer.gear.filter(item => !bag.inventory.some(own => own.uid === item.uid)).map(game.gearName);
    for (const [id, count] of offer.cards) if (!((bag.cards[id] ?? 0) >= count)) list.push(game.cardName(id));
    for (const [id, count] of offer.orbs ?? []) if (held(bag, id) < count) list.push(game.orbName(id));
    if (bag.kafra < offer.kafra) list.push("卡普拉點數");
    return list;
  }

  function ask(key, name, row = null) {
    const problem = view.net() ? trade.ask(key, name, row?.uid ?? "") : "目前沒有連線。";
    if (problem) return view.note(problem);
    buying = row;
    view.question(`等待 ${label(name, key)} 回應…`, { no: "取消", refuse: () => trade.stopAsking() });
  }

  // ── 畫面
  const nameOf = row => row.card ? game.cardName(row.card) : game.gearName(row.item);
  function goods(row, ...side) {
    const icon = el("img", { src: row.card ? game.cardIcon : game.gearIcon(row.item.itemId), alt: "" });
    const detail = el("div", { className: "sale-detail", hidden: true });
    const show = el("button", { type: "button", className: "goods", title: "看詳細" }, icon, el("span", {}, el("b", { textContent: nameOf(row) }), el("small", { textContent: row.about })));
    show.setAttribute("aria-expanded", "false");
    show.onclick = () => {
      detail.hidden = !detail.hidden;
      show.setAttribute("aria-expanded", String(!detail.hidden));
      // 內容由遊戲自己的資料表產生，物品已檢查過。
      if (!detail.firstChild) detail.innerHTML = row.card ? game.cardTip(row.card) : game.gearTip(row.item);
    };
    return el("div", { className: "sale" }, el("div", { className: "row" }, show, ...side), detail);
  }
  const small = (text, run, extra = {}) => el("button", { type: "button", className: "ro-btn small", textContent: text, onclick: run, ...extra });
  const empty = text => el("p", { className: "empty", textContent: text });

  function picker() {
    const taken = new Set(listed().map(row => row.uid)), bag = account();
    const rows = [...bag.inventory.map(item => ({ uid: item.uid, item })), ...Object.keys(bag.cards).filter(id => bag.cards[id] > 0 && isCard(Number(id))).map(id => ({ uid: "c" + id, card: Number(id) }))].filter(row => !taken.has(row.uid));
    const choose = el("select", { id: "world-sell-item", ariaLabel: "要賣的東西" }, el("option", { value: "", textContent: rows.length ? "選擇要賣的東西" : "沒有可以賣的東西" }),
      ...rows.map(row => el("option", { value: row.uid, textContent: nameOf(row) + (row.card ? `（有 ${bag.cards[row.card]} 張）` : "") })));
    const price = el("input", { id: "world-sell-price", type: "number", min: "0", max: String(MAX_PRICE), step: "1", inputMode: "numeric", placeholder: "開價（卡普拉點數）", ariaLabel: "開價" });
    if (picked) { choose.value = picked.uid; price.value = picked.price; }
    const keep = () => { picked = { uid: choose.value, price: price.value }; };
    choose.onchange = price.oninput = keep;
    const form = el("form", { id: "world-sell" }, choose, price, el("div", {}, small("取消", () => { picking = false; picked = null; draw(); }), el("button", { className: "ro-btn small primary", textContent: "上架" })));
    form.onsubmit = event => {
      event.preventDefault();
      const value = Number(price.value);
      if (!choose.value) return view.note("請先選擇要賣的東西。");
      if (price.value === "" || !Number.isSafeInteger(value) || value < 0 || value > MAX_PRICE) return view.note("請輸入 0 以上的整數價格。");
      view.note(""); picking = false; picked = null;
      sell([...selling(), { uid: choose.value, price: value }]);
    };
    return form;
  }

  let drawn = "";
  function draw() {
    if (box.hidden) { drawn = ""; return; }
    const mine = selling(), others = view.selling().flatMap(row => {
      if (row.key === view.me) return [];
      if (row.card !== undefined) return isCard(row.card) ? [{ uid: row.uid, price: row.price, key: row.key, name: row.name, card: row.card }] : [];
      const offer = readOffer({ gear: [{ ...row.item, uid: row.uid }], cards: [], kafra: 0 }, stash);
      return offer ? [{ uid: row.uid, price: row.price, key: row.key, name: row.name, item: offer.gear[0] }] : [];
    });
    const rows = history(), state = JSON.stringify([mine, others, rows, picking, trade.pending, view.place().at]);
    // 內容沒變就不重畫，免得打字或看詳細時被打斷。
    if (state === drawn) return;
    drawn = state;
    const nodes = [];
    if (trade.pending) nodes.push(el("p", { className: "pending", textContent: "上一筆交易正在向中繼站確認。東西先寄放著，確認後會自動收下或退回。" }));
    nodes.push(el("h4", { textContent: `我要賣（${mine.length}/${MAX_SELLING}）` }));
    for (const row of mine) nodes.push(goods({ ...row, about: `開價 ${money(row.price)} 點` }, small("下架", () => sell(selling().filter(own => own.uid !== row.uid)))));
    if (picking) nodes.push(picker());
    else if (mine.length < MAX_SELLING) nodes.push(small("＋ 上架東西", () => { picking = true; draw(); box.querySelector("select")?.focus(); }, { id: "world-sell-add" }));
    nodes.push(el("h4", { textContent: "在線玩家出售中" }));
    for (const row of others) {
      const buy = small("交易", () => ask(row.key, row.name, row));
      buy.dataset.buy = row.uid;
      buy.setAttribute("aria-label", `向 ${label(row.name, row.key)} 買 ${nameOf(row)}`);
      nodes.push(goods({ ...row, about: `${money(row.price)} 點・${label(row.name, row.key)}` }, buy));
    }
    if (!others.length) nodes.push(empty("目前沒有人在賣東西。也可以在聊天點對方的名字，直接邀請交易。"));
    if (rows.length) nodes.push(el("details", {}, el("summary", { textContent: `我的交易紀錄（${rows.length}）` }), ...rows.map(row => el("p", {
      textContent: `${new Date(row.at * 1000).toLocaleString("zh-TW", { dateStyle: "short", timeStyle: "short" })}　${row.who}：${row.done ? `給出 ${row.gave}，得到 ${row.got}` : "沒有成交，已退回"}` }))));
    const top = box.scrollTop;
    box.replaceChildren(...nodes);
    box.scrollTop = top;
  }

  return {
    ask, draw, publicRows, receive: trade.receive, destroy: trade.destroy,
    moved() { const reason = view.place().at === "battle"; if (reason && trade.active) trade.cancel("開始戰鬥，交易取消。"); draw(); },
    get active() { return trade.active; },
    get pending() { return trade.pending; },
  };
}
