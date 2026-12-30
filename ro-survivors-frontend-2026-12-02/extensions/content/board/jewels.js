// 珠寶嵌在大星盤的插槽：只影響同一區、同一圈的星（board.js 的 gemArea），最多 3 顆、不同種。位置存在 character.board.jewels = { 插槽: 珠寶 }，沒有這一欄就自動嵌最划算的。
// 珠寶與階級是 ../star/jewels.js；說明與效果讀同一份數字。不碰畫面。
import { chartState, setJewels, treeOn } from "../jobs/state.js";
import { jewelRank, JEWELS, ownedJewels } from "../star/jewels.js";
import { boosted, part } from "../tree/styles.js";
import { gemArea, GEM_LIMIT } from "./board.js";

export { GEM_LIMIT };
const pct = v => `${Math.round(v * 1000) / 10}%`;
/** v 是三階的數值。mote 換掉或放大小點，big、key 放大大點與基石，each 是點亮的大點與基石各給一份，empty 是沒點亮的每顆給一份，cost 是代價。 */
const USES = {
  bright: { mote: "more", v: [.5, .75, 1], line: v => [`小點效果 +${pct(v)}`, `minor stars are ${pct(v)} stronger`] },
  moon: { big: true, v: [.2, .3, .4], line: v => [`大點的好處 +${pct(v)}`, `major stars are ${pct(v)} stronger`] },
  focus: { mote: v => part({ damageMult: v }), v: [.06, .07, .08], line: v => [`每顆點亮的小點改成招式傷害 +${pct(v)}，原本的效果消失`, `each lit minor star becomes +${pct(v)} damage instead of its own effect`] },
  stone: { mote: v => part({ maxHpPct: v }), v: [.06, .07, .08], line: v => [`每顆點亮的小點改成最大 HP +${pct(v)}，原本的效果消失`, `each lit minor star becomes +${pct(v)} max HP instead of its own effect`] },
  swift: { mote: v => part({ haste: v }), v: [.03, .035, .04], line: v => [`每顆點亮的小點改成冷卻加速 +${pct(v)}，原本的效果消失`, `each lit minor star becomes +${pct(v)} haste instead of its own effect`] },
  prism: { each: v => part({ critChance: v, critMult: v * 3 }), v: [.015, .02, .025], line: v => [`每顆點亮的大點與基石，再給暴擊率 +${pct(v)}、暴擊傷害 +${pct(v * 3)}`, `each lit major star or keystone also gives +${pct(v)} critical chance and +${pct(v * 3)} critical damage`] },
  void: { empty: v => part({ damageMult: v }), v: [.012, .016, .02], line: v => [`每顆還沒點亮的星，招式傷害 +${pct(v)}`, `+${pct(v)} damage for each star not lit yet`] },
  leap: { big: true, key: true, v: [.3, .4, .5], cost: [.06, .05, .04], line: (v, c) => [`大點與基石的好處 +${pct(v)}，但受到的傷害 +${pct(c)}`, `major stars and keystones are ${pct(v)} stronger, but you take ${pct(c)} more damage`] },
};
export const jewelLine = (id, rank, text) => { const use = USES[id], i = Math.max(1, rank) - 1, [zh, en] = use.line(use.v[i], use.cost?.[i]); return text(`In its part of the ring, ${en}.`, `同一區同一圈的${zh}。`); };

/** 已經點到的插槽。 */
export const openGems = wheel => [...wheel.owned].filter(id => wheel.graph.nodes.get(id).type === "gem");
const clean = (wheel, saved, count) => {
  const seen = new Set(), out = [];
  for (const [gem, id] of Object.entries(saved && typeof saved === "object" ? saved : {})) if (out.length < GEM_LIMIT && Object.hasOwn(USES, id) && !seen.has(id) && wheel.graph.nodes.get(gem)?.type === "gem" && wheel.owned.has(gem) && count(id)) { seen.add(id); out.push({ gem, id, rank: jewelRank(count(id)) }); }
  return out;
};
const counter = () => { const own = new Map(ownedJewels().map(({ jewel, count }) => [jewel.id, count])); return id => own.get(id) ?? 0; };
const wheelOf = character => treeOn(character) ? chartState(character) : null;
const auto = new WeakMap();
/** 正在生效的珠寶 [{ gem, id, rank }]。玩家沒動過珠寶時自動嵌。 */
export function wornJewels(character) {
  const wheel = wheelOf(character);
  if (!wheel || !openGems(wheel).length) return [];
  const count = counter(), saved = character.board?.jewels;
  if (saved) return clean(wheel, saved, count);
  const key = JEWELS.map(j => count(j.id)).join(), kept = auto.get(wheel);
  if (kept?.key === key) return kept.rows;
  const rows = planJewels(wheel, count);
  auto.set(wheel, { key, rows });
  return rows;
}
/** 配置存檔記的位置整份換上。 */
export const putJewels = (character, jewels) => setJewels(character, jewels);
const asSave = rows => Object.fromEntries(rows.map(r => [r.gem, r.id]));
/** 嵌上、換掉（id 是 null 就拿下）。同一種只會在一個插槽。 */
export function setGem(character, gem, id) {
  const wheel = wheelOf(character);
  if (!wheel || !openGems(wheel).includes(gem) || id !== null && (!Object.hasOwn(USES, id) || !counter()(id))) return false;
  const next = asSave(wornJewels(character).filter(row => row.gem !== gem && row.id !== id));
  if (id !== null) { if (Object.keys(next).length >= GEM_LIMIT) return false; next[gem] = id; }
  return setJewels(character, next);
}

