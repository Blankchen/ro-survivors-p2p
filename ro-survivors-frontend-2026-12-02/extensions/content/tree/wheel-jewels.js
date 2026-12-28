// 星盤珠寶嵌在天賦星盤：一條分支嵌一顆，只影響那條分支，最多 3 顆、不同種。嵌的位置存在 thirdJob.tree.jewels = { 分支: 珠寶 }。
// 珠寶與階級和能力星盤共用（../star/jewels.js），效果另外訂；說明與效果讀同一份數字。不碰畫面。
import { chartState, edit, treeOn } from "../jobs/state.js";
import { ownedJewels } from "../star/chart.js";
import { jewelRank, JEWELS } from "../star/jewels.js";
import { boosted, linesOf, part } from "./styles.js";

export const JEWEL_SLOTS = 3;
const pct = v => `${Math.round(v * 1000) / 10}%`;
/** v 是三階的數值。mote 換掉或放大小星，big、key 放大大星與頂點，each 是點亮的大星與頂點各給一份，empty 是沒點亮的每顆給一份，cost 是代價。 */
const USES = {
  bright: { mote: "more", v: [.5, .75, 1], line: v => [`小星效果 +${pct(v)}`, `minor stars are ${pct(v)} stronger`] },
  moon: { big: true, v: [.2, .3, .4], line: v => [`兩顆大星的好處 +${pct(v)}`, `the two major stars are ${pct(v)} stronger`] },
  focus: { mote: v => part({ damageMult: v }), v: [.08, .09, .1], line: v => [`每顆小星改成招式傷害 +${pct(v)}，原本的效果消失`, `each minor star becomes +${pct(v)} damage instead of its own effect`] },
  stone: { mote: v => part({ maxHpPct: v }), v: [.06, .08, .1], line: v => [`每顆小星改成最大 HP +${pct(v)}，原本的效果消失`, `each minor star becomes +${pct(v)} max HP instead of its own effect`] },
  swift: { mote: v => part({ haste: v }), v: [.04, .05, .06], line: v => [`每顆小星改成冷卻加速 +${pct(v)}，原本的效果消失`, `each minor star becomes +${pct(v)} haste instead of its own effect`] },
  prism: { each: v => part({ critChance: v, critMult: v * 3 }), v: [.015, .02, .025], line: v => [`每顆點亮的大星與頂點，再給暴擊率 +${pct(v)}、暴擊傷害 +${pct(v * 3)}`, `each lit major or end star also gives +${pct(v)} critical chance and +${pct(v * 3)} critical damage`] },
  void: { empty: v => part({ damageMult: v }), v: [.03, .04, .05], line: v => [`每顆還沒點亮的星，招式傷害 +${pct(v)}`, `+${pct(v)} damage for each star not lit yet`] },
  leap: { key: true, v: [.2, .3, .4], cost: [.08, .06, .05], line: (v, c) => [`頂點的好處 +${pct(v)}，但受到的傷害 +${pct(c)}`, `the end star is ${pct(v)} stronger, but you take ${pct(c)} more damage`] },
};
export const jewelLine = (id, rank, text) => { const use = USES[id], i = Math.max(1, rank) - 1, [zh, en] = use.line(use.v[i], use.cost?.[i]); return text(`On its branch, ${en}.`, `這條分支${zh}。`); };

/** 走到第一顆大星（3 點）才能嵌。 */
const open = (wheel, tag) => wheel.owned.has(`${tag}.a`);
export const openArms = wheel => wheel.graph.arms.filter(tag => open(wheel, tag));
const cleaned = (wheel, saved, count) => {
  const seen = new Set(), out = [];
  for (const [tag, id] of Object.entries(saved && typeof saved === "object" ? saved : {})) if (out.length < JEWEL_SLOTS && Object.hasOwn(USES, id) && !seen.has(id) && open(wheel, tag) && count(id)) { seen.add(id); out.push({ tag, id, rank: jewelRank(count(id)) }); }
  return out;
};
const counter = () => { const own = new Map(ownedJewels().map(({ jewel, count }) => [jewel.id, count])); return id => own.get(id) ?? 0; };
const wheelOf = character => { const state = character && !character.pvpWeapon && !character.warTalentIds && treeOn(character) ? chartState(character) : null; return state?.graph.wheel ? state : null; };
/** 正在生效的珠寶 [{ tag, id, rank }]。 */
/** 流派存檔記的位置整份換上。 */
export function putJewels(character, jewels) { if (wheelOf(character) && character.thirdJob.tree) edit(character, { tree: { ...character.thirdJob.tree, jewels: { ...jewels } } }); }
export function wornJewels(character) { const wheel = wheelOf(character); return wheel ? cleaned(wheel, character.thirdJob.tree?.jewels, counter()) : []; }
/** 嵌上、換掉（id 是 null 就拿下）。同一種只會在一條分支上。 */
export function setWheelJewel(character, tag, id) {
  const wheel = wheelOf(character);
  if (!wheel || !character.thirdJob.tree || id !== null && (!Object.hasOwn(USES, id) || !open(wheel, tag) || !counter()(id))) return false;
  const next = Object.fromEntries(wornJewels(character).filter(row => row.tag !== tag && row.id !== id).map(row => [row.tag, row.id]));
  if (id !== null) { if (Object.keys(next).length >= JEWEL_SLOTS) return false; next[tag] = id; }
  edit(character, { tree: { ...character.thirdJob.tree, jewels: next } });
  return true;
}

