// 進場難度：普通、困難、惡夢、地獄四級。越高級怪物越強，頭目打法不同，而且各有只在那一級才有的戰利品。
// 只負責資料與計算，畫面共用同一份；頭目的招式在 stages/boss-forms.js。
import { MVP_CARD, mvpCardRate } from "./drop-rates.js";
import { PRIME_CHANCE } from "./prime.js";

const PLAIN = Object.freeze({ count: 1, damage: 1, hp: 1, speed: 1, events: 1, bossUp: 0, revenge: 0, totem: 0, caster: 0 });
/**
 * foe 是怪物的倍率，boss 是頭目另外再乘的倍率，gs 是建議裝備分數的倍率，checks 是 T3 起裝備品質的加成格數。
 * 打法逐級累加：foe.bossUp 頭目多一招，form 半血後換一套打法，twin 兩隻頭目一起上。
 * 掉落逐級累加：step 裝備高幾階，prime 極品詞條機率，twice 出現極品時是雙極品的機率，relic 打贏時任何關卡都有的聖物機率。
 */
export const LEVELS = Object.freeze([
  { key: "normal", zh: "普通", en: "Normal", pt: "Normal", loot: 1, gs: 1, checks: 0, foe: {}, boss: { hp: 1, dmg: 1 }, step: 0, prime: PRIME_CHANCE, twice: 0, relic: 0 },
  { key: "hard", zh: "困難", en: "Hard", pt: "Difícil", loot: 1.3, gs: 1.15, checks: 1, foe: { damage: 1.25, bossUp: 1 }, boss: { hp: 1, dmg: 1 }, step: 1, prime: PRIME_CHANCE, twice: 0, relic: 0 },
  { key: "nightmare", zh: "惡夢", en: "Nightmare", pt: "Pesadelo", loot: 1.6, gs: 1.35, checks: 3, foe: { damage: 1.6, hp: 1.35, speed: 1.05, bossUp: 1 }, boss: { hp: 1, dmg: 1 }, form: true, step: 1, prime: .15, twice: 0, relic: .12 },
  { key: "hell", zh: "地獄", en: "Hell", pt: "Inferno", loot: 2, gs: 1.6, checks: 4, foe: { damage: 2.2, hp: 1.8, speed: 1.1, bossUp: 1 }, boss: { hp: 1.1, dmg: 1.2 }, form: true, twin: true, step: 1, prime: .15, twice: 1 / 3, relic: .18 },
].map(row => Object.freeze({ form: false, twin: false, ...row, foe: Object.freeze({ ...PLAIN, ...row.foe }), boss: Object.freeze(row.boss) })));
export const HELL = LEVELS.length - 1;
export const MVP_LEVEL_MAX = .25; // 分級難度的 MVP 卡片機率上限

const isLevel = value => Number.isInteger(value) && value >= 0 && value < LEVELS.length;
/** 這一場的難度級；沒有分級（舊的未完成對局、劇情、大型遠征）傳回 null。 */
export const levelOf = difficulty => isLevel(difficulty?.level) ? LEVELS[difficulty.level] : null;
/** 把難度級展開成怪物的倍率。簡單模式一律是普通級；level 不是有效的數字就拿掉，照原本的欄位。 */
export function applyLevel(difficulty) {
  if (difficulty.level === undefined) return difficulty;
  if (!isLevel(difficulty.level)) { delete difficulty.level; return difficulty; }
  if (difficulty.easy === 1) difficulty.level = 0;
  return Object.assign(difficulty, LEVELS[difficulty.level].foe);
}
/** 玩家存下來的選項：以前存的是拉桿，一律從普通開始。 */
export const chosenLevel = saved => ({ ...saved, level: isLevel(saved?.level) ? saved.level : 0 });

export const levelMvpRate = (tier, difficulty, extra = 1) => Math.min(MVP_LEVEL_MAX, mvpCardRate(tier, levelOf(difficulty).loot * extra));
export const MVP_MAX = MVP_CARD.max;

