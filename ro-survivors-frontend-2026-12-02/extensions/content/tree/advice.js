// 配裝建議：依帶進場的 6 招算出最合的套卡、核心聖物與詞條，列出還缺什麼、去哪一關打，再挑一件當「下一個目標」。只看不改存檔。
// 純邏輯；身上的卡、孔位、掉落關卡由主程式算好帶進來（gear）：
//   gear = { worn 生效的卡, album 卡冊 { 卡: 張數 }, holes { 部位: 孔數 }, compound(卡) 插哪個部位, spots(卡) [{ stage, name, mob, gain 一場大約幾張 }]（只列打得到的關卡）,
//            relic(聖物) { name, icon, worn, owned, spots [{ stage, name }], from [關卡名稱] }, affixes 身上的詞條代號（一條一筆）, next 下一個還沒打贏的關卡 { stage, name }，harder 關卡都打贏後，還沒撐過的下一波 { stage, name, level } }
import { taggedCards, tagsOf } from "../data/card-tags.js";
import { BONDS } from "./bonds.js";
import { routeTags } from "./card-panel.js";
import { TREES } from "./data.js";
import { STEPS } from "./styles.js";
import { pathKit, WHEELS } from "./wheel.js";

/** 不在任何推薦流派裡的招，看它的打法與小星適合哪種風格。 */
const RULE = { field: "area", burst: "area", pull: "area", walk: "area", spread: "double", echo: "double", multi: "double", after: "cast", every: "cast", refresh: "cast", still: "cast", sustain: "cast", hurt: "counter", leech: "counter", cull: "crit", expose: "crit", blink: "crit", kill: "crit" };
const SMALL = { a: "area", n: "double", c: "cast" };
/** 招式越高階打得越痛，看得越重。 */
const TIER = [0, .5, .7, 1];
/** 每種風格值得找的裝備詞條。 */
const AFFIX = { double: ["cd", "area"], cast: ["cd", "int"], area: ["area", "cd"], stun: ["cd", "area"], freeze: ["area", "hp"], dot: ["area", "cd"], crit: ["crit", "pierce"], counter: ["hp", "armor"], summon: ["cd", "area"] };
export const AFFIX_NAMES = Object.freeze({ cd: ["冷卻", "cooldown"], int: ["智力", "INT"], area: ["範圍", "area"], hp: ["最大 HP", "max HP"], crit: ["暴擊", "critical"], pierce: ["穿透", "pierce"], armor: ["防禦", "armor"] });

/** 這組招式合哪幾種風格 [[標籤, 分數]…]，由高到低；沒改過招式就和流派推薦的套卡一樣。 */
export function kitTags(job, kit, path) {
  const { arms, picks } = WHEELS[job], { routes, skills } = TREES[job], score = new Map(arms.map(tag => [tag, 0]));
  const add = (tag, n) => { if (score.has(tag)) score.set(tag, score.get(tag) + n); };
  // 帶的招和哪條流派越像，越照那條流派找。
  const has = new Set(kit.map(([id]) => id)), tier = id => TIER[skills.find(s => s[2] === id)[1]];
  for (const r of routes) {
    const own = [...new Set(r.targets.map(t => t.slice(0, -2)))], sum = list => list.reduce((n, id) => n + tier(id), 0), like = sum(own.filter(id => has.has(id))) / sum(own);
    picks[r.key].forEach((tag, i) => add(tag, like ** 3 * (r.key === path ? 16 : 8) * [4, 3, 1, 0][i]));
  }
  for (const [id, end] of kit) {
    const row = skills.find(s => s[2] === id), weight = TIER[row[1]], used = routes.filter(r => r.targets.some(t => t.slice(0, -2) === id));
    for (const r of used) picks[r.key].forEach((tag, i) => add(tag, weight * [4, 3, 1, 0][i] / used.length));
    if (used.length) continue;
    const rules = row[end === "b" ? 5 : 4].slice(2).map(rule => RULE[rule[0]]).filter(Boolean);
    for (const tag of rules) add(tag, weight * 2 / rules.length);
    for (const kind of row[3]) if (SMALL[kind]) add(SMALL[kind], weight * .5);
  }
  const list = [...score].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]), same = kit.length && JSON.stringify(kit) === JSON.stringify(pathKit(job, path));
  if (!same) return list;
  const first = routeTags(job, path);
  return [...first.map(tag => [tag, score.get(tag)]), ...list.filter(([tag]) => !first.includes(tag))];
}
/** 帶著的招式配得上的核心聖物；目前流派的排前面，其餘照招式階級。 */
export function kitRelics(job, kit, path) {
  const tier = id => TREES[job].skills.find(s => s[2] === id)[1], has = new Set(kit.map(([id]) => id));
  return Object.entries(BONDS[job] ?? {}).filter(([, b]) => has.has(b.skill)).sort(([a, x], [b, y]) => (b === path) - (a === path) || tier(y.skill) - tier(x.skill)).map(([, b]) => b);
}
export const kitAffixes = tags => [...new Set(tags.flatMap(tag => AFFIX[tag]))].slice(0, 3);