/** 點亮的星星加上珠寶之後，實際給的每一格。 */
export function wheelParts(wheel, jewels = []) {
  const out = [], at = new Map(jewels.map(row => [row.tag, row]));
  for (const node of wheel.graph.nodes.values()) {
    if (!node.gain) continue;
    const row = at.get(node.tag), use = row && USES[row.id], v = use?.v[row.rank - 1], on = wheel.owned.has(node.id);
    if (!on) { if (use?.empty) out.push(use.empty(v)); continue; }
    if (node.type === "mote") out.push(use?.mote === "more" ? boosted(node.gain, 1 + v) : use?.mote ? use.mote(v) : node.gain);
    else out.push(use && (node.type === "big" ? use.big : use.key) ? boosted(node.gain, 1 + v) : node.gain);
    if (node.type !== "mote" && use?.each) out.push(use.each(v));
    if (node.type === "key" && use?.cost) out.push(part({}, { taken: use.cost[row.rank - 1] }));
  }
  return out;
}

// ───── 自動嵌 ─────
const WORTH = { damageMult: 1, critChance: .8, critMult: .35, haste: .9, castHaste: .6, doubleChance: .9, areaMult: .5, maxHpPct: .25, damageReduction: .8, stunChance: .4, dotDmg: .5 }, SPECIAL = { taken: -.5, slow: 0, lone: 0, spirit: .1, stunLong: .05, coldLong: .05, riposte: .06, backlash: .06, castNova: .08, rotSpread: .08 };
const worth = parts => parts.reduce((sum, { stats, fx }) => sum + Object.entries(stats).reduce((n, [k, v]) => n + v * (WORTH[k] ?? .3), 0) + Object.entries(fx).reduce((n, [k, v]) => n + v * (SPECIAL[k] ?? .3), 0), 0);
/** 手上的珠寶怎麼嵌最划算；keep 是已經嵌好、不要動的。 */
export function planJewels(wheel, count, keep = []) {
  const rows = [...keep];
  while (rows.length < JEWEL_SLOTS) {
    const now = worth(wheelParts(wheel, rows)), tries = openArms(wheel).filter(tag => !rows.some(r => r.tag === tag)).flatMap(tag => JEWELS.filter(j => count(j.id) && !rows.some(r => r.id === j.id)).map(j => ({ tag, id: j.id, rank: jewelRank(count(j.id)) })));
    const best = tries.map(row => ({ row, gain: worth(wheelParts(wheel, [...rows, row])) - now })).sort((a, b) => b.gain - a.gain)[0];
    if (!best || best.gain <= 0) break;
    rows.push(best.row);
  }
  return rows;
}
/** fresh 是全部重排；否則只補空位。有改變才回傳 true。 */
export function fitJewels(character, fresh = false) {
  const wheel = wheelOf(character);
  if (!wheel || !character.thirdJob.tree) return false;
  const old = wornJewels(character), next = planJewels(wheel, counter(), fresh ? [] : old), key = rows => rows.map(r => `${r.tag}:${r.id}`).sort().join();
  if (key(old) === key(next)) return false;
  edit(character, { tree: { ...character.thirdJob.tree, jewels: Object.fromEntries(next.map(r => [r.tag, r.id])) } });
  return true;
}
/** 還有珠寶可以嵌、也有空的分支。 */
export function jewelSpare(character) {
  const wheel = wheelOf(character), count = counter();
  return !!wheel && planJewels(wheel, count, wornJewels(character)).length > wornJewels(character).length;
}
