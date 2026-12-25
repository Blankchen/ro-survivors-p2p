// 兩位在線玩家面對面交易。沒有伺服器當中間人，所以靠「先寄放、再簽收」避免複製或遺失：
//   1. 雙方看到同一份內容並都按下「交易」。
//   2. 發起的人先把要給的東西移出背包，存進本機的寄放紀錄，公布簽名的「交出」。
//   3. 對方收到後同樣先寄放，再公布自己的「交出」。這一筆是決定點：公布成功才算成交。
//   4. 發起的人看到對方的「交出」就收下。沒等到（對方斷線）則向中繼站查證，確定沒有才拿回東西。
// 任何一步關掉網頁，下次打開都會依寄放紀錄把它做完。這裡不碰畫面，方便單獨測試。
import { TRADE_KIND, DEAL_KIND, clean, MAX_NAME, MAX_TEXT, hasLink } from "./rules.js";
import { ORBS, isOrb, held } from "../content/items/orbs.js";

// 有通貨石的紀錄另外放：同一個瀏覽器還開著舊版分頁時，舊版看不懂通貨石，不能讓它來收尾。
const PENDING = "ro-trade:pending", ORB_PENDING = "ro-trade:pending-orbs";
export const MAX_GEAR = 8, MAX_CARDS = 12, MAX_ORBS = 9999;
export const ASK_SECONDS = 40, SILENT_SECONDS = 35, HEARTBEAT_SECONDS = 6, DEAL_SECONDS = 45, GRACE_SECONDS = 30, MAX_SKEW = 15;
const WRONG_CLOCK = "兩台裝置的時間差太多，請先把時間設成自動校正再交易。";
const ID = /^[0-9a-f]{32}$/;
const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
const whole = (value, max) => Number.isSafeInteger(value) && value >= 0 && value <= max;
const hex = bytes => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, "0")).join("");
const digest = async text => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))).slice(0, 32);
const randomId = () => hex(crypto.getRandomValues(new Uint8Array(16)));

/** 每件裝備固定的編號：第一次交易由原本的 uid 推算，之後跟著裝備走。還原舊存檔再賣一次會得到同一個編號。 */
export const lineOf = async item => ID.test(item.lid) ? item.lid : digest(`gear:${item.uid}:${item.itemId}`);
export const handsOf = item => whole(item?.hands, 1e6) ? item.hands : 0;
export const emptyOffer = () => ({ gear: [], cards: [], ores: [], kafra: 0 });
export const isEmpty = offer => !offer.gear.length && !offer.cards.length && !offer.orbs?.length && !offer.kafra;
/** 對方的版本看得懂的通貨石；舊版不會告訴我們，就是一種都不行。 */
const orbsOf = value => Array.isArray(value) ? Object.keys(ORBS).filter(id => value.includes(id)) : [];

/** 對方傳來的內容：只留看得懂、數量合理的部分；有一項不對就整份不收。 */
export function readOffer(value, stash) {
  if (!isRecord(value) || !Array.isArray(value.gear) || !Array.isArray(value.cards) || value.gear.length > MAX_GEAR || value.cards.length > MAX_CARDS || !whole(value.kafra, 1e12)) return null;
  const gear = [], uids = new Set();
  for (const item of value.gear) {
    const piece = stash.validGear(item);
    if (!piece || uids.has(item.uid)) return null;
    uids.add(item.uid);
    gear.push({ ...piece, uid: item.uid, ...(ID.test(item.lid) ? { lid: item.lid } : {}), ...(handsOf(item) ? { hands: handsOf(item) } : {}) });
  }
  const cards = [], ids = new Set();
  for (const row of value.cards) {
    if (!Array.isArray(row) || !stash.isCard(row[0]) || !whole(row[1], 9999) || !row[1] || ids.has(row[0])) return null;
    ids.add(row[0]);
    cards.push([row[0], row[1]]);
  }
  const orbs = [], kinds = new Set();
  if (value.orbs !== undefined && !Array.isArray(value.orbs)) return null;
  for (const row of value.orbs ?? []) {
    if (!Array.isArray(row) || row.length !== 2 || typeof row[0] !== "string" || !isOrb(row[0]) || !whole(row[1], MAX_ORBS) || !row[1] || kinds.has(row[0])) return null;
    kinds.add(row[0]);
    orbs.push([row[0], row[1]]);
  }
  // 沒有通貨石時不加欄位，內容（與雙方比對的雜湊）才會和舊版一樣。
  return { gear, cards, ores: [], kafra: value.kafra, ...(orbs.length ? { orbs } : {}) };
}

