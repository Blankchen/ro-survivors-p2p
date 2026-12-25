// What the world channel accepts and shows. No browser, network or storage here.
export const MAX_TEXT = 100, MAX_NAME = 12, MAX_TITLE = 20;
export const HISTORY = 50, KEEP_HOURS = 24, MAX_LINES = 200, MAX_ROOMS = 30;
export const BEACON_SECONDS = 60, PRESENT_SECONDS = 150;
export const CHAT_KIND = 1042, LIVE_KIND = 20042;
export const DEAL_KIND = 1043, TRADE_KIND = 20043; // 交易：公布的簽收紀錄、雙方直接往來的訊息
export const MAX_SELLING = 4, MAX_PRICE = 1e9;

// Control, bidirectional and invisible characters could disguise a name or break a line.
const HIDDEN = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Co}\p{Cn}]/gu;
export const clean = (value, max) => typeof value !== "string" ? "" :
  [...value.replace(/\s+/gu, " ").replace(HIDDEN, "").replace(/\p{M}{3,}/gu, "").trim()].slice(0, max).join("");

const LINK = /https?:|www\s*\.|\b[a-z0-9-]{2,}\s*\.\s*(?:com|net|org|io|gg|tw|cn|hk|jp|xyz|me|cc|top|shop|ru|app|link|info|site|online|vip|club|dev|ly|tk)\b/i;
export const hasLink = text => LINK.test(text.normalize("NFKC"));

export const CODE = /^[2-9A-HJKMNP-TV-Z]{10}$/;
export const tagOf = pubkey => pubkey.slice(0, 4);

/** 收到的內容轉成可顯示的資料；不合規定就回傳 null。 */
export function readMessage(event) {
  let data;
  try { data = JSON.parse(event.content); } catch { return null; }
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const who = { id: event.id, key: event.pubkey, at: event.created_at, name: clean(data.n, MAX_NAME) || "冒險者" };
  if (event.kind === CHAT_KIND) {
    const text = clean(data.text, MAX_TEXT);
    return text && !hasLink(text) && !hasLink(who.name) ? { ...who, type: "say", text } : null;
  }
  if (event.kind !== LIVE_KIND) return null;
  const { room } = data, bye = data.bye === true;
  if (hasLink(who.name)) who.name = "冒險者";
  let shown = null;
  if (!bye && room && CODE.test(room.code) && Number.isInteger(room.size) && room.size >= 1 && room.size <= 8) {
    const title = clean(room.title, MAX_TITLE);
    shown = { code: room.code, size: room.size, title: hasLink(title) ? "" : title, version: /^[0-9a-f]{12}$/.test(room.version) ? room.version : "", map: null };
    // 房裡有人開著地圖：可以直接走進去。
    const { map } = room;
    if (map && /^[a-z0-9_]{1,40}$/.test(map.stage) && Number.isInteger(map.size) && map.size >= 1 && map.size <= 3) shown.map = { stage: map.stage, size: map.size };
  }
  const selling = !bye && Array.isArray(data.sell) ? data.sell.slice(0, MAX_SELLING).filter(row => row && typeof row === "object" &&
    typeof row.uid === "string" && row.uid.length <= 96 && Number.isSafeInteger(row.price) && row.price >= 0 && row.price <= MAX_PRICE &&
    (row.item && typeof row.item === "object" || Number.isSafeInteger(row.card))) : [];
  return { ...who, type: "here", hi: data.hi === true, bye, room: shown, selling };
}

/** 每把金鑰在一段時間內最多幾則。 */
export function createLimit(count, seconds) {
  const seen = new Map();
  return (key, now) => {
    const times = (seen.get(key) ?? []).filter(at => at > now - seconds);
    const ok = times.length < count;
    if (ok) times.push(now);
    seen.set(key, times);
    if (seen.size > 500) for (const [id, list] of seen) if (!(list.at(-1) > now - seconds)) seen.delete(id);
    return ok;
  };
}

/** 聊天紀錄、在線的人與公開房間。 */
export function createWorld({ me, blocked = new Set(), now = () => Date.now() / 1000 }) {
  const lines = [], present = new Map(), limit = createLimit(5, 20);
  const last = new Map();
  const prune = () => { for (const [key, row] of present) if (row.at < now() - PRESENT_SECONDS) present.delete(key); };
  return {
    lines,
    /** 回傳 "line"、"people" 或 null（沒有變化）。 */
    add(event) {
      if (blocked.has(event.pubkey)) return null;
      const message = readMessage(event);
      if (!message) return null;
      if (message.type === "say") {
        if (lines.some(line => line.id === message.id)) return null;
        // 重複貼同一句，或連續洗頻的，只留前面幾則。
        const before = last.get(message.key);
        if (before?.text === message.text && Math.abs(message.at - before.at) < 30) return null;
        if (message.key !== me && !limit(message.key, message.at)) return null;
        last.set(message.key, message);
        if (last.size > 500) last.delete(last.keys().next().value);
        let i = lines.length;
        while (i && lines[i - 1].at > message.at) i--;
        lines.splice(i, 0, message);
        if (lines.length > MAX_LINES) lines.shift();
        return "line";
      }
      const old = present.get(message.key);
      if (message.at < now() - PRESENT_SECONDS || old && old.at > message.at) return null;
      if (message.bye) present.delete(message.key);
      else {
        if (!old && present.size >= 2000) prune();
        if (old || present.size < 2000) present.set(message.key, message);
      }
      return "people";
    },
    block(key) {
      blocked.add(key);
      present.delete(key);
      for (let i = lines.length; i--;) if (lines[i].key === key) lines.splice(i, 1);
    },
    /** 約略在線人數，包含自己。 */
    get online() { prune(); return present.size + (present.has(me) ? 0 : 1); },
    /** 在線玩家出售中的東西。 */
    selling() {
      prune();
      return [...present.values()].flatMap(({ key, name, at, selling }) => selling.map(row => ({ ...row, key, name, at })))
        .sort((a, b) => b.at - a.at).slice(0, 60);
    },
    rooms() {
      prune();
      const byCode = new Map();
      for (const { room, key, name, at } of present.values()) if (room) {
        const old = byCode.get(room.code);
        if (!old || old.at < at) byCode.set(room.code, { ...room, key, name, at });
      }
      return [...byCode.values()].sort((a, b) => (a.size >= 8) - (b.size >= 8) || b.at - a.at).slice(0, MAX_ROOMS);
    },
  };
}

/** 自己發言的限制：每 3 秒 1 則、30 秒最多 5 則。回傳原因或空字串。 */
export function createSendGate() {
  const slow = createLimit(1, 3), burst = createLimit(5, 30);
  let last = { text: "", at: -Infinity };
  return (raw, now) => {
    const text = clean(raw, MAX_TEXT);
    if (!text) return "請輸入文字。";
    if (hasLink(text)) return "世界聊天不能貼網址。";
    if (text === last.text && now - last.at < 30) return "請不要重複貼同一句話。";
    if (!slow("me", now) || !burst("me", now)) return "說話太快了，請稍等一下。";
    last = { text, at: now };
    return "";
  };
}