/** 點亮的星加上珠寶之後，實際給的每一格。 */
export function boardParts(wheel, jewels = []) {
  const { nodes } = wheel.graph, at = new Map(), out = [];
  for (const row of jewels) for (const node of gemArea(row.gem)) at.set(node.id, row);
  for (const [id, { id: jewel, rank }] of at) if (USES[jewel].empty && !wheel.owned.has(id)) out.push(USES[jewel].empty(USES[jewel].v[rank - 1]));
  for (const row of jewels) if (USES[row.id].cost) out.push(part({}, { taken: USES[row.id].cost[row.rank - 1] }));
  for (const id of wheel.owned) {
    const { gain, type } = nodes.get(id), row = at.get(id), use = row && USES[row.id], v = use?.v[row.rank - 1];
    if (gain) out.push(type === "small" ? use?.mote === "more" ? boosted(gain, 1 + v) : use?.mote ? use.mote(v) : gain : use && (type === "big" ? use.big : use.key) ? boosted(gain, 1 + v) : gain);
    if (type !== "small" && use?.each) out.push(use.each(v));
  }
  return out;
}

// ───── 自動嵌 ─────
const WORTH = { damageMult: 1, critChance: .8, critMult: .35, haste: .9, castHaste: .6, doubleChance: .9, areaMult: .5, maxHpPct: .25, damageReduction: .8, stunChance: .4, dotDmg: .5 }, SPECIAL = { taken: -.5, slow: 0, lone: 0, spirit: .1, stunLong: .05, coldLong: .05, riposte: .06, backlash: .06, castNova: .08, rotSpread: .08, refresh: 0, overflow: .01, sweep: .06, killBurst: .4, brace: .2, grace: .1 };
const worth = parts => parts.reduce((sum, { stats, fx }) => sum + Object.entries(stats).reduce((n, [k, v]) => n + v * (WORTH[k] ?? .3), 0) + Object.entries(fx).reduce((n, [k, v]) => n + v * (SPECIAL[k] ?? .3), 0), 0);
/** 手上的珠寶怎麼嵌最划算；keep 是已經嵌好、不要動的。 */
export function planJewels(wheel, count, keep = []) {
  const rows = [...keep];
  while (rows.length < GEM_LIMIT) {
    const now = worth(boardParts(wheel, rows)), tries = openGems(wheel).filter(gem => !rows.some(r => r.gem === gem)).flatMap(gem => JEWELS.filter(j => count(j.id) && !rows.some(r => r.id === j.id)).map(j => ({ gem, id: j.id, rank: jewelRank(count(j.id)) })));
    const best = tries.map(row => ({ row, gain: worth(boardParts(wheel, [...rows, row])) - now })).sort((a, b) => b.gain - a.gain)[0];
    if (!best || best.gain <= 0) break;
    rows.push(best.row);
  }
  return rows;
}
/** fresh 是全部重排；否則只補空位。有改變才回傳 true。 */
export function fitJewels(character, fresh = false) {
  const wheel = wheelOf(character);
  if (!wheel) return false;
  const old = wornJewels(character), next = planJewels(wheel, counter(), fresh ? [] : old), key = rows => rows.map(r => `${r.gem}:${r.id}`).sort().join();
  return key(old) !== key(next) && setJewels(character, asSave(next));
}
/** 還有珠寶可以嵌、也有空的插槽。 */
export function jewelSpare(character) {
  const wheel = wheelOf(character);
  if (!wheel) return false;
  const worn = wornJewels(character);
  return planJewels(wheel, counter(), worn).length > worn.length;
}