/** T3 起的裝備品質加成格數；沒有分級的舊對局數它勾了幾項條件。 */
export const checksOf = difficulty => levelOf(difficulty)?.checks ?? ["bossUp", "revenge", "totem", "caster"].filter(key => difficulty[key] === 1).length;
/** 普通怪掉到傳說以上的機率（探索 0）。要和主程式的 rollT3GearQuality 一致。 */
export function topGear(checks) {
  const w = [30, 25, 20, 15, 10].map((weight, k) => weight * (1 + .075 * checks) ** k);
  return (w[3] + w[4]) / w.reduce((a, b) => a + b, 0);
}
/** 掉落裝備高幾階、極品詞條怎麼擲。沒有分級的照普通。 */
export const lootStep = difficulty => levelOf(difficulty)?.step ?? 0;
export const primeOdds = difficulty => { const { prime, twice } = levelOf(difficulty) ?? LEVELS[0]; return { chance: prime, twice }; };

const percent = value => `${Math.round(value * 100)}%`;
/** 這一級頭目怎麼打。text(英, 中, 葡)；twin 是第二隻主王的名字。 */
export function playLines(row, text, twin = "") {
  return [
    ...(row.foe.bossUp ? [text("Bosses gain a new attack", "頭目多一招新攻擊", "Chefes ganham um novo ataque")] : []),
    ...(row.form ? [text("Below half HP they switch to a different set of attacks", "頭目半血後換一套打法", "Abaixo de metade do HP trocam de ataques")] : []),
    ...(row.twin && twin !== null ? [text("Two bosses at once", "兩隻頭目一起上", "Dois chefes ao mesmo tempo") + (twin ? text(` (with ${twin})`, `（加上${twin}）`, ` (com ${twin})`) : "")] : []),
  ];
}
/** 這一級才有的戰利品。tier 是這一關的階級，省略就不寫幾階。 */
export function dropLines(row, text, tier) {
  return [
    ...(row.step ? [text("Gear one tier higher", "裝備高 1 階", "Equipamento um tier acima") + (tier ? text(` (tier ${tier + row.step})`, `（第 ${tier + row.step} 階）`, ` (tier ${tier + row.step})`) : "")] : []),
    ...(row.prime > PRIME_CHANCE ? [text(`Prime bonuses ${percent(row.prime)} (normally ${percent(PRIME_CHANCE)})`, `極品詞條 ${percent(row.prime)}（普通 ${percent(PRIME_CHANCE)}）`, `Bônus supremo ${percent(row.prime)} (normal ${percent(PRIME_CHANCE)})`)] : []),
    ...(row.relic ? [text("Any stage boss can drop a relic", "每一關的主王都有機會掉聖物", "O chefe de qualquer fase pode soltar relíquia")] : []),
    ...(row.twice ? [text("Double prime gear, found only here", "雙極品裝備，只有這裡會掉", "Equipamento supremo duplo, só aqui"), text("First win on each stage: a relic you do not have", "每關第一次打贏，送一件還沒有的聖物", "Primeira vitória em cada fase: uma relíquia que falta")] : []),
  ];
}

/**
 * 解鎖：每一關各自從普通往上開，紀錄放在共用倉庫的 levels（{ 關卡: 打贏的最高級 }），所有角色共用。
 * 以前打贏的關卡沒有紀錄，算普通打贏；只用簡單打贏的記 -1，還是要先打贏普通。
 */
export const beatenLevel = (levels, stage, cleared) => levels?.[stage] ?? (cleared ? 0 : -1);
export const openLevel = (levels, stage, cleared) => Math.min(HELL, beatenLevel(levels, stage, cleared) + 1);
/** 打贏後入帳。before 是打贏之前的 beatenLevel；first 是第一次打贏地獄，opened 是這次新開放的等級。 */
export function recordLevel(levels, stage, difficulty, before) {
  if (!levelOf(difficulty)) return null;
  const won = difficulty.easy === 1 ? -1 : difficulty.level, best = Math.max(before, won);
  return { levels: levels?.[stage] === best ? levels : { ...levels, [stage]: best }, first: won === HELL && before < HELL,
    opened: best > before && best < HELL ? best + 1 : null };
}
export const validLevels = levels => levels !== null && typeof levels === "object" && !Array.isArray(levels) &&
  Object.entries(levels).every(([stage, level]) => /^\w{1,40}$/.test(stage) && (level === -1 || isLevel(level)));
