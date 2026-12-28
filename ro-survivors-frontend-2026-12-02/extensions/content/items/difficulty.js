// 進場難度：普通、困難、惡夢、地獄四級，取代原本的五條拉桿與四項挑戰。
// 怪物數量與事件數量固定，越高級怪物越強、頭目越難，戰利品照倍率增加。只負責資料與計算，畫面共用同一份。
import { MVP_CARD, mvpCardRate } from "./drop-rates.js";

const PLAIN = Object.freeze({ count: 1, damage: 1, hp: 1, speed: 1, events: 1, bossUp: 0, revenge: 0, totem: 0, caster: 0 });
/** foe 是怪物的倍率，boss 是頭目另外再乘的倍率，gs 是建議裝備分數的倍率。 */
export const LEVELS = Object.freeze([
  { key: "normal", zh: "普通", en: "Normal", pt: "Normal", loot: 1, gs: 1, foe: {}, boss: { hp: 1, dmg: 1 } },
  { key: "hard", zh: "困難", en: "Hard", pt: "Difícil", loot: 1.3, gs: 1.15, foe: { damage: 1.25, bossUp: 1 }, boss: { hp: 1, dmg: 1 } },
  { key: "nightmare", zh: "惡夢", en: "Nightmare", pt: "Pesadelo", loot: 1.6, gs: 1.35, foe: { damage: 1.6, hp: 1.35, speed: 1.05, bossUp: 1, revenge: 1, totem: 1 }, boss: { hp: 1, dmg: 1 } },
  { key: "hell", zh: "地獄", en: "Hell", pt: "Inferno", loot: 2, gs: 1.6, foe: { damage: 2.2, hp: 1.8, speed: 1.1, bossUp: 1, revenge: 1, totem: 1, caster: 1 }, boss: { hp: 1.35, dmg: 1.25 } },
].map(row => Object.freeze({ ...row, foe: Object.freeze({ ...PLAIN, ...row.foe }), boss: Object.freeze(row.boss) })));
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

/** T3 起的裝備品質：普通怪掉到傳說以上的機率（探索 0）。要和主程式的 rollT3GearQuality 一致。 */
export const checksOf = difficulty => ["bossUp", "revenge", "totem", "caster"].filter(key => difficulty[key] === 1).length;
export function topGear(checks) {
  const w = [30, 25, 20, 15, 10].map((weight, k) => weight * (1 + .075 * checks) ** k);
  return (w[3] + w[4]) / w.reduce((a, b) => a + b, 0);
}