/** 一種套卡的現況。holes 是這組能用的孔；回傳用掉的孔讓副流派扣掉。 */
function setPlan(tag, gear, holes, goal) {
  const worn = new Set(gear.worn.filter(id => tagsOf(id).includes(tag))), own = taggedCards(tag).filter(id => worn.has(id) || gear.album[id] > 0), used = {};
  let can = 0;
  for (const id of own) { const at = gear.compound(id); if (can < goal && (used[at] ?? 0) < (holes[at] ?? 0)) { used[at] = (used[at] ?? 0) + 1; can++; } }
  const have = Math.min(goal, worn.size), step = STEPS.filter(n => n <= goal), next = step.find(n => n > have) ?? 0, need = step.find(n => n > can) ?? 0;
  const fits = id => (used[gear.compound(id)] ?? 0) < (holes[gear.compound(id)] ?? 0), lack = need ? taggedCards(tag).filter(id => !own.includes(id)) : [];
  // 孔位都滿時照樣列出來，先收集起來。
  const full = lack.length > 0 && !lack.some(fits);
  // 每一關能補到幾張：同一關缺的卡越多、越好掉越前面。
  const stages = new Map();
  for (const id of full ? lack : lack.filter(fits)) for (const spot of gear.spots(id)) {
    const at = stages.get(spot.stage) ?? { stage: spot.stage, name: spot.name, gain: 0, cards: [] };
    if (!at.cards.some(c => c.id === id)) { at.gain += Math.min(1, spot.gain); at.cards.push({ id, gain: spot.gain }); }
    stages.set(spot.stage, at);
  }
  const where = [...stages.values()].sort((a, b) => b.gain - a.gain).slice(0, 2);
  for (const at of where) at.cards.sort((a, b) => b.gain - a.gain);
  return { tag, goal, have, can, next, need, where, full, used };
}

/** 整組建議。副流派只用主流派剩下的孔。 */
export function adviseKit({ job, kit, path }, gear) {
  const tags = kitTags(job, kit, path).slice(0, 2).map(([tag]) => tag);
  const main = tags[0] && setPlan(tags[0], gear, gear.holes, 6), left = { ...gear.holes };
  if (main) for (const [at, n] of Object.entries(main.used)) left[at] -= n;
  const side = tags[1] && setPlan(tags[1], gear, left, 4);
  return {
    sets: [main, side].filter(Boolean),
    relics: kitRelics(job, kit, path).slice(0, 2).map(bond => ({ bond, ...gear.relic(bond.item) })),
    affixes: kitAffixes(tags).map(stat => ({ stat, count: gear.affixes.filter(s => s === stat).length })),
  };
}

/**
 * 下一個目標，只挑一件：{ kind, stage 要去的關卡, … }，都做完回傳 null。
 * 手上就有的先穿上，套卡湊到 2 張後先把關卡推完，再回頭刷核心聖物、套卡 4 張、副流派、6 張，最後留下來多撐幾波。
 */
export function nextGoal(advice, gear) {
  const push = gear.next && { kind: "stage", ...gear.next }, harder = gear.harder && { kind: "level", ...gear.harder };
  if (!advice) return push || harder || null;
  const [main, side] = advice.sets, relic = advice.relics[0];
  const wear = set => set && set.next && set.can >= set.next && { kind: "wear", tag: set.tag, count: set.can };
  const card = (set, upTo) => set && set.need && set.need <= upTo && !set.full && set.where[0] && { kind: "card", tag: set.tag, count: set.need - set.can, step: set.need, stage: set.where[0].stage, name: set.where[0].name };
  return relic?.owned && !relic.worn && { kind: "relic-wear", item: relic.bond.item, name: relic.name }
    || wear(main) || card(main, 2) || push
    || relic && !relic.owned && relic.spots[0] && { kind: "relic", item: relic.bond.item, relic: relic.name, stage: relic.spots[0].stage, name: relic.spots[0].name }
    || card(main, 4) || wear(side) || card(side, 4) || card(main, 6) || harder || null;
}
