// 三轉昇華：每個三轉職業 4 個大點，最多選 2 個，用自己的招式組成新的打法。存在 thirdJob.ascend = [key…]，隨時免費更換。
// 每個昇華由幾種規則組成，說明文字也由規則產生，所以文字和實際效果一定一致。
// 規則寫法見 rules.js；這裡的招式都是自己職業的三轉招式，省略 third_ 前綴，讀取時才補上。
import { thirdState, setAscend } from "./state.js";
import { describeRule, skillsInRule } from "./rules.js";

export const ASCEND_LIMIT = 2, ASCEND_LEVELS = Object.freeze([20, 50]);
export const ASCENDANCIES = Object.freeze({
  rune_knight: [
    ["runes", "符文連鎖", "Chained Runes", ["spread", "ignition_break", 2, .25]],
    ["dragon", "龍騎共鳴", "Dragon Resonance", ["after", "dragon_howling", "dragon_breath", .7]],
    ["giant", "狂戰符文", "Berserker Rune", ["every", 12, "giant_growth", 1], ["stats", { damageReduction: -.06 }]],
    ["spears", "槍風合一", "Spear and Wind", ["after", "hundred_spear", "wind_cutter", .4]]],
  royal_guard: [
    ["wrath", "聖光反擊", "Holy Retaliation", ["hurt", 2.5, "genesis_ray", .6]],
    ["wall", "移動城牆", "Walking Wall", ["skill", "shield_press", { count: 1 }], ["stats", { damageReduction: .08, speedMult: -.08 }]],
    ["lance", "破陣聖矛", "Breaching Lance", ["after", "cannon_spear", "earth_drive", .5]],
    ["majesty", "不滅威望", "Undying Prestige", ["every", 14, "prestige", 1]]],
  warlock: [
    ["meteors", "彗星雨", "Comet Shower", ["skill", "comet", { count: 2 }]],
    ["overload", "元素過載", "Elemental Overload", ["after", "tetra_vortex", "crimson_rock", .9]],
    ["winter", "極寒領域", "Deep Winter", ["every", 7, "jack_frost", 1]],
    ["magma", "熔岩連鎖", "Chained Magma", ["spread", "crimson_rock", 2, .4]]],
  sorcerer: [
    ["twins", "雙生精靈", "Twin Spirits", ["skill", "elemental_spirit", { count: 1 }], ["stats", { maxHpPct: -.08 }]],
    ["storm", "真空雷矛", "Vacuum Lance", ["after", "vacuum_extreme", "varetyr_spear", .9]],
    ["diamond", "鑽石風暴", "Diamond Storm", ["skill", "diamond_dust", { area: .3, cd: .25 }]],
    ["mind", "念力護體", "Psychic Guard", ["hurt", 5, "psychic_wave", .5]]],
  guillotine_cross: [
    ["cross", "十字連環", "Linked Crosses", ["after", "cross_impact", "cross_ripper_slasher", .5]],
    ["mist", "劇毒之霧", "Living Miasma", ["every", 10, "poison_smoke", .7]],
    ["spin", "無盡迴旋", "Endless Rotation", ["skill", "rolling_cutter", { cd: .5, dmg: -.1 }]],
    ["claw", "死亡烙印", "Death Brand", ["expose", "dark_claw", .2, 6]]],
  shadow_chaser: [
    ["trick", "三角跳彈", "Ricochet", ["spread", "triangle_shot", 2, .4]],
    ["ball", "假面舞會", "Masked Ball", ["after", "masquerade", "fatal_menace", .7]],
    ["dodge", "致命反擊", "Lethal Riposte", ["hurt", 2.5, "fatal_menace", .6]],
    ["bombs", "連環爆彈", "Serial Bombs", ["kill", 2.5, null, "feint_bomb", .5]]],
  arch_bishop: [
    ["verdict", "審判連鎖", "Chained Verdict", ["spread", "judex", 2, .4]],
    ["hymn", "聖歌審判", "Hymn of Judgment", ["after", "adoramus", "judex", .6]],
    ["grove", "常駐聖樹", "Evergreen", ["every", 14, "epiclesis", 1]],
    ["martyr", "殉道者", "Martyr", ["hurt", 3, "adoramus", .5]]],
  sura: [
    ["web", "天羅連打", "Endless Web", ["skill", "skynet_blow", { double: .5 }]],
    ["tiger", "龍虎相搏", "Dragon and Tiger", ["after", "raising_dragon", "tiger_cannon", 1]],
    ["roar", "獅吼反擊", "Answering Roar", ["hurt", 4, "howling_of_lion", 1]],
    ["spheres", "氣彈連爆", "Sphere Chain", ["spread", "rampage_blaster", 2, .35]]],
  ranger: [
    ["volley", "箭雨跳彈", "Skipping Volley", ["spread", "arrow_storm", 1, .3]],
    ["pack", "狼群之首", "Pack Leader", ["basic", .1, "warg_strike", .6]],
    ["traps", "陷阱大師", "Trap Master", ["after", "cluster_bomb", "electric_shocker", .7]],
    ["eagle", "鷹眼", "Eagle Eye", ["skill", "aimed_bolt", { cd: .3 }], ["stats", { critChance: .08, maxHpPct: -.06 }]]],
  minstrel: [
    ["rain", "雨中迴響", "Singing in the Rain", ["after", "severe_rainstorm", "great_echo", .6]],
    ["march", "永恆進行曲", "Endless March", ["every", 15, "windmill_rush", 1]],
    ["resonate", "共鳴擴散", "Spreading Resonance", ["spread", "reverberation", 2, .35]],
    ["dissonance", "刺耳弱音", "Dissonance", ["expose", "metallic_sound", .2, 6]]],
  mechanic: [
    ["barrage", "雙管臂砲", "Twin Cannon", ["skill", "arms_cannon", { count: 1, dmg: -.25 }]],
    ["turret", "永動砲台", "Perpetual Turret", ["every", 14, "silver_sniper", .7]],
    ["heat", "過熱裝甲", "Overheat", ["expose", "flame_launcher", .15, 5]],
    ["coolant", "緊急冷卻", "Emergency Coolant", ["hurt", 4, "cold_slower", 1]]],
  genetic: [
    ["seeds", "屍花播種", "Corpse Bloom", ["kill", 4, null, "hells_plant", .6]],
    ["spores", "酸蝕孢子", "Acid Spores", ["after", "acid_demonstration", "spore_explosion", .6]],
    ["carts", "推車連擊", "Cart Combo", ["after", "cart_tornado", "cart_cannon", .7]],
    ["melt", "強酸腐蝕", "Meltdown", ["expose", "acid_demonstration", .2, 6]]],
  star_emperor: [
    ["flare", "日珥擴散", "Solar Flare", ["spread", "prominence_kick", 2, .3]],
    ["nova", "閃光新星", "Flash Nova", ["after", "flash_kick", "nova_explosion", .5]],
    ["cosmos", "宇宙常駐", "Everlasting Cosmos", ["every", 16, "universe_stance", 1]],
    ["fall", "重力墜星", "Falling Stars", ["after", "gravity_control", "star_emperor_advent", .5]]],
  soul_reaper: [
    ["plague", "詛咒蔓延", "Plague", ["spread", "curse_explosion", 2, .35]],
    ["spirits", "艾斯連攜", "Esper Link", ["after", "espa", "eswhoo", .5]],
    ["harvest", "永續收割", "Eternal Harvest", ["every", 15, "soul_collect", 1]],
    ["death", "亡者爆裂", "Dead Rising", ["kill", 2.5, null, "curse_explosion", .5]]],
  kagerou: [
    ["shadow", "影分身斬", "Shadow Cross", ["after", "cross_slash", "shadow_warrior", .6]],
    ["petals", "雙風魔", "Twin Petals", ["skill", "swirling_petal", { count: 1, dmg: -.2 }]],
    ["powder", "連環火藥", "Chained Powder", ["spread", "kunai_explosion", 2, .4]],
    ["substitute", "空蟬反擊", "Cicada Counter", ["hurt", 2.5, "kunai_splash", .7]]],
  rebellion: [
    ["hunt", "獵殺指令", "Hunting Order", ["after", "crimson_marker", "dragon_tail", .6]],
    ["ricochet", "跳彈", "Ricochet", ["spread", "round_trip", 1, .35]],
    ["dance", "狂舞", "Wild Dance", ["skill", "fire_dance", { double: .4 }]],
    ["mines", "地雷連環", "Minefield", ["kill", 2.5, null, "howling_mine", .5]]],
  super_novice: [
    ["limit", "永遠的極限", "Beyond Limits", ["every", 12, "sn_limit_break", 1]],
    ["shock", "破格餘波", "Aftershock", ["spread", "sn_breakthrough", 2, .2]],
    ["grit", "初心不滅", "Beginner's Grit", ["hurt", 3, "sn_breakthrough", .6]],
    ["allround", "樣樣精通", "Jack of All Trades", ["stats", { damageMult: .06, haste: .06, critChance: .04, maxHpPct: .06 }]]],
});

