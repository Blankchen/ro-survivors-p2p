// A small Nostr client: one signed channel over several relays at once.
import { newKey, publicKey, sign, verify } from "./vendor/schnorr.js";
import { CHAT_KIND, LIVE_KIND, TRADE_KIND, DEAL_KIND, HISTORY, KEEP_HOURS } from "./rules.js";

// Taken before anything else wraps it: the room panel counts its own sockets.
const Socket = globalThis.WebSocket;
const hex = bytes => [...bytes].map(b => b.toString(16).padStart(2, "0")).join("");
const unhex = text => Uint8Array.from(text.match(/../g), pair => parseInt(pair, 16));
const isHex = (value, length) => typeof value === "string" && value.length === length && /^[0-9a-f]+$/.test(value);
const hash = async e => new Uint8Array(await crypto.subtle.digest("SHA-256",
  new TextEncoder().encode(JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content]))));

export function loadKey(storage) {
  let saved;
  try { saved = storage?.getItem("ro-world:key"); } catch { /* A key for this visit only. */ }
  if (isHex(saved, 64)) return unhex(saved);
  const key = newKey();
  try { storage?.setItem("ro-world:key", hex(key)); } catch { /* As above. */ }
  return key;
}

export const publicKeyOf = key => hex(publicKey(key));

export async function signEvent(key, { kind, tags, content, created_at }) {
  const event = { pubkey: hex(publicKey(key)), created_at, kind, tags, content };
  const id = await hash(event);
  return { ...event, id: hex(id), sig: hex(await sign(id, key)) };
}

export async function validEvent(event) {
  try {
    const id = await hash(event);
    return hex(id) === event.id && await verify(unhex(event.sig), id, unhex(event.pubkey));
  } catch { return false; }
}

const DAY = 86400;
// [content, tags, age in seconds]
const SHAPE = { [CHAT_KIND]: [700, 6, KEEP_HOURS * 3600], [LIVE_KIND]: [6000, 6, 300], [TRADE_KIND]: [16000, 6, 300], [DEAL_KIND]: [4000, 14, 90 * DAY] };
const wellFormed = (e, topic, now) => e && isHex(e.id, 64) && isHex(e.pubkey, 64) && isHex(e.sig, 128) &&
  Object.hasOwn(SHAPE, e.kind) && Number.isInteger(e.created_at) &&
  e.created_at < now + 120 && e.created_at > now - SHAPE[e.kind][2] &&
  typeof e.content === "string" && e.content.length <= SHAPE[e.kind][0] && Array.isArray(e.tags) && e.tags.length <= SHAPE[e.kind][1] &&
  e.tags.some(t => Array.isArray(t) && t[0] === "t" && t[1] === topic);

