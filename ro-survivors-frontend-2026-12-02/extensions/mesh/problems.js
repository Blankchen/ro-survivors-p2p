// Why somebody is missing from the room. Independent of the browser, so that it
// can be tested alone. `check` is called regularly and reports only changes.
//
// offline  this device has no network at all; everything else follows from it.
// relay    the pairing servers cannot be reached, so nobody can be found.
// direct   somebody was found, but the two networks refuse a direct connection.
// version  somebody runs another build of the game.
export const PATIENCE = {
  relay: 10000, // Relays also drop for a moment while everything is fine.
  direct: 90000, // Longer than a round of attempts: a member that left is forgotten.
};

export function createProblems({ online, relays, members, onChange, now = Date.now }) {
  const failed = new Map();
  let seen = now(), refused = false, last = "[]";
  function list() {
    const t = now();
    if (relays()) { seen = t; refused = false; }
    if (!online()) { failed.clear(); seen = t; return [{ reason: "offline" }]; }
    for (const [key, at] of failed) if (t - at > PATIENCE.direct) failed.delete(key);
    const { linked, strangers } = members(), result = [];
    if (refused || t - seen > PATIENCE.relay) result.push({ reason: "relay", linked });
    if (failed.size) result.push({ reason: "direct", count: failed.size, linked });
    if (strangers) result.push({ reason: "version", count: strangers });
    return result;
  }
  function check() {
    const next = list(), text = JSON.stringify(next);
    if (text === last) return;
    last = text;
    onChange(next);
  }
  return {
    check,
    unreachable(key) { failed.set(key, now()); check(); },
    reached(key) { failed.delete(key); check(); },
    noRelay() { refused = true; check(); },
  };
}

// `outdated` tells whether this page is older than what the site offers, or is
// undefined while that is unknown.
export function explain({ reason, count, linked }, outdated) {
  switch (reason) {
    case "offline": return "你的裝置目前沒有網路。網路恢復後會自動重新連線。";
    case "relay": return linked
      ? "連不上配對伺服器，新朋友暫時無法加入，已連上的成員不受影響。會自動重試。"
      : "連不上配對伺服器，所以找不到朋友。會自動重試；若一直沒有恢復，請換個網路，或關閉 VPN、擋廣告程式再試。";
    case "direct": return (linked ? `已連上 ${linked} 位成員，但另有 ${count} 位無法直連。請連不上的那一位` : `找到 ${count} 位成員，但雙方的網路無法直連。請其中一方`) +
      "換個網路，或改用手機熱點。會自動重試，連上後這則訊息就會消失。";
    case "version": return outdated
      ? "你的遊戲是舊版，無法和房內成員一起玩。請重新整理到最新版，再輸入同一個房號。"
      : `有 ${count} 位成員的遊戲版本和你不同，無法一起玩。請${outdated === false ? "對方" : "雙方都"}重新整理到最新版，再輸入同一個房號。`;
  }
}
