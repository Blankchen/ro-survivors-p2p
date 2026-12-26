// 職業強弱調整：同樣的裝備配到最好時，各職業打王與清怪的輸出要在差不多的範圍。
// 數字由 tests/build-search.mjs 的量測換算（打王占六成、清怪占四成），重新量過再改。只影響一般關卡，不影響對戰。
import { thirdOptions, thirdState } from "./state.js";

const RAMP_LEVEL = 70;
/** [二轉（進階）, 三轉分支 1, 分支 2, 分支 3] 的傷害倍率。 */
export const JOB_POWER = Object.freeze({
  arch_bishop: [1.05, 1.1, 1.1, 1.15],
  genetic: [0.9, 1.05, 0.95, 0.85],
  guillotine_cross: [0.9, 0.8, 0.8, 0.75],
  kagerou: [0.95, 1, 1, 0.9],
  mechanic: [1, 1.05, 1.15, 1.1],
  minstrel: [1.4, 1.35, 1.4, 1.25],
  ranger: [1.5, 1.4, 1.25, 1.25],
  rebellion: [1.5, 1.2, 1, 1.3],
  royal_guard: [0.9, 1, 0.95, 1.15],
  rune_knight: [0.9, 1.2, 1.05, 1.1],
  shadow_chaser: [0.9, 0.9, 0.95, 0.95],
  sorcerer: [0.9, 0.85, 0.85, 0.85],
  soul_reaper: [1.5, 1, 1, 0.85],
  star_emperor: [1.7, 0.9, 0.95, 1.2],
  super_novice: [1, 0.9],
  sura: [1, 1.1, 1.1, 0.9],
  warlock: [0.9, 0.85, 0.85, 0.85],
});

/** 三轉看點數最多的分支；還沒轉職或還沒配點的看二轉那一格，並隨等級到 70 級才完全生效，前期關卡不受影響。
 * 一轉可以直接走的只有超級初心者，那一格是 1，所以一轉沒有調整。 */
export function jobPower(character) {
  if (!character || character.pvpWeapon || character.warTalentIds) return 1;
  const state = thirdState(character), id = state?.def.id ?? thirdOptions(character)[0]?.id, row = JOB_POWER[id];
  if (!row) return 1;
  if (state?.style) return state.style.power;
  if (!state?.spent) return 1 + (row[0] - 1) * Math.min(1, (character.level || 1) / RAMP_LEVEL);
  const spent = state.def.branches.map(branch => branch.nodes.reduce((sum, n) => sum + (state.talents[n.id] ?? 0), 0));
  return row[1 + spent.indexOf(Math.max(...spent))];
}
export function applyBalance(character, { stats }) {
  const power = jobPower(character);
  if (power !== 1) stats.push(s => { s.damageMult *= power; });
}