export const skillId = key => `third_${key}`;
const full = rule => rule.map((x, i) => i && typeof x === "string" ? skillId(x) : x);

/** 介面用：{ key, name, lines, icon 用的招式代號 }。 */
export function ascendRows(def, text) {
  const name = id => { const s = [...def.skills.values()].find(s => s.id === id); return s ? text(s.en, s.zh) : id; };
  return (ASCENDANCIES[def.id] ?? []).map(([key, zh, en, ...rules]) => ({ key, name: text(en, zh), lines: rules.map(rule => describeRule(full(rule), text, name)), skill: skillsIn(rules)[0] ?? [...def.skills.values()][0].id }));
}
const skillsIn = rules => rules.flatMap(rule => skillsInRule(full(rule)));

/** 依三轉等級給 0～2 格；openAll 是直接全開（分段以前的角色）。 */
export const ascendSlots = (level, openAll) => openAll ? ASCEND_LIMIT : ASCEND_LEVELS.filter(need => level >= need).length;
export function ascendState(character, openAll) {
  const state = thirdState(character);
  if (!state || state.tree || character.pvpWeapon) return null;
  const rows = ASCENDANCIES[state.def.id] ?? [], slots = ascendSlots(state.level, openAll), saved = character.thirdJob.ascend;
  const picked = [...new Set(Array.isArray(saved) ? saved : [])].filter(key => rows.some(row => row[0] === key)).slice(0, slots);
  return { def: state.def, rows, slots, picked };
}
export function toggleAscend(character, key, openAll) {
  const state = ascendState(character, openAll);
  if (!state || !state.rows.some(row => row[0] === key)) return false;
  const on = state.picked.includes(key);
  if (!on && state.picked.length >= state.slots) return false;
  setAscend(character, on ? state.picked.filter(k => k !== key) : [...state.picked, key]);
  return true;
}

export function applyAscend(character, { mods, texts, stats, emptyMod, text }, openAll) {
  const state = ascendState(character, openAll);
  if (!state?.picked.length) return;
  const live = [], shown = ascendRows(state.def, text);
  for (const [key, , , ...rules] of state.rows) {
    if (!state.picked.includes(key)) continue;
    const row = shown.find(r => r.key === key);
    for (const rule of rules) {
      if (rule[0] === "skill") for (const [k, v] of Object.entries(rule[2])) (mods[skillId(rule[1])] ??= emptyMod())[k] += v;
      else if (rule[0] === "stats") stats.push(s => { for (const [k, v] of Object.entries(rule[1])) s[k] += v; });
      else live.push(full(rule));
    }
    for (const id of new Set(skillsIn(rules))) (texts[id] ??= []).push({ name: row.name, text: row.lines.join(" ") });
  }
  if (live.length) stats.push(s => { s.ext.rules = [...s.ext.rules ?? [], ...live]; });
}
