// A small Nostr client: one signed channel over several relays at once.
import { newKey, publicKey, sign, verify } from "./vendor/schnorr.js";
import { CHAT_KIND, LIVE_KIND, HISTORY, KEEP_HOURS } from "./rules.js";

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

const wellFormed = (e, topic, now) => e && isHex(e.id, 64) && isHex(e.pubkey, 64) && isHex(e.sig, 128) &&
  (e.kind === CHAT_KIND || e.kind === LIVE_KIND) && Number.isInteger(e.created_at) &&
  e.created_at < now + 120 && e.created_at > now - (e.kind === CHAT_KIND ? KEEP_HOURS * 3600 : 300) &&
  typeof e.content === "string" && e.content.length <= 700 && Array.isArray(e.tags) && e.tags.length <= 6 &&
  e.tags.some(t => Array.isArray(t) && t[0] === "t" && t[1] === topic);

/** Phones with a wrong clock would be refused by the relays: `clock` returns the corrected time in seconds. */
export function connect({ urls, topic, key, clock, onEvent, onStatus, skip = () => false }) {
  const links = [], seen = new Set(), queue = [];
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
  function receive(data) {
    if (typeof data !== "string" || data.length > 4000) return;
    let message;
    try { message = JSON.parse(data); } catch { return; }
    if (!Array.isArray(message) || message[0] !== "EVENT") return;
    const event = message[2];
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
        { kinds: [LIVE_KIND], "#t": [topic], since: now - 60 }]));
      onStatus(open().length);
    };
    socket.onmessage = e => receive(e.data);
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
    async send(kind, data) {
      if (!open().length) return false;
      const now = Math.floor(clock()), tags = [["t", topic]];
      if (kind === CHAT_KIND) tags.push(["expiration", String(now + KEEP_HOURS * 3600)]);
      const event = await signEvent(key, { kind, tags, content: JSON.stringify(data), created_at: now });
      const targets = open();
      for (const { socket } of targets) socket.send(JSON.stringify(["EVENT", event]));
      if (!targets.length) return false;
      if (!seen.has(event.id)) { remember(event.id); onEvent(event); }
      return true;
    },
    /** 從背景回來時立刻重連。 */
    wake() { for (const link of links) { link.wait = 3000; dial(link); } },
    close() {
      closed = true;
      for (const link of links) { clearTimeout(link.timer); link.socket?.close(); }
    },
  };
}
