// 大星盤的強度：一二轉的成長曲線與各職業的微調，由 tests/board-balance.mjs 量出來。純資料。
/** 一二轉隨職業等級補上的底子（原本由天賦給），0～1；三轉是 1。 */
export const growOf = ({ tier, level }) => tier === 3 ? 1 : tier === 2 ? .15 + .35 * Math.min(100, level) / 100 : .15 * Math.min(50, level) / 50;
/** 招式傷害的微調 { 路線: { 轉: [起點, 中間, 最後] } }，中間照等級內插；沒列的是 1。 */
export const TUNE = Object.freeze({
  rune_knight: { 1: [0.719, 0.579, 0.522], 2: [0.739, 0.87, 0.359], 3: [0.962, 1.23, 1.365] },
  mechanic: { 1: [0.854, 0.437, 0.379], 2: [0.359, 0.494, 0.196], 3: [0.679, 0.822, 1.177] },
  guillotine_cross: { 1: [0.332, 0.575, 0.291], 2: [0.455, 0.773, 0.39], 3: [0.792, 0.753, 1.058] },
  ranger: { 1: [0.591, 0.66, 0.451], 2: [0.469, 0.543, 0.192], 3: [0.739, 0.867, 1.1] },
  warlock: { 1: [0.85, 0.65, 0.55], 2: [1.192, 1.53, 0.599], 3: [0.802, 0.841, 1.118] },
  arch_bishop: { 1: [0.607, 0.521, 0.365], 2: [0.513, 0.28, 0.182], 3: [0.69, 0.87, 1.02] },
  kagerou: { 1: [1.55, 0.965, 0.881], 2: [0.465, 0.4, 0.221], 3: [0.77, 0.697, 1.15] },
  rebellion: { 1: [0.759, 0.688, 0.513], 2: [0.287, 0.227, 0.13], 3: [0.688, 0.776, 0.984] },
  star_emperor: { 1: [0.922, 0.854, 0.528], 2: [0.702, 0.515, 0.381], 3: [0.753, 1.076, 1.237] },
  royal_guard: { 2: [0.894, 0.837, 0.44], 3: [0.832, 0.921, 1.022] },
  sorcerer: { 2: [2.655, 2.139, 0.756], 3: [0.667, 0.835, 0.991] },
  minstrel: { 2: [0.402, 0.413, 0.146], 3: [0.732, 0.802, 0.885] },
  sura: { 2: [0.307, 0.408, 0.372], 3: [0.877, 0.864, 1.106] },
  shadow_chaser: { 2: [0.67, 0.735, 0.333], 3: [0.787, 0.842, 1.107] },
  genetic: { 2: [0.65, 1.092, 0.316], 3: [0.72, 0.884, 1.154] },
  soul_reaper: { 2: [0.545, 0.575, 0.418], 3: [0.634, 0.623, 0.923] },
  super_novice: { 3: [0.72, 0.947, 1.102] },
});
/** 單招另外調。火牆對站著不動的木樁每一下都中，量起來特別高；不單獨壓低，其他招會跟著被壓到沒傷害（一轉法師第一關打不過）。 */
const SKILL = Object.freeze({ warlock: { 1: { fire_wall: .35 } } });
/** 三轉：和改版前比落差太大的路線，調它主要靠的那幾招。 */
export const THIRD = Object.freeze({
  warlock: { third_comet: 1.09, third_summon_spheres: 0.72, advanced_magic_crasher: 0.92 },
  guillotine_cross: { third_cross_impact: 0.64, third_dark_claw: 1.2, advanced_soul_rend: 1.15, third_rolling_cutter: 1.1, sonic_blow: 0.94 },
  rune_knight: { third_hundred_spear: 0.84, third_ignition_break: 1.58, third_wind_cutter: 0.63, pierce: 0.9, bowling_bash: 1.6, auto_counter: 0.75, brandish_spear: 0.75, third_dragon_breath: 1.09 },
  ranger: { third_arrow_storm: 1.17, third_electric_shocker: 1.25, advanced_sharpshot: 1.46, third_warg_strike: 0.6, third_aimed_bolt: 0.69, advanced_falcon_assault: 0.71, blitz_beat: 0.78, phantasmic_arrow: 1.23, third_cluster_bomb: 0.75, third_fear_breeze: 1.05, claymore_trap: 0.93, advanced_freezing_trap: 0.89 },
  arch_bishop: { third_adoramus: 1.6, third_oratio: 0.6, third_judex: 0.6, third_epiclesis: 0.6, magnus_exorcismus: 0.6, advanced_lex_aeterna: 1.6, third_highness_heal: 0.6, advanced_basilica: 0.6, holy_light: 0.6 },
  sura: { third_skynet_blow: 0.6, third_tiger_cannon: 1.58, advanced_chain_crush: 1.35, asura_strike: 0.78, advanced_glacier_fist: 0.87, advanced_palm_strike: 0.79, combo_finish: 0.84, advanced_investigate: 1.09, third_rampage_blaster: 0.84, finger_offensive: 0.94 },
  genetic: { third_cart_tornado: 0.75, third_acid_demonstration: 1.6, third_spore_explosion: 0.73, advanced_acid_bomb: 1.48, acid_terror: 1.09, third_hells_plant: 0.61, advanced_cultivation: 0.75, summon_flora: 0.8, demonstration: 0.85, advanced_sphere_mine: 0.9, third_cart_cannon: 0.88 },
  sorcerer: { third_elemental_spirit: 0.64, third_diamond_dust: 1.24, third_varetyr_spear: 0.67, third_psychic_wave: 1.3, earth_spike: 0.67, advanced_mind_breaker: 1.11, third_fire_walk: 0.67, third_vacuum_extreme: 0.88, heavens_drive: 0.74, volcano: 0.86, firebolt: 1.6, coldbolt: 1.6 },
  minstrel: { third_severe_rainstorm: 0.95, third_great_echo: 0.6, third_reverberation: 0.81, arrow_vulcan: 0.6, third_metallic_sound: 1.58, advanced_marionette: 1.3, dissonance: 1.29, advanced_tarot: 1.6 },
  kagerou: { third_spirit_charm: 1.13, third_kunai_explosion: 1.36, huuma: 0.6, lightning_strike: 1.17, flaming_petals: 1.12, third_kunai_splash: 0.78, kunai: 0.84, shuriken: 0.81, third_cross_slash: 0.94, third_swirling_petal: 0.88 },
  rebellion: { third_fire_dance: 0.6, third_round_trip: 1.6, third_crimson_marker: 0.79, rapid_shower: 1.2, spread_attack: 0.82, tracking: 1.39, triple_action: 1.34, third_howling_mine: 0.71, third_hammer_of_god: 0.9, ground_drift: 0.9, third_dragon_tail: 0.81 },
  royal_guard: { third_genesis_ray: 1.29, third_earth_drive: 1.07, grand_cross: 1.04, advanced_martyr: 0.94, third_cannon_spear: 0.89, advanced_pressure: 0.94 },
  mechanic: { third_arms_cannon: 1.05, third_silver_sniper: 0.85 },
  shadow_chaser: { third_feint_bomb: 0.77, graffiti: 0.87, third_fatal_menace: 1.23, back_stab: 1.04, raid: 1.06 },
  soul_reaper: { third_eswhoo: 0.88, third_curse_explosion: 1.05, third_soul_curse: 1.05, counter_kick: 1.06, third_soul_explosion: 1.05, estun: 1.04 },
  star_emperor: { third_star_emperor_advent: 1.17, third_flash_kick: 1.06, third_nova_explosion: 0.83, counter_kick: 1.1, full_moon_kick: 0.93 },
});
export const skillTune = ({ id, tier }, skill) => (tier === 3 ? THIRD[id]?.[skill] : SKILL[id]?.[tier]?.[skill]) ?? 1;
const END = { 1: 50, 2: 100, 3: 70 };
export function tuneOf({ id, tier, level }) {
  const row = TUNE[id]?.[tier];
  if (!row) return 1;
  const at = Math.min(1, Math.max(0, level - 1) / (END[tier] - 1)) * (row.length - 1), i = Math.min(row.length - 2, Math.floor(at));
  return row.length < 2 ? row[0] : row[i] + (row[i + 1] - row[i]) * (at - i);
}