/** 從背包拿出 offer；少任何一樣就回傳 null，原本的不動。 */
export function take(account, offer) {
  const inventory = [...account.inventory], cards = { ...account.cards };
  for (const item of offer.gear) {
    const index = inventory.findIndex(own => own.uid === item.uid);
    if (index < 0) return null;
    inventory.splice(index, 1);
  }
  for (const [id, count] of offer.cards) {
    if (!((cards[id] ?? 0) >= count)) return null;
    cards[id] -= count;
    if (!cards[id]) delete cards[id];
  }
  if (!((account.kafra ?? 0) >= offer.kafra)) return null;
  const materials = { ...account.materials };
  for (const [id, count] of offer.orbs ?? []) {
    const left = held(account, id) - count;
    if (!(left >= 0)) return null;
    if (left) materials[id] = left; else delete materials[id];
  }
  return { ...account, inventory, cards, kafra: (account.kafra ?? 0) - offer.kafra, ...(offer.orbs?.length ? { materials } : {}) };
}
export function give(account, offer) {
  const cards = { ...account.cards }, have = new Set(account.inventory.map(item => item.uid));
  for (const [id, count] of offer.cards) cards[id] = (cards[id] ?? 0) + count;
  const materials = { ...account.materials };
  for (const [id, count] of offer.orbs ?? []) materials[id] = held(account, id) + count;
  return { ...account, inventory: [...account.inventory, ...offer.gear.filter(item => !have.has(item.uid))], cards, kafra: (account.kafra ?? 0) + offer.kafra, ...(offer.orbs?.length ? { materials } : {}) };
}
/** offer 裡的每樣東西目前各有多少。用來判斷中斷前背包到底存好了沒。 */
const holdings = (account, offer) => JSON.stringify([offer.gear.map(item => account.inventory.some(own => own.uid === item.uid)), offer.cards.map(([id]) => account.cards[id] ?? 0),
  (offer.orbs ?? []).map(([id]) => held(account, id)), account.kafra ?? 0]);

/**
 * net：{ send(kind, data, { to, marks, days }) → { event, accepted: Promise<數量> } | null, query(filter) → { events, answered } }
 * stash：{ read, write, validGear, isCard, tradable(item), newUid }
 * ui：{ ask, asked, askEnd, open, theirs, state, chat, done, end }
 */
