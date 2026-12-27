// 聖物與職業星盤的搭配：點亮指定的招式並穿上這件聖物，那一招就多一種打法。聖物原本的特效照舊。
// 每條推薦路線一件核心聖物；want 是這條路線該找的詞條與卡片。規則寫法見 ../jobs/rules.js。純資料，不匯入主程式。
import { litSkills } from "./chart.js";

const T = "third_", A = "advanced_";
const row = (item, skill, zh, en, want, ...rules) => Object.freeze({ item, skill, zh, en, want, rules });
export const BONDS = Object.freeze({
  guillotine_cross: {
    blade: row(2475, T + "rolling_cutter", "風刃步", "Gale Blades", ["範圍、冷卻、最大 HP", "area, cooldown, max HP"], ["walk", 130, T + "cross_ripper_slasher", .5]),
    execute: row(1291, T + "cross_impact", "分身斬", "Shadow Clone", ["暴擊、穿透、冷卻", "critical, pierce, cooldown"], ["echo", T + "cross_impact", .6, .4]),
    venom: row(1237, T + "poison_smoke", "毒屍爆", "Toxic Remains", ["範圍、冷卻、移動速度", "area, cooldown, movement speed"], ["burst", T + "poison_smoke", .15], ["kill", 1, T + "poison_smoke", "venom_dust", .6]),
  },
  warlock: {
    comet: row(1614, T + "comet", "碎星", "Shattered Star", ["範圍、詠唱、智力", "area, casting, INT"], ["multi", T + "comet", 3, .15]),
    sphere: row(2648, T + "summon_spheres", "元素共鳴", "Elemental Resonance", ["暴擊、冷卻、智力", "critical, cooldown, INT"], ["spread", T + "summon_spheres", 2, .5]),
    frost: row(5548, T + "jack_frost", "血霜", "Bloodfrost", ["範圍、最大 HP、減傷", "area, max HP, damage reduction"], ["hurt", 2, T + "jack_frost", .6]),
  },
  rune_knight: {
    spear: row(1411, T + "hundred_spear", "先鋒連槍", "Vanguard Thrusts", ["暴擊、穿透、冷卻", "critical, pierce, cooldown"], ["echo", T + "hundred_spear", .5, .3]),
    rune: row(2621, T + "ignition_break", "巨力符文", "Titanic Runes", ["範圍、冷卻、力量", "area, cooldown, STR"], ["burst", T + "ignition_break", .1], ["pull", T + "ignition_break", 260]),
    dragon: row(2375, T + "dragon_breath", "不滅龍焰", "Undying Flame", ["最大 HP、減傷、範圍", "max HP, damage reduction, area"], ["hurt", 2.5, T + "dragon_breath", .4]),
  },
  ranger: {
    rain: row(2475, T + "arrow_storm", "疾風箭", "Gale Arrows", ["移動速度、範圍、最大 HP", "movement speed, area, max HP"], ["walk", 180, "arrow_shower", 1]),
    trap: row(5421, T + "cluster_bomb", "灼熱彈片", "Burning Shrapnel", ["範圍、冷卻、靈巧", "area, cooldown, DEX"], ["field", T + "cluster_bomb", .15]),
    warg: row(2645, T + "warg_strike", "月下狼嚎", "Moonlit Howl", ["暴擊、穿透、靈巧", "critical, pierce, DEX"], ["echo", T + "warg_strike", .5, .25]),
  },
  arch_bishop: {
    light: row(1551, T + "adoramus", "天啟之光", "Revealed Light", ["範圍、詠唱、智力", "area, casting, INT"], ["spread", T + "adoramus", 1, .1]),
    judge: row(5002, T + "judex", "王者裁決", "Sovereign Verdict", ["暴擊、冷卻、智力", "critical, cooldown, INT"], ["cull", T + "judex", .4, .5]),
    grove: row(2153, T + "epiclesis", "聖壁庇蔭", "Sheltering Grove", ["最大 HP、詠唱、智力", "max HP, casting, INT"], ["hurt", 2, T + "highness_heal", 1], ["echo", T + "epiclesis", 2, .4], ["buffs", T + "epiclesis", { reduction: .1 }, 6]),
  },
  sura: {
    web: row(2475, T + "skynet_blow", "疾風天羅", "Gale Net", ["移動速度、範圍、最大 HP", "movement speed, area, max HP"], ["pull", T + "skynet_blow", 300], ["walk", 200, A + "palm_strike", .5]),
    tiger: row(1846, T + "tiger_cannon", "破軍虎砲", "Armybreaking Tiger", ["暴擊、穿透、冷卻", "critical, pierce, cooldown"], ["echo", T + "tiger_cannon", .5, .3]),
    ki: row(5421, T + "rampage_blaster", "灼熱氣爆", "Burning Ki", ["範圍、冷卻、力量", "area, cooldown, STR"], ["burst", T + "rampage_blaster", .12]),
  },
  royal_guard: {
    lance: row(1471, T + "cannon_spear", "焚天砲", "Skyburning Cannon", ["暴擊、穿透、冷卻", "critical, pierce, cooldown"], ["field", T + "cannon_spear", .08], ["expose", T + "cannon_spear", .1, 5]),
    shield: row(2153, T + "shield_press", "聖壁反壓", "Sanctuary Press", ["最大 HP、減傷、範圍", "max HP, damage reduction, area"], ["hurt", 2, T + "shield_press", .4], ["echo", T + "shield_press", .5, .4]),
    holy: row(2375, T + "genesis_ray", "不滅聖光", "Undying Light", ["最大 HP、減傷、範圍", "max HP, damage reduction, area"], ["leech", T + "genesis_ray", .02], ["echo", T + "genesis_ray", 1, .25]),
  },
  mechanic: {
    cannon: row(1387, T + "arms_cannon", "撼地砲", "Earthshaking Shells", ["範圍、冷卻、力量", "area, cooldown, STR"], ["burst", T + "arms_cannon", .12]),
    turret: row(2621, T + "silver_sniper", "重裝砲台", "Heavy Turret", ["暴擊、穿透、冷卻", "critical, pierce, cooldown"], ["multi", T + "silver_sniper", 1, .3]),
    armor: row(2375, T + "neutral_barrier", "不滅裝甲", "Undying Armor", ["最大 HP、減傷、範圍", "max HP, damage reduction, area"], ["hurt", 2, "axe_tornado", .7], ["sustain", T + "neutral_barrier", 1]),
  },
  genetic: {
    cart: row(1308, T + "cart_tornado", "黃金推車", "Golden Cart", ["範圍、冷卻、力量", "area, cooldown, STR"], ["after", T + "cart_tornado", "zeny_rain", .8]),
    acid: row(5421, T + "acid_demonstration", "灼蝕", "Searing Acid", ["暴擊、穿透、冷卻", "critical, pierce, cooldown"], ["cull", T + "acid_demonstration", .5, .4]),
    plant: row(5548, T + "hells_plant", "血薔薇園", "Garden of Blood", ["最大 HP、減傷、範圍", "max HP, damage reduction, area"], ["leech", T + "hells_plant", .03], ["burst", T + "hells_plant", .12]),
  },
  sorcerer: {
    spirit: row(2648, T + "elemental_spirit", "精靈導師", "Spirit Mentor", ["暴擊、冷卻、智力", "critical, cooldown, INT"], ["spread", T + "elemental_spirit", 2, .25]),
    storm: row(1614, T + "psychic_wave", "星隕念波", "Starfall Wave", ["範圍、詠唱、智力", "area, casting, INT"], ["nth", T + "psychic_wave", 2, T + "varetyr_spear", .8]),
    field: row(2475, T + "fire_walk", "疾風火步", "Gale and Flame", ["移動速度、範圍、智力", "movement speed, area, INT"], ["walk", 220, "heavens_drive", .7]),
  },
  shadow_chaser: {
    menace: row(1237, T + "fatal_menace", "無光之刃", "Lightless Blade", ["暴擊、穿透、冷卻", "critical, pierce, cooldown"], ["echo", T + "fatal_menace", .5, .3]),
    trick: row(2524, T + "feint_bomb", "幻影誘餌", "Phantom Decoy", ["移動速度、範圍、最大 HP", "movement speed, area, max HP"], ["hurt", 2, T + "feint_bomb", .4]),
    copy: row(2648, T + "reproduce", "禁書", "Forbidden Tome", ["暴擊、冷卻、智力", "critical, cooldown, INT"], ["nth", T + "reproduce", 3, T + "reproduce", .7]),
  },
  minstrel: {
    rain: row(1744, T + "severe_rainstorm", "穿雲暴雨", "Cloudpiercing Storm", ["暴擊、穿透、靈巧", "critical, pierce, DEX"], ["after", T + "severe_rainstorm", "arrow_vulcan", .5]),
    echo: row(1912, T + "reverberation", "鎮魂共鳴", "Requiem", ["範圍、冷卻、靈巧", "area, cooldown, DEX"], ["echo", T + "reverberation", 1, .3]),
    song: row(2645, T + "metallic_sound", "月下獨奏", "Moonlight Solo", ["暴擊、穿透、靈巧", "critical, pierce, DEX"], ["echo", T + "metallic_sound", .4, .3]),
  },
  kagerou: {
    huuma: row(13308, T + "swirling_petal", "風神手裏劍", "Windgod Shuriken", ["範圍、冷卻、靈巧", "area, cooldown, DEX"], ["after", T + "swirling_petal", "huuma", .6]),
    kunai: row(5421, T + "kunai_explosion", "灼熱苦無", "Scorching Kunai", ["範圍、冷卻、力量", "area, cooldown, STR"], ["burst", T + "kunai_explosion", .12]),
    shadow: row(2524, T + "cross_slash", "幻影十字", "Phantom Cross", ["暴擊、穿透、冷卻", "critical, pierce, cooldown"], ["echo", T + "cross_slash", .5, .3]),
  },
  rebellion: {
    dance: row(13109, T + "fire_dance", "疾電槍舞", "Quickdraw Dance", ["範圍、冷卻、靈巧", "area, cooldown, DEX"], ["walk", 170, "rapid_shower", .8]),
    hunt: row(13175, T + "dragon_tail", "死線鎖定", "Deadeye Lock", ["暴擊、穿透、靈巧", "critical, pierce, DEX"], ["cull", T + "dragon_tail", .5, .4]),
    blast: row(13161, T + "howling_mine", "雷鳴地雷", "Thunderclap Mines", ["範圍、冷卻、靈巧", "area, cooldown, DEX"], ["burst", T + "howling_mine", .12]),
  },
  star_emperor: {
    sun: row(5421, T + "prominence_kick", "灼日", "Burning Sun", ["範圍、冷卻、力量", "area, cooldown, STR"], ["burst", T + "prominence_kick", .12]),
    moon: row(1866, T + "flash_kick", "修羅月影", "Warpath Moon", ["暴擊、穿透、冷卻", "critical, pierce, cooldown"], ["echo", T + "flash_kick", .5, .3]),
    star: row(5002, T + "star_emperor_advent", "帝王之星", "Star of the Sovereign", ["範圍、冷卻、力量", "area, cooldown, STR"], ["echo", T + "star_emperor_advent", 1, .3]),
  },
  soul_reaper: {
    esper: row(2475, T + "eswhoo", "疾風靈體", "Gale Spirits", ["移動速度、範圍、智力", "movement speed, area, INT"], ["walk", 200, "estin", .8]),
    curse: row(5548, T + "curse_explosion", "血咒", "Blood Curse", ["最大 HP、詠唱、智力", "max HP, casting, INT"], ["leech", T + "curse_explosion", .02], ["burst", T + "curse_explosion", .1]),
    reap: row(2648, T + "soul_explosion", "靈魂學識", "Lore of Souls", ["暴擊、冷卻、智力", "critical, cooldown, INT"], ["spread", T + "soul_explosion", 2, .3]),
  },
  super_novice: {
    blade: row(5002, T + "sn_breakthrough", "無冕之王", "Uncrowned King", ["暴擊、穿透、冷卻", "critical, pierce, cooldown"], ["echo", T + "sn_breakthrough", .5, .3]),
    spell: row(2648, "thunderstorm", "大賢者的功課", "Archmage's Homework", ["範圍、詠唱、智力", "area, casting, INT"], ["nth", "thunderstorm", 2, "soul_strike", 1]),
    tools: row(2645, "arrow_rain", "月下箭雨", "Moonlit Rain", ["範圍、冷卻、靈巧", "area, cooldown, DEX"], ["echo", "arrow_rain", .6, .3]),
  },
});
/** 一條路線的核心聖物，還沒設計的路線是 undefined。 */
export const bondOf = (job, route) => BONDS[job]?.[route];
/** 這件聖物的所有搭配：[職業, 路線, 內容]。 */
export const bondsOf = item => Object.entries(BONDS).flatMap(([job, routes]) => Object.entries(routes).filter(([, b]) => b.item === item).map(([route, b]) => [job, route, b]));
/** 身上的聖物與點亮的招式湊成的規則。 */
export function activeBonds(state, items) {
  if (!state) return [];
  const lit = new Set(litSkills(state)), worn = new Set(items);
  return Object.values(BONDS[state.graph.id] ?? {}).filter(b => worn.has(b.item) && lit.has(b.skill));
}
