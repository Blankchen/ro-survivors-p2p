// 深淵：打完最後一章後開放，用現有關卡一層一層往上打，沒有上限。
// 每一層的地圖與條件只由層數算出，所以大家的第 N 層都一樣，可以和朋友比。
// 一場壓在五分鐘左右：波次、頭目的時間減半，經驗加倍補回來；打主王有時限，時間到就算失敗。
import { RULES, seeded, shuffled } from "./weekly.js";

export const STAGES = Object.freeze(["c2_nif", "c3_amatsu", "c3_gefenia", "c3_thor", "c3_thanatos", "c4_juperos", "c4_kiel", "c4_biolab", "c5_sograt", "c5_anthell", "c5_sphinx", "c5_rift",
  "bd1_ma_fild", "bd1_ma_hosp", "bd1_ma_lake", "bd1_marsh_f1", "bd1_marsh_b", "bd1_relic_b"]);
export const UNLOCK = "bd1_relic_b";
export const MAX_FLOOR = 999;
/** 打主王的時限（相對於一般關卡）。 */
const CLOCK = .8;
/** 第 1 層的主王血量與每層倍率；血量、傷害都對齊這條線，不受抽到哪張圖影響。 */
export const LINE = Object.freeze({ mvpHp: 1.2e7, hp: 1.12, mobHp: 1.07, damage: 1.035 });
export const isFloor = n => Number.isSafeInteger(n) && n >= 1 && n <= MAX_FLOOR;

const stageOf = floor => {
  const size = STAGES.length, round = Math.floor((floor - 1) / size), order = shuffled(STAGES, seeded(round + 7e6));
  if (order[0] === shuffled(STAGES, seeded(round - 1 + 7e6)).at(-1)) [order[0], order[1]] = [order[1], order[0]];
  return order[(floor - 1) % size];
};
/** 這一層的地圖、條件與第二隻主王。每 5 層多一個條件，最多 4 個；5 的倍數層固定是雙王。 */
export function floorOf(floor) {
  const random = seeded(floor + 9e6), stage = stageOf(floor), twin = floor % 5 === 0, groups = new Set(), rules = [];
  const count = Math.min(4, Math.floor(floor / 5)) - (twin ? 1 : 0);
  for (const id of shuffled(Object.keys(RULES), random)) {
    if (rules.length >= count) break;
    if (groups.has(RULES[id].group)) continue;
    groups.add(RULES[id].group); rules.push(id);
  }
  const others = STAGES.filter(id => id !== stage);
  return { floor, stage, twin: twin ? others[Math.floor(random() * others.length)] : null, rules: Object.keys(RULES).filter(id => rules.includes(id)) };
}

/** 戰鬥倍率。ease 是這一關自己的倍率（主王血量、主王換算後的基礎血量、傷害），除掉之後才對得齊。 */
export function abyssChallenge(floor, stage, { mvpHp, damage = 1 }) {
  if (!isFloor(floor)) return null;
  const now = floorOf(floor);
  if (now.stage !== stage) return null;
  const mods = { hurt: 1, time: CLOCK, bossHp: 1, bossDamage: 1, bossSpeed: 1, cadence: 1, hordes: 1, elites: 1, mobSpeed: 1 };
  for (const id of now.rules) for (const key in mods) mods[key] *= RULES[id][key] ?? 1;
  const up = floor - 1, hit = LINE.damage ** up / damage;
  mods.bossHp *= LINE.mvpHp * LINE.hp ** up / mvpHp * (now.twin ? .65 : 1);
  return { ...now, ...mods, abyss: floor, bossDamage: mods.bossDamage * hit, mobDamage: hit, mobHp: LINE.mobHp ** up, noHeal: now.rules.includes("noHeal"), timed: true };
}

/** 把一般關卡的腳本改成深淵版：時間減半、怪更密、經驗加倍；雙王時多一隻別關的主王，數值照這一關。 */
export function abyssScript(script, twin, monsters) {
  const half = t => Math.round(t / 2), last = script.bosses.at(-1), { bossHp, bossStats, guests, ...rest } = script;
  const stats = { ...bossStats };
  if (twin) {
    const { level, hp, damage, exp } = { ...monsters[last.id], ...bossStats?.[last.id] };
    stats[twin] = { level, damage, exp, hp: bossStats?.[last.id] ? hp : Math.round((bossHp?.[last.id] ?? hp) * .95) };
  }
  const out = {
    ...rest, ...(bossHp ? { bossHp } : {}), bossStats: stats, runLength: half(script.runLength), gemExp: (script.gemExp ?? 1) * 2,
    waves: script.waves.map(wave => ({ ...wave, from: half(wave.from), to: half(wave.to), perSecond: wave.perSecond * 1.25 })),
    bosses: [...script.bosses.slice(0, -1).map(boss => ({ ...boss, t: half(boss.t) })), ...(twin ? [{ id: twin, t: half(last.t) }] : []), { ...last, t: half(last.t) }],
    ...(script.ramp ? { ramp: { ...script.ramp, full: half(script.ramp.full), ...(script.ramp.early ? { early: { ...script.ramp.early, until: half(script.ramp.early.until) } } : {}) } } : {}),
    ...(script.areas ? { areas: script.areas } : {}),
  };
  return Object.defineProperty(out, "base", { value: script });
}

/** 時限剩多少決定跳幾層：剩六成以上 3 層、三成以上 2 層，其餘 1 層。 */
export const climb = left => left >= .6 ? 3 : left >= .3 ? 2 : 1;
export const nextFloor = record => Math.min(MAX_FLOOR, Math.max(1, record?.next ?? 1));
/** 獎勵倍率：越高層通貨石越多，最多 5 倍。 */
export const lootOf = floor => Math.min(5, 1 + .1 * (floor - 1));
/** 通關入帳。每跨過一個 5 的倍數，送一件還沒收集到的聖物（relics 是件數）。 */
export function settle(record, floor, left, name) {
  const best = record?.best ?? 0, up = climb(left), improved = floor > best;
  return { up, improved, relics: improved ? Math.floor(floor / 5) - Math.floor(best / 5) : 0,
    record: { best: Math.max(best, floor), next: Math.min(MAX_FLOOR, Math.max(nextFloor(record), floor + up)), name: improved ? name : record.name } };
}
/** 存檔檢查。 */
export const validRecord = r => r !== null && typeof r === "object" && Number.isSafeInteger(r.best) && r.best >= 0 && r.best <= MAX_FLOOR && isFloor(r.next) && typeof r.name === "string";