export function createTrade({ me, net, stash, storage, clock, ui, name, busy = () => "", lock = run => run(), every = setInterval, stopEvery = clearInterval }) {
  let deal = null, asking = null, incoming = null, settling = false;
  const askedAt = new Map();
  const readRecord = key => { try { return JSON.parse(storage.getItem(key)); } catch { return null; } };
  const load = () => readRecord(PENDING) ?? readRecord(ORB_PENDING);
  const slotOf = record => record.give.orbs?.length || record.get.orbs?.length ? ORB_PENDING : PENDING;
  const store = record => storage.setItem(slotOf(record), JSON.stringify(record));
  const drop = record => storage.removeItem(slotOf(record));
  const send = (to, data) => net.send(TRADE_KIND, data, { to });
  const own = item => stash.read().inventory.find(row => row.uid === item.uid);

  const termsOf = (id, first, second) => digest(JSON.stringify([id, first, second]));
  async function refresh() {
    const now = deal;
    if (!now) return;
    const terms = now.leads ? [now.mine, now.theirs] : [now.theirs, now.mine];
    const hash = await termsOf(now.id, ...terms);
    if (deal !== now) return;
    now.hash = hash;
    if (now.lock && now.lock !== hash) { now.lock = null; now.ok = false; }
    show();
    await advance();
  }
  const locked = side => !!side && side === deal.hash;
  function show() {
    const theirs = locked(deal.theirLock);
    ui.state({ lock: locked(deal.lock), ok: deal.ok }, { lock: theirs, ok: theirs && deal.theirOk });
  }
  function tell() {
    if (!deal) return;
    deal.sentAt = clock();
    void send(deal.other, { t: "state", id: deal.id, n: deal.turn, o: deal.mine, lock: deal.lock, ok: deal.ok });
  }
  function end(reason, silent = false) {
    if (!deal) return;
    const { id, other } = deal;
    deal = null;
    if (!silent) void send(other, { t: "cancel", id });
    ui.end(reason);
  }
  function begin(id, other, otherName, leads, listing, orbs) {
    asking = incoming = null;
    askedAt.delete(other); // 談成過的人可以馬上再邀請。
    deal = { id, other, otherName, leads, orbs, mine: emptyOffer(), theirs: emptyOffer(), turn: 1, theirTurn: 0, lock: null, theirLock: null, ok: false, theirOk: false, heard: clock(), sentAt: 0, hash: null, problem: "" };
    ui.open(otherName, listing, leads, orbs);
    void refresh();
    tell();
  }

  /** 同一個人把同一件賣過兩次（還原舊存檔）就擋下來。回傳有問題的裝備。 */
  async function copies(offer, seller) {
    if (!offer.gear.length) return [];
    const lines = await Promise.all(offer.gear.map(lineOf));
    const { events } = await net.query({ kinds: [DEAL_KIND], "#x": lines });
    const sold = [];
    for (const event of events) {
      if (event.pubkey !== seller) continue;
      let data;
      try { data = JSON.parse(event.content); } catch { continue; }
      if (data?.t !== "give" || !ID.test(data.id) || !Array.isArray(data.g)) continue;
      const hit = offer.gear.filter((item, i) => data.g.some(row => row?.[0] === lines[i] && row[1] >= handsOf(item)));
      if (hit.length) sold.push({ id: data.id, hash: data.h, hit });
    }
    if (!sold.length) return [];
    // 只有雙方都簽了才是真的成交；對方斷線而取消的不算。
    const { events: pairs } = await net.query({ kinds: [DEAL_KIND], "#x": sold.map(row => row.id) });
    return sold.filter(row => pairs.some(e => { try { const d = JSON.parse(e.content); return e.pubkey !== seller && d.id === row.id && d.h === row.hash && d.t === "give"; } catch { return false; } }))
      .flatMap(row => row.hit);
  }

  // 收下時換新的 uid，並記下轉手次數。
  async function received(offer) {
    const gear = [];
    for (const item of offer.gear) gear.push({ ...item, uid: stash.newUid(), lid: await lineOf(item), hands: handsOf(item) + 1 });
    return { ...offer, gear };
  }
  async function escrow() {
    const { id, hash, other, otherName, leads } = deal;
    // 雙方比對的是整理過的內容；退回時要還原本的那幾件。
    const mine = deal.mine, back = { ...mine, gear: mine.gear.map(item => own(item) ?? item) }, get = await received(deal.theirs), lines = await Promise.all(mine.gear.map(async item => [await lineOf(item), handsOf(item)]));
    if (!deal || deal.id !== id || deal.hash !== hash || load()) return null;
    const account = stash.read(), rest = take(account, mine);
    if (!rest || mine.gear.some(item => !stash.tradable(own(item) ?? {}))) { end("你已經沒有這些東西，交易取消。"); return null; }
    const record = { id, hash, other, otherName, leads, give: back, get, lines, until: Math.floor(clock()) + DEAL_SECONDS, event: null, sent: false, fresh: holdings(account, back) };
    store(record);
    if (!stash.write(rest)) { drop(record); end("這台裝置存不下進度，交易取消。"); return null; }
    delete record.fresh;
    store(record);
    return record;
  }
  const publish = record => net.send(DEAL_KIND, { t: "give", id: record.id, h: record.hash, g: record.lines, until: record.until },
    { to: record.other, marks: [record.id, ...record.lines.map(row => row[0])], days: 60, event: record.event });

  // 雙方都按了「交易」：發起的人先交出，對方看到後才交出。
  async function advance(first = deal?.first) {
    if (!deal || deal.working || !deal.ok || !locked(deal.lock) || !locked(deal.theirLock)) return;
    if (deal.leads ? !deal.theirOk : !first || first.h !== deal.hash || clock() > first.until - 10) return;
    const now = deal;
    now.working = true;
    const record = await lock(escrow);
    now.working = false;
    if (!record) return;
    if (!record.leads) { record.until = Math.min(record.until, first.until); store(record); }
    deal = null;
    ui.waiting?.();
    const sent = await publish(record);
    if (sent && load()?.id === record.id) { record.event = sent.event; store(record); }
    if (sent && await sent.accepted > 0 && !record.leads) await settle(true);
    void settle();
  }

  async function finish(record, done) {
    const offer = done ? record.get : record.give, now = stash.read();
    // after 相同：上次已經存進背包，只是還沒清掉紀錄就中斷了，不能再給一次。
    if (record.after !== holdings(now, offer)) {
      const next = give(now, offer);
      store({ ...record, after: holdings(next, offer) });
      if (!stash.write(next)) return store({ ...record, after: undefined }); // 下次再試，紀錄還在。
    }
    drop(record);
    ui.done(done, record);
  }
  /** 依寄放紀錄把交易做完。published：確定自己的「交出」已經公布。 */
  function settle(published = false, reply = null) {
    if (settling && !published && !reply) return Promise.resolve();
    settling = true;
    return Promise.resolve(lock(async () => {
      const record = load();
      if (!record) return;
      if (record.fresh) {
        // 剛寫下紀錄就中斷：東西還在背包裡，也還沒交出，直接作廢。
        if (record.fresh === holdings(stash.read(), record.give)) { drop(record); ui.done(false, record); return; }
        delete record.fresh;
        store(record);
      }
      if (published || reply?.id === record.id && reply.h === record.hash) return finish(record, true);
      const { events, answered } = await net.query({ kinds: [DEAL_KIND], "#x": [record.id] });
      const decisive = record.leads ? record.other : me;
      const found = events.some(event => {
        if (event.pubkey !== decisive || event.created_at > record.until + 5) return false;
        try { const data = JSON.parse(event.content); return data.t === "give" && data.id === record.id && data.h === record.hash; } catch { return false; }
      });
      if (load()?.id !== record.id) return;
      if (found) return finish(record, true);
      if (clock() < record.until) { if (!record.leads || !record.event) await publish(record); return; }
      // 至少兩個中繼站都說沒有，才當作沒成交。
      if (clock() > record.until + GRACE_SECONDS && answered >= net.quorum) return finish(record, false);
    })).catch(error => console.warn("[trade]", error)).finally(() => { settling = false; });
  }

  function receive(event) {
    let data;
    try { data = JSON.parse(event.content); } catch { return; }
    if (!isRecord(data) || !ID.test(data.id)) return;
    const from = event.pubkey, now = clock();
    if (event.kind === DEAL_KIND) {
      if (data.t !== "give") return;
      const record = load();
      if (record?.id === data.id && record.leads && record.other === from && event.created_at <= record.until + 5) return void settle(false, data);
      if (deal?.id === data.id && deal.other === from && !deal.leads && whole(data.until, 1e11)) { deal.first = { h: data.h, until: Math.min(data.until, event.created_at + DEAL_SECONDS + 5) }; void advance(); }
      return;
    }
    if (event.kind !== TRADE_KIND || event.created_at < now - 60) return;
    if (data.t === "ask") {
      if (askedAt.get(from) > now - 5) return void send(from, { t: "no", id: data.id, why: "請過幾秒再邀請對方。" });
      askedAt.set(from, now);
      if (askedAt.size > 300) askedAt.delete(askedAt.keys().next().value);
      const reason = deal || incoming || asking || load() ? "對方正在和別人交易。" : Math.abs(event.created_at - now) > MAX_SKEW ? WRONG_CLOCK : busy();
      if (reason) return void send(from, { t: "no", id: data.id, why: reason });
      incoming = { id: data.id, from, name: clean(data.n, MAX_NAME) || "冒險者", at: now, orbs: orbsOf(data.orbs), listing: typeof data.want === "string" ? data.want.slice(0, 96) : "" };
      if (hasLink(incoming.name)) incoming.name = "冒險者";
      ui.asked(incoming);
    } else if (asking?.id === data.id && asking.to === from) {
      // 簽收有期限，兩邊時間對不上就可能一邊成交、一邊退回。
      if (data.t === "yes" && Math.abs(event.created_at - now) > MAX_SKEW) { asking = null; void send(from, { t: "cancel", id: data.id }); ui.askEnd(WRONG_CLOCK); }
      else if (data.t === "yes") begin(data.id, from, asking.name, true, "", orbsOf(data.orbs));
      else if (data.t === "no") { asking = null; ui.askEnd(clean(data.why, 40) || "對方現在不想交易。"); }
    } else if (incoming?.id === data.id && incoming.from === from && data.t === "cancel") { incoming = null; ui.askEnd("對方取消了交易邀請。"); }
    else if (deal?.id === data.id && deal.other === from) {
      deal.heard = now;
      if (data.t === "cancel") end("對方取消了交易。", true);
      else if (data.t === "chat") {
        const text = clean(data.text, MAX_TEXT);
        if (text && !(deal.chatAt > now - .5)) { deal.chatAt = now; ui.chat(deal.otherName, text, false); }
      } else if (data.t === "state" && whole(data.n, 1e6) && data.n >= deal.theirTurn) {
        const changed = data.n > deal.theirTurn;
        if (changed) {
          const offer = readOffer(data.o, stash);
          if (!offer) return end("對方的東西和你的遊戲版本不合，交易取消。");
          deal.theirTurn = data.n;
          deal.theirs = offer;
          deal.problem = offer.gear.length ? "checking" : "";
          ui.theirs(offer);
          const check = deal, turn = data.n;
          void copies(offer, from).then(list => {
            if (deal !== check || check.theirTurn !== turn) return;
            if (!list.length) { check.problem = ""; return; }
            check.problem = "copy";
            check.lock = null; check.ok = false; check.turn++;
            tell(); show();
            ui.copy(list);
          }).catch(() => { if (deal === check && check.theirTurn === turn) check.problem = ""; });
        }
        deal.theirLock = typeof data.lock === "string" ? data.lock : null;
        deal.theirOk = data.ok === true;
        void refresh();
      }
    }
  }

  function tick() {
    const now = clock();
    if (asking && now - asking.at > ASK_SECONDS) { asking = null; ui.askEnd("對方沒有回應。"); }
    if (incoming && now - incoming.at > ASK_SECONDS) { incoming = null; ui.askEnd(""); }
    if (deal && !deal.working && now - deal.heard > SILENT_SECONDS) end("對方斷線，交易取消。");
    if (deal && now - deal.sentAt > HEARTBEAT_SECONDS) tell();
    if (load()) void settle();
  }
  const timer = every(tick, 3000);

  return {
    receive, tick,
    get active() { return !!deal; },
    get pending() { return !!load(); },
    /** 邀請對方交易。want：對方出售中的物品編號。 */
    ask(to, otherName, want = "") {
      if (load()) return "上一筆交易還在確認，請稍等一下。";
      if (deal || asking || incoming) return "你正在交易中。";
      const mine = busy();
      if (mine) return mine;
      asking = { id: randomId(), to, name: otherName, at: clock() };
      void send(to, { t: "ask", id: asking.id, n: name(), want, orbs: Object.keys(ORBS) });
      return "";
    },
    stopAsking() { if (asking) { void send(asking.to, { t: "cancel", id: asking.id }); asking = null; } },
    answer(yes) {
      if (!incoming) return;
      const { id, from, name: otherName, listing, orbs } = incoming;
      incoming = null;
      const reason = yes ? busy() : "";
      if (!yes || reason) return void send(from, { t: "no", id, why: reason });
      void send(from, { t: "yes", id, orbs: Object.keys(ORBS) });
      begin(id, from, otherName, false, listing, orbs);
    },
    offer(mine) {
      if (!deal || deal.working) return;
      const next = readOffer({ gear: mine.gear.map(item => own(item) ?? item), cards: mine.cards, orbs: mine.orbs, kafra: mine.kafra }, stash);
      if (!next || next.orbs?.some(([id]) => !deal.orbs.includes(id))) return false;
      deal.mine = next;
      deal.turn++; deal.lock = null; deal.ok = false;
      void refresh().then(tell);
      return true;
    },
    lock() {
      if (!deal?.hash) return "";
      if (deal.problem) return deal.problem === "copy" ? "對方的裝備已經賣給別人過，不能成交。" : "正在確認對方裝備的轉手紀錄，請再按一次。";
      deal.lock = deal.hash;
      tell(); show();
      return "";
    },
    confirm() {
      if (!deal || deal.ok || !locked(deal.lock) || !locked(deal.theirLock) || isEmpty(deal.mine) && isEmpty(deal.theirs)) return;
      deal.ok = true;
      tell(); show();
      void advance();
    },
    say(text) { text = clean(text, MAX_TEXT); if (deal && text) { void send(deal.other, { t: "chat", id: deal.id, text }); ui.chat(name(), text, true); } },
    cancel(reason = "已取消交易。") { end(reason); },
    destroy() { stopEvery(timer); if (deal) end(""); },
  };
}