/** Phones with a wrong clock would be refused by the relays: `clock` returns the corrected time in seconds. */
export function connect({ urls, topic, key, clock, onEvent, onStatus, skip = () => false }) {
  const links = [], seen = new Set(), queue = [], waiting = new Map(), asking = new Map();
  const me = publicKeyOf(key);
  let serial = 0;
  let closed = false, working = false;
  const open = () => links.filter(link => link.socket?.readyState === 1);

  const remember = id => {
    seen.add(id);
    if (seen.size > 3000) seen.delete(seen.values().next().value);
  };

  async function work() {
    if (working) return;
    working = true;
    while (queue.length && !closed) {
      const event = queue.shift();
      // Remembered only once it is proven: a forged copy must not hide the real message.
      if (seen.has(event.id) || !await validEvent(event) || seen.has(event.id) || closed) continue;
      remember(event.id);
      onEvent(event);
      await new Promise(done => setTimeout(done)); // Fifty stored messages must not freeze a phone.
    }
    working = false;
  }
  function receive(data, link) {
    if (typeof data !== "string" || data.length > 24000) return;
    let message;
    try { message = JSON.parse(data); } catch { return; }
    if (!Array.isArray(message)) return;
    if (message[0] === "OK") { if (message[2] === true) waiting.get(message[1])?.(link); return; }
    const query = asking.get(message[1]);
    if (message[0] === "EOSE" || message[0] === "CLOSED") return void query?.answer(link, message[0] === "EOSE");
    if (message[0] !== "EVENT") return;
    const event = message[2];
    if (query) { if (wellFormed(event, topic, clock()) && query.found.length < 200) query.found.push(event); return; }
    if (!wellFormed(event, topic, clock()) || seen.has(event.id) || skip(event.pubkey) || queue.length >= 600) return;
    queue.push(event);
    void work();
  }
  function dial(link) {
    clearTimeout(link.timer);
    if (closed || link.socket?.readyState <= 1) return;
    let socket;
    try { socket = link.socket = new Socket(link.url); } catch { return; }
    socket.onopen = () => {
      link.wait = 3000;
      const now = Math.floor(clock());
      socket.send(JSON.stringify(["REQ", "world",
        { kinds: [CHAT_KIND], "#t": [topic], limit: HISTORY, since: now - KEEP_HOURS * 3600 },
        { kinds: [LIVE_KIND], "#t": [topic], since: now - 60 },
        { kinds: [TRADE_KIND, DEAL_KIND], "#p": [me], since: now - 60 }]));
      onStatus(open().length);
    };
    socket.onmessage = e => receive(e.data, link);
    socket.onclose = () => {
      onStatus(open().length);
      if (closed || link.socket !== socket) return;
      link.timer = setTimeout(dial, link.wait, link);
      link.wait = Math.min(120000, link.wait * 2);
    };
  }
  for (const url of urls) { const link = { url, wait: 3000 }; links.push(link); dial(link); }
  return {
    get online() { return open().length; },
    get quorum() { return Math.min(2, urls.length); },
    /** to：收件人；marks：可查詢的編號；event：重送同一筆。回傳 { event, accepted }，沒有連線則是 null。 */
    async send(kind, data, { to, marks = [], days, event } = {}) {
      if (!open().length) return null;
      const now = Math.floor(clock()), tags = [["t", topic]], keep = kind === CHAT_KIND ? KEEP_HOURS * 3600 : days ? days * DAY : 0;
      if (to) tags.push(["p", to]);
      for (const mark of new Set(marks)) tags.push(["x", mark]);
      if (keep) tags.push(["expiration", String(now + keep)]);
      event ??= await signEvent(key, { kind, tags, content: JSON.stringify(data), created_at: now });
      const targets = open();
      if (!targets.length) return null;
      // 有任何一個中繼站說收下了，就算公布成功。
      const accepted = kind !== DEAL_KIND ? Promise.resolve(0) : new Promise(done => {
        const finish = count => { clearTimeout(timer); waiting.delete(event.id); done(count); };
        const timer = setTimeout(finish, 8000, 0);
        waiting.set(event.id, () => finish(1));
      });
      for (const { socket } of targets) socket.send(JSON.stringify(["EVENT", event]));
      if (!to && !seen.has(event.id)) { remember(event.id); onEvent(event); }
      return { event, accepted };
    },
    /** 查以前公布過的紀錄。answered 是有回答的中繼站數。 */
    async query(filter, timeout = 6000) {
      const targets = open(), id = "q" + ++serial, found = [], answered = new Set(), closedBy = new Set();
      if (!targets.length) return { events: [], answered: 0 };
      await new Promise(done => {
        const timer = setTimeout(done, timeout);
        asking.set(id, { found, answer(link, complete) {
          closedBy.add(link);
          if (complete) answered.add(link);
          if (closedBy.size >= targets.length) { clearTimeout(timer); done(); }
        } });
        for (const { socket } of targets) socket.send(JSON.stringify(["REQ", id, { ...filter, "#t": [topic] }]));
      });
      asking.delete(id);
      for (const { socket } of targets) if (socket.readyState === 1) socket.send(JSON.stringify(["CLOSE", id]));
      const events = [], ids = new Set();
      for (const event of found) if (!ids.has(event.id) && await validEvent(event)) { ids.add(event.id); events.push(event); }
      return { events, answered: answered.size };
    },
    /** 從背景回來時立刻重連。 */
    wake() { for (const link of links) { link.wait = 3000; dial(link); } },
    close() {
      closed = true;
      for (const link of links) { clearTimeout(link.timer); link.socket?.close(); }
    },
  };
}
