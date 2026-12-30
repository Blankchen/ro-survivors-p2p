// 多餘卡片的兩種用途：用同一關的卡召喚那一關的王，或 10 張換 1 張的卡片轉蛋。這裡只有規則，不碰畫面與存檔。
// 每種卡至少留一張、鑲在裝備上的不算（和卡片兌換同一條規則）。
import { spareCopies } from "./card-exchange.js";

/**
 * 召喚的三級。cards 花幾張，refund 打輸退幾張，hp／dmg 相對於那一關主王的倍率，
 * gear 必得幾件裝備，orbs 相當於打贏一場的幾成通貨石（至少給 1 顆混沌石），jewel 珠寶機率，mini 小頭目卡機率，look 外觀機率。
 */
export const WAGERS = Object.freeze([
  { key: "low", cards: 3, refund: 1, hp: .3, dmg: .6, gear: 1, orbs: .05, jewel: 0, mini: 0, look: 0 },
  { key: "mid", cards: 5, refund: 2, hp: .6, dmg: .8, gear: 2, orbs: .1, jewel: .4, mini: 0, look: 0 },
  { key: "high", cards: 8, refund: 4, hp: 1, dmg: 1, gear: 3, orbs: .2, jewel: 1, mini: .1, look: .05 },
].map(Object.freeze));
export const wagerOf = key => WAGERS.find(row => row.key === key) ?? null;
export const SUMMON_TIME = 180;
/** 珠寶和一般關卡一樣，第 3 階起才會掉。 */
export const jewelChance = (wager, tier) => tier >= 3 ? wager.jewel : 0;

/** 轉蛋：10 張換 1 張，先決定種類再從那一類裡平均抽一張。沒有保底。 */
export const GACHA = Object.freeze({ cards: 10, odds: Object.freeze([["small", .8], ["mini", .15], ["mvp", .05]]) });

/** 鑲在任何裝備上的卡。 */
export const wornCards = stash => new Set(stash.inventory.flatMap(item => (item.cards ?? []).filter(Boolean)));
/** 可以花的卡 Map(卡片, 張數)；allowed(id) 是這個用途收不收。 */
export function spareCards(stash, allowed = () => true) {
  const worn = wornCards(stash);
  return new Map(Object.entries(stash.cards).map(([id, n]) => [Number(id), spareCopies(n, worn.has(Number(id)))]).filter(([id, n]) => n > 0 && allowed(id)));
}
const tally = picked => { const used = new Map(); for (const id of picked) used.set(id, (used.get(id) ?? 0) + 1); return used; };
/** 選的卡現在都還花得起。 */
export function affordable(stash, picked, allowed) {
  const spare = spareCards(stash, allowed);
  return [...tally(picked)].every(([id, n]) => n <= (spare.get(id) ?? 0));
}
/** 自動放入：只放小怪卡，先放最多張的；已經選的不動，skip 是玩家排除的卡。 */
export function autoFill(stash, picked, count, { allowed, small, skip = new Set() }) {
  const used = tally(picked), next = [...picked];
  const rows = [...spareCards(stash, allowed)].filter(([id]) => small(id) && !skip.has(id)).map(([id, n]) => ({ id, left: n - (used.get(id) ?? 0) }));
  while (next.length < count) {
    const most = rows.reduce((best, row) => row.left > (best?.left ?? 0) ? row : best, null);
    if (!most) break;
    next.push(most.id); most.left--;
  }
  return next;
}
function take(cards, list) {
  const next = { ...cards };
  for (const [id, n] of tally(list)) if ((next[id] -= n) <= 0) delete next[id];
  return next;
}
/** 打輸時真正花掉的卡。rank(id) 越大越珍貴，退還的從最珍貴的開始。 */
export const lostCards = (picked, refund, rank = () => 0) => [...picked].sort((a, b) => rank(a) - rank(b)).slice(0, Math.max(0, picked.length - refund));

/**
 * 召喚結算：回傳扣完卡的 { cards, spent }；現在的卡已經不夠（例如另一個分頁花掉了）就回傳 null，這時不能發獎勵。
 * 開打時不扣，關頁、重整或斷線等於沒打過，所以不用另外退還。
 */
export function settleSummon(stash, wager, picked, win, allowed, rank) {
  if (picked.length !== wager.cards || !affordable(stash, picked, allowed)) return null;
  const spent = win ? [...picked] : lostCards(picked, wager.refund, rank);
  return { cards: take(stash.cards, spent), spent };
}

const pick = (list, random) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];
/** 抽一張。pools 是 { small, mini, mvp } 三份卡片清單；抽到的那一類沒有卡就往下一級。 */
export function drawCard(pools, random = Math.random) {
  let at = random(), kind = "small";
  for (const [key, chance] of GACHA.odds) { if (at < chance) { kind = key; break; } at -= chance; }
  const order = ["mvp", "mini", "small"];
  for (const key of order.slice(order.indexOf(kind))) if (pools[key]?.length) return { id: pick(pools[key], random), kind: key };
  return null;
}
/** 轉一次：回傳 { cards, id, kind }；張數不對或不夠就回傳 null，不動原本的資料。 */
export function gacha(stash, picked, pools, allowed, random) {
  if (picked.length !== GACHA.cards || !affordable(stash, picked, allowed)) return null;
  const won = drawCard(pools, random);
  if (!won) return null;
  const cards = take(stash.cards, picked);
  cards[won.id] = (cards[won.id] ?? 0) + 1;
  return { cards, ...won };
}
