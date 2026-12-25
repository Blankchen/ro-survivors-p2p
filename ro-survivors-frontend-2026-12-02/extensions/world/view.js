import config from "./config.js";
import { connect, loadKey, publicKeyOf } from "./relays.js";
import { runningVersion, sameVersion } from "../mesh/version.js";
import { createWorld, createSendGate, clean, tagOf, CHAT_KIND, LIVE_KIND, MAX_TEXT, MAX_TITLE, MAX_NAME, BEACON_SECONDS, CODE, hasLink, TRADE_KIND, DEAL_KIND } from "./rules.js";
import { createMarket } from "./market.js";

const store = { get(key) { try { return localStorage.getItem("ro-world:" + key); } catch { return null; } },
  set(key, value) { try { value == null ? localStorage.removeItem("ro-world:" + key) : localStorage.setItem("ro-world:" + key, value); } catch { /* This visit only. */ } } };
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const clockText = at => new Date(at * 1000).toLocaleTimeString("zh-TW", { hour: "2-digit", minute: "2-digit", hour12: false });

// 手機時間不準時中繼站會拒收，所以用網站回應的時間校正。
async function clockOffset() {
  try {
    const response = await fetch(new URL("../../sw.js", import.meta.url), { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(8000) });
    const at = Date.parse(response.headers.get("date"));
    const offset = Number.isFinite(at) ? at / 1000 + (Number(response.headers.get("age")) || 0) - Date.now() / 1000 : 0;
    return Math.abs(offset) > 5 ? offset : 0;
  } catch { return 0; }
}

export function createWorldView({ rooms, stageName = () => null, cleanText, place, trade }) {
  let offset = 0, net = null, disposed = false, version = "", tab = "chat", opened = false, unread = 0;
  let online = 0, lastBeacon = -Infinity, beaconTimer, soon, ask = null, market = null, toastTimer;
  let blocked = [];
  try { blocked = JSON.parse(store.get("blocked") ?? "[]").filter(key => /^[0-9a-f]{64}$/.test(key)); } catch { /* Start empty. */ }
  let storage;
  try { storage = localStorage; } catch { /* Private mode. */ }
  const key = loadKey(storage), me = publicKeyOf(key);
  const clock = () => Date.now() / 1000 + offset;
  const blockedSet = new Set(blocked), world = createWorld({ me, blocked: blockedSet, now: clock }), gate = createSendGate();
  let seenAt = Number(store.get("seen")) || 0;

  const css = el("link", { rel: "stylesheet", href: new URL("./world.css", import.meta.url).href });
  document.head.append(css);
  // Fixed, local markup. Names, messages and titles are only ever set as text.
  const button = el("button", { type: "button", id: "world-button" });
  button.innerHTML = '<span aria-hidden="true">💬</span><b hidden></b>';
  const panel = el("section", { id: "world-panel", lang: "zh-Hant", hidden: true });
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "世界聊天與公開房間");
  panel.innerHTML = `<header class="ro-title"><strong>世界頻道</strong><span id="world-status" role="status"></span><button type="button" id="world-close" aria-label="關閉">×</button></header>
    <nav role="tablist"><button type="button" role="tab" data-tab="chat">聊天</button><button type="button" role="tab" data-tab="rooms">公開房間</button><button type="button" role="tab" data-tab="market">交易</button></nav>
    <div id="world-chat"><div id="world-log" role="log" aria-live="polite"></div>
      <form id="world-form"><input id="world-input" maxlength="${MAX_TEXT}" autocomplete="off" enterkeyhint="send" aria-label="世界聊天訊息" placeholder="所有玩家都看得到…"><button class="ro-btn small primary">送出</button></form></div>
    <div id="world-rooms"><div id="world-list"></div>
      <form id="world-open"><input id="world-title" maxlength="${MAX_TITLE}" autocomplete="off" aria-label="房間說明" placeholder="想打什麼？（可不填）"><button class="ro-btn small primary">開公開房間</button></form><button type="button" class="ro-btn small" id="world-code">輸入朋友的房號／目前房間</button></div>
    <div id="world-market"></div>
    <div id="world-ask" role="alertdialog" hidden><p></p><div><button type="button" class="ro-btn small" data-no>取消</button><button type="button" class="ro-btn small" data-more></button><button type="button" class="ro-btn small" data-play></button><button type="button" class="ro-btn small primary" data-yes></button></div></div>
    <p id="world-note" role="status"></p>
    <label id="world-auto"><input type="checkbox"> 打開遊戲時自動連上世界頻道</label>`;
  const toastBox = el("button", { type: "button", id: "world-toast", hidden: true });
  toastBox.setAttribute("role", "status");
  toastBox.onclick = () => { toastBox.hidden = true; };
  document.body.append(button, panel, toastBox);
  const get = id => panel.querySelector("#world-" + id);
  const note = text => { get("note").textContent = text; };
  function toast(text) {
    clearTimeout(toastTimer);
    toastBox.textContent = text; toastBox.hidden = false;
    toastTimer = setTimeout(() => { toastBox.hidden = true; }, 9000);
  }

  function status() {
    get("status").textContent = !net ? "未連線" : online ? `約 ${world.online} 人在線` : "連線中…";
    const badge = button.querySelector("b");
    badge.hidden = !unread;
    badge.textContent = unread > 99 ? "99+" : String(unread);
    button.setAttribute("aria-label", unread ? `世界頻道，${unread} 則未讀` : "世界頻道");
    get("input").disabled = !online;
  }
  const show = name => `${cleanText(name)}`;
  function line(message) {
    const row = el("p", { className: message.key === me ? "mine" : "" });
    const who = el("button", { type: "button", className: "who", textContent: show(message.name) }, el("small", { textContent: "#" + tagOf(message.key) }));
    if (message.key !== me) who.onclick = () => {
      const person = `${show(message.name)}#${tagOf(message.key)}`, block = () => {
        world.block(message.key);
        store.set("blocked", JSON.stringify([...blockedSet].slice(-300)));
        draw();
      };
      if (!market) return question(`封鎖 ${person}？之後不再顯示這個人的訊息與房間。`, "封鎖", block);
      question(`要對 ${person} 做什麼？封鎖後不再顯示這個人的訊息、房間與出售。`, "邀請交易", () => market.ask(message.key, message.name), { more: "封鎖", other: block, play: "一起打", together: () => invite(message.key, person) });
    };
    row.append(el("time", { textContent: clockText(message.at) }), who, " " + cleanText(message.text));
    return row;
  }
  function drawChat() {
    const log = get("log"), bottom = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
    log.replaceChildren(...world.lines.map(line));
    if (!world.lines.length) log.append(el("p", { className: "empty", textContent: online ? "還沒有人說話，先打聲招呼吧！" : "正在連上世界頻道…" }));
    if (bottom) log.scrollTop = log.scrollHeight;
  }
  function drawRooms() {
    const mine = rooms.shared?.code, list = world.rooms().sort((a, b) => !!b.map - !!a.map);
    get("list").replaceChildren(...list.map(room => {
      const old = !sameVersion(version, room.version), own = room.code === mine, full = room.size >= 8 && !own;
      const stage = room.map && stageName(room.map.stage), open = stage && room.map.size < 3;
      const join = el("button", { type: "button", className: "ro-btn small", disabled: old || full || own && !open || place.at === "battle",
        textContent: old ? "版本不同" : full ? "已滿" : open ? "進入地圖" : own ? "已在房內" : "加入" });
      join.dataset.code = room.code;
      join.onclick = () => question(`${rooms.busy && !own ? "會離開目前的房間。" : ""}加入後，房裡的人可能看得到你的 IP 位址。要加入嗎？`, "加入", () => enter({ code: room.code, title: room.title, map: !!open }));
      return el("div", { className: "room" }, el("span", {}, el("b", { textContent: cleanText(room.title) || "一起玩" }),
        el("small", { textContent: `${show(room.name)}#${tagOf(room.key)}・${room.size}/8 人${stage ? `・🌀 ${stage}（${room.map.size}/3）` : ""}` })), join);
    }));
    if (!list.length) get("list").append(el("p", { className: "empty", textContent: "目前沒有公開房間，開一間讓大家加入吧！" }));
    if (place.at === "battle") get("list").prepend(el("p", { className: "empty", textContent: "戰鬥結束後就能加入房間。" }));
    get("open").hidden = !!rooms.busy || place.at === "battle";
    get("code").hidden = place.at === "battle";
  }
  function draw() {
    for (const node of panel.querySelectorAll("[data-tab]")) node.setAttribute("aria-selected", String(node.dataset.tab === tab));
    get("chat").hidden = tab !== "chat";
    get("rooms").hidden = tab !== "rooms";
    get("market").hidden = tab !== "market" || !opened;
    if (opened) { if (tab === "chat") drawChat(); else if (tab === "rooms") drawRooms(); }
    market?.draw();
    const count = world.rooms().length;
    panel.querySelector('[data-tab="rooms"]').textContent = count ? `公開房間（${count}）` : "公開房間";
    status();
  }
  let frame = 0;
  const redraw = () => { frame ||= setTimeout(() => { frame = 0; if (!disposed) draw(); }, 80); };
  function question(text, yes, run, { no = "取消", refuse, more = "", other, play = "", together } = {}) {
    if (ask) answer("no");
    ask = { yes: run, no: refuse, more: other, play: together };
    for (const [name, label] of [["no", no], ["more", more], ["play", play], ["yes", yes]]) {
      const choice = get("ask").querySelector(`[data-${name}]`);
      choice.textContent = label; choice.hidden = !label;
    }
    get("ask").querySelector("p").textContent = text;
    get("ask").hidden = false;
    get("ask").querySelector(yes ? "[data-yes]" : "[data-no]").focus();
  }
  const answer = choice => { const run = ask?.[choice]; ask = null; get("ask").hidden = true; run?.(); };

  // 每分鐘報到一次；擔任主機的人順便公布公開房間。
  function beacon(extra = {}) {
    if (!net || !online || document.hidden && !rooms.shared) return;
    lastBeacon = clock();
    const shared = rooms.shared;
    const sell = market?.publicRows() ?? [];
    void net.send(LIVE_KIND, { n: place.name || "", ...extra, ...(sell.length ? { sell } : {}),
      ...(shared?.isLead ? { room: { code: shared.code, size: shared.size, title: shared.title, version, map: shared.maps.find(m => m.size < 3) ?? shared.maps[0] } } : {}) });
  }
  function beaconSoon(delay) {
    clearTimeout(soon);
    soon = setTimeout(beacon, delay);
  }
  function received(event) {
    let hi = false;
    if (event.kind === TRADE_KIND || event.kind === DEAL_KIND) {
      if (event.pubkey !== me && event.tags.some(tag => tag[0] === "p" && tag[1] === me)) if (!invited(event)) market?.receive(event);
      return;
    }
    if (event.kind === LIVE_KIND && event.pubkey !== me) try { hi = JSON.parse(event.content)?.hi === true; } catch { /* Ignored below. */ }
    const change = world.add(event);
    if (!change) return;
    // 有新人進來：散開時間回報，讓對方很快看到人數與房間。
    if (hi) beaconSoon(Math.max(300, (lastBeacon + 15 - clock()) * 1000) + Math.random() * 4000);
    if (change === "line" && event.pubkey !== me && event.created_at > seenAt && !(opened && tab === "chat")) unread++;
    if (change === "line" && opened && tab === "chat") markSeen();
    redraw();
  }
  const markSeen = () => { unread = 0; seenAt = Math.max(seenAt, world.lines.at(-1)?.at ?? 0); store.set("seen", String(seenAt)); };

  async function start() {
    if (net || disposed) return;
    // 本機開發與自動測試不連公開中繼站；加上 ?world=1 才連。
    const local = /^(127\.0\.0\.1|localhost)$/.test(location.hostname) && !new URLSearchParams(location.search).has("world");
    const urls = config.relays.filter(url => !local || url.startsWith("ws://127.0.0.1"));
    if (!urls.length || !globalThis.WebSocket || !crypto.subtle) return;
    const [value, build] = await Promise.all([clockOffset(), runningVersion()]);
    if (disposed || net) return;
    offset = value; version = build;
    let greeted = false;
    net = connect({ urls, topic: config.topic, key, clock, onEvent: received, skip: id => blockedSet.has(id),
      onStatus(count) {
        const first = !online && count;
        online = count;
        if (first) setTimeout(() => { beacon(greeted ? {} : { hi: true }); greeted = true; }, 400);
        redraw();
      } });
    beaconTimer = setInterval(() => { beacon(); redraw(); }, BEACON_SECONDS * 1000);
    redraw();
  }
  function stop() {
    if (!net) return;
    clearInterval(beaconTimer);
    net.close(); net = null; online = 0;
    redraw();
  }

  // ── 邀人進房間：直接傳給對方，不會出現在聊天裡。
  const invitedAt = new Map();
  async function invite(to, person) {
    const { shared } = rooms;
    if (!shared) return note("你還沒有公開房間。先在廣場按「開地圖邀人」，或開一間公開房間，再邀請對方。");
    const sent = await net?.send(TRADE_KIND, { t: "invite", n: place.name || "", code: shared.code, title: shared.title, version, map: shared.maps.find(m => m.size < 3) }, { to });
    note(sent ? `已邀請 ${person}。` : "目前沒有連線，邀請沒有送出。");
  }
  function invited(event) {
    let data;
    try { data = JSON.parse(event.content); } catch { return false; }
    if (data?.t !== "invite") return false;
    const now = clock(), key = event.pubkey;
    if (!CODE.test(data.code) || event.created_at < now - 60 || invitedAt.get(key) > now - 10) return true;
    invitedAt.set(key, now);
    const name = clean(data.n, MAX_NAME), who = `${show(hasLink(name) || !name ? "冒險者" : name)}#${tagOf(key)}`;
    const stage = typeof data.map?.stage === "string" ? stageName(data.map.stage) : null;
    if (!sameVersion(version, data.version)) return toast(`${who} 邀你一起打，但你們的遊戲版本不同，請重新整理後再加入。`), true;
    if (place.at === "battle" || market?.active || ask) return toast(`${who} 邀你一起打${stage ? `「${stage}」` : ""}，忙完可到「公開房間」加入。`), true;
    if (!opened) toggle(true);
    question(`${who} 邀你一起打${stage ? `「${stage}」` : ""}。${rooms.busy && rooms.shared?.code !== data.code ? "會離開目前的房間。" : ""}房裡的人可能看得到你的 IP 位址。`, "加入",
      () => enter({ code: data.code, title: hasLink(clean(data.title, MAX_TITLE)) ? "" : data.title, map: !!stage }), { no: "拒絕" });
    return true;
  }

  /** room: { code?, title, map } — 沒有 code 就開新房間；map：進房後直接走進地圖。 */
  async function enter(room) {
    if (!room || room.code !== undefined && !CODE.test(room.code)) return;
    toggle(false);
    if (room.map) toast("正在進入房間…");
    if (!await rooms.go({ code: room.code, title: clean(room.title, MAX_TITLE), map: room.map === true }) || !room.map) return void (toastBox.hidden = true);
    if (place.at !== "title") return toast("已進房間，正在走進地圖…");
    toast("已進房間。選好角色進入遊戲，就會直接走進地圖。");
    if (document.getElementById("splash")?.matches(":not(.hidden)")) document.getElementById("sp-play")?.click();
  }
  async function say(text) {
    const problem = gate(text, clock());
    if (problem) return note(problem), false;
    note("");
    if (await net?.send(CHAT_KIND, { n: clean(place.name, MAX_NAME), text: clean(text, MAX_TEXT) })) return true;
    note("目前沒有連線，訊息沒有送出。");
    return false;
  }
  function toggle(next = !opened) {
    opened = next;
    panel.hidden = !next;
    button.setAttribute("aria-expanded", String(next));
    if (!next) { answer("no"); note(""); draw(); return; }
    if (!net) void start();
    if (tab === "chat") markSeen();
    draw();
    get("log").scrollTop = get("log").scrollHeight;
  }

  button.onclick = () => toggle();
  get("close").onclick = () => { toggle(false); button.focus({ preventScroll: true }); };
  panel.querySelector("nav").onclick = e => {
    const next = e.target.closest("[data-tab]")?.dataset.tab;
    if (!next) return;
    tab = next; note("");
    if (tab === "chat") markSeen();
    draw();
    if (tab === "chat") get("log").scrollTop = get("log").scrollHeight;
  };
  for (const name of ["no", "more", "play", "yes"]) get("ask").querySelector(`[data-${name}]`).onclick = () => answer(name);
  get("form").onsubmit = async e => {
    e.preventDefault();
    const input = get("input"), text = input.value;
    if (await say(text)) { if (input.value === text) input.value = ""; get("log").scrollTop = get("log").scrollHeight; }
  };
  get("open").onsubmit = e => {
    e.preventDefault();
    question("公開房間任何人都能加入，房裡的人可能看得到你的 IP 位址。要開嗎？", "開房間", () => enter({ title: get("title").value }));
  };
  get("code").onclick = () => { toggle(false); void rooms.panel(); };
  const auto = get("auto").querySelector("input");
  auto.checked = store.get("off") !== "1";
  auto.onchange = () => { store.set("off", auto.checked ? null : "1"); if (auto.checked) void start(); else if (!market?.pending && !market?.active) stop(); };
  // 打字與捲動不要傳到遊戲。
  const keep = e => { if (e.type === "keydown" && e.key === "Escape") { if (ask) answer("no"); else toggle(false); } e.stopPropagation(); };
  for (const type of ["keydown", "keyup", "keypress", "pointerdown", "pointerup", "touchstart", "touchmove", "wheel", "dblclick"])
    for (const node of [panel, button]) node.addEventListener(type, keep, { passive: true });
  const visible = () => { if (!document.hidden && net) { net.wake(); if (clock() - lastBeacon > BEACON_SECONDS) beaconSoon(1500); } };
  document.addEventListener("visibilitychange", visible);
  // 手機鍵盤會蓋住畫面下方，把面板往上推。
  const keyboard = globalThis.visualViewport, lift = () => panel.style.setProperty("--world-keyboard", `${Math.max(0, Math.round(innerHeight - keyboard.height - keyboard.offsetTop))}px`);
  for (const type of ["resize", "scroll"]) keyboard?.addEventListener(type, lift);
  rooms.onChange = () => { if (clock() - lastBeacon > 5) beacon(); else beaconSoon(5000); redraw(); };
  if (trade) market = createMarket({ game: trade, box: get("market"), cleanText, view: {
    me, clock, store, note, toast, net: () => net, place: () => place, selling: () => world.selling(), draw, beacon: () => beaconSoon(1000),
    question(text, { yes = "", run, ...rest }) { if (!opened) toggle(true); question(text, yes, run, rest); },
    closeQuestion() { ask = null; get("ask").hidden = true; },
    leave: () => toggle(false),
  } });
  else panel.querySelector('[data-tab="market"]').hidden = true;
  // 上次沒處理完的交易，即使關掉自動連線也要連上去查清楚。
  if (auto.checked || market?.pending) void start();
  draw();
  document.documentElement.dataset.worldAt = place.at;
  return {
    enter, say,
    moved(next) { place = next; document.documentElement.dataset.worldAt = place.at; market?.moved(); redraw(); },
    get info() { return { online, people: world.online, lines: world.lines, rooms: world.rooms(), unread, me }; },
    destroy() {
      if (net && online) void net.send(LIVE_KIND, { bye: true });
      disposed = true;
      market?.destroy(); clearTimeout(toastTimer); toastBox.remove();
      clearTimeout(soon); clearTimeout(frame); stop();
      document.removeEventListener("visibilitychange", visible);
      for (const type of ["resize", "scroll"]) keyboard?.removeEventListener(type, lift);
      rooms.onChange = null;
      delete document.documentElement.dataset.worldAt;
      button.remove(); panel.remove(); css.remove();
    },
  };
}
