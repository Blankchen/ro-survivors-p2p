// 推薦流派：每個職業 2～3 套實測過的搭配，一鍵套用三轉天賦、昇華、星盤、主修、輔助寶石與開場技能。
// 資料由 tests/build-search.mjs 量出來（use：boss 打王、clear 清怪、alt 另一條分支）；branch −1 是還沒三轉時用的。
// 裝備、二轉天賦與珠寶不動。套用前用 snapshotBuild 記下原本的，可以復原。
import { recommend, resetTalents, setAscend, thirdOptions, thirdState } from "../jobs/state.js";
import { applyPlan, picksStart, setStart, starState } from "./chart.js";

export const BUILDS = Object.freeze({
  arch_bishop: [
    {use: "boss", branch: -1, main: "advanced_basilica", plan: "acolyte.k2", supports: ["burst", "drain"], ascend: [], skills: ["holy_smite", "advanced_basilica", "holy_light", "advanced_lex_aeterna", "ruwach"]},
    {use: "clear", branch: -1, main: "holy_smite", plan: "acolyte.k2", supports: ["multi", "heavy"], ascend: [], skills: ["ruwach", "advanced_basilica", "holy_smite", "sanctuary", "blessing"]},
    {use: "boss", branch: 0, main: "holy_smite", plan: "acolyte.k2", supports: ["heavy", "bleed", "drain"], ascend: ["verdict", "martyr"], skills: ["holy_smite", "advanced_basilica", "holy_light", "advanced_lex_aeterna", "third_adoramus", "magnus_exorcismus", "benedictio"]},
    {use: "clear", branch: 2, main: "third_highness_heal", plan: "acolyte.k2", supports: ["focus", "bleed", "drain"], ascend: ["verdict", "grove"], skills: ["third_highness_heal", "advanced_basilica", "third_epiclesis", "ruwach", "holy_smite", "sanctuary", "benedictio"]},
    {use: "alt", branch: 1, main: "holy_smite", plan: "acolyte.k1", supports: ["bleed", "drain"], ascend: ["verdict", "hymn"], skills: ["holy_smite", "advanced_basilica", "third_judex", "holy_light", "advanced_lex_aeterna", "magnus_exorcismus", "third_oratio"]},
  ],
  genetic: [
    {use: "boss", branch: -1, main: "advanced_acid_bomb", plan: "merchant.k2", supports: ["twice", "swift"], ascend: [], skills: ["advanced_acid_bomb", "mammonite", "advanced_sphere_mine", "summon_flora", "cart_rush"]},
    {use: "clear", branch: -1, main: "advanced_sphere_mine", plan: "merchant.k2", supports: ["bleed", "wide"], ascend: [], skills: ["advanced_acid_bomb", "advanced_sphere_mine", "acid_terror", "vending", "demonstration"]},
    {use: "boss", branch: 0, main: "third_cart_cannon", plan: "merchant.k1", supports: ["multi", "focus", "heavy"], ascend: ["seeds", "spores"], skills: ["advanced_acid_bomb", "third_cart_cannon", "advanced_sphere_mine", "mammonite", "summon_flora", "demonstration", "vending"]},
    {use: "clear", branch: 0, main: "advanced_sphere_mine", plan: "merchant.k2", supports: ["swift", "twice", "drain"], ascend: ["seeds", "spores"], skills: ["advanced_acid_bomb", "advanced_sphere_mine", "third_cart_cannon", "acid_terror", "mammonite", "advanced_cultivation", "advanced_berserk_pitcher"]},
    {use: "alt", branch: 2, main: "advanced_acid_bomb", plan: "merchant.k1", supports: ["focus", "drain"], ascend: ["spores", "melt"], skills: ["advanced_acid_bomb", "third_acid_demonstration", "advanced_sphere_mine", "mammonite", "summon_flora", "demonstration", "advanced_berserk_pitcher"]},
  ],
  guillotine_cross: [
    {use: "boss", branch: -1, main: "advanced_soul_rend", plan: "thief.k2", supports: ["focus", "bleed"], ascend: [], skills: ["envenom", "advanced_soul_rend", "sonic_blow", "sand_attack", "advanced_deadly_poison"]},
    {use: "clear", branch: -1, main: "advanced_meteor_assault", plan: "thief.k1", supports: ["twice", "bleed"], ascend: [], skills: ["advanced_meteor_assault", "sonic_blow", "envenom", "advanced_soul_rend", "advanced_deadly_poison"]},
    {use: "boss", branch: 1, main: "advanced_soul_rend", plan: "thief.k2", supports: ["heavy", "focus", "bleed"], ascend: ["cross", "claw"], skills: ["envenom", "advanced_soul_rend", "sonic_blow", "caltrops", "advanced_meteor_assault", "third_dark_claw", "advanced_create_poison"]},
    {use: "clear", branch: 2, main: "advanced_soul_rend", plan: "thief.k2", supports: ["twice", "wide", "bleed"], ascend: ["cross", "spin"], skills: ["advanced_soul_rend", "advanced_meteor_assault", "third_poison_smoke", "sonic_blow", "envenom", "fan_of_knives", "advanced_deadly_poison"]},
    {use: "alt", branch: 0, main: "advanced_soul_rend", plan: "thief.k2", supports: ["heavy", "focus", "bleed"], ascend: ["cross", "mist"], skills: ["envenom", "advanced_soul_rend", "sonic_blow", "third_cross_ripper_slasher", "caltrops", "advanced_meteor_assault", "third_rolling_cutter"]},
  ],
  kagerou: [
    {use: "boss", branch: -1, main: "flaming_petals", plan: "mage.k2", supports: ["heavy", "focus"], ascend: [], skills: ["kunai", "flaming_petals", "lightning_strike", "shuriken", "mirror_image"]},
    {use: "clear", branch: -1, main: "lightning_strike", plan: "mage.k2", supports: ["heavy", "focus"], ascend: [], skills: ["lightning_strike", "flaming_petals", "kunai", "shuriken", "huuma"]},
    {use: "boss", branch: 2, main: "kunai", plan: "mage.k2", supports: ["heavy", "drain"], ascend: ["petals", "powder"], skills: ["shuriken", "kunai", "flaming_petals", "lightning_strike", "third_cross_slash", "huuma", "third_shadow_warrior"]},
    {use: "clear", branch: 1, main: "lightning_strike", plan: "mage.k2", supports: ["heavy", "focus", "drain"], ascend: ["shadow", "petals"], skills: ["lightning_strike", "flaming_petals", "kunai", "third_kunai_splash", "shuriken", "third_kunai_explosion", "mirror_image"]},
    {use: "alt", branch: 0, main: "kunai", plan: "mage.k2", supports: ["heavy", "drain"], ascend: ["shadow", "petals"], skills: ["kunai", "shuriken", "flaming_petals", "lightning_strike", "huuma", "third_spirit_charm", "mirror_image"]},
  ],
  mechanic: [
    {use: "boss", branch: -1, main: "mammonite", plan: "merchant.k1", supports: ["drain"], ascend: [], skills: ["advanced_cart_termination", "mammonite", "advanced_shatter", "axe_boomerang", "advanced_overthrust_max"]},
    {use: "clear", branch: -1, main: "advanced_hammer_fall", plan: "merchant.k1", supports: ["heavy", "focus"], ascend: [], skills: ["advanced_shatter", "advanced_hammer_fall", "axe_tornado", "advanced_cart_termination", "mammonite"]},
    {use: "boss", branch: 1, main: "third_flame_launcher", plan: "merchant.k1", supports: ["heavy", "focus", "drain"], ascend: ["barrage", "heat"], skills: ["third_flame_launcher", "advanced_cart_termination", "mammonite", "advanced_shatter", "advanced_hammer_fall", "axe_boomerang", "axe_tornado"]},
    {use: "clear", branch: 0, main: "advanced_hammer_fall", plan: "merchant.k1", supports: ["swift", "focus", "bleed"], ascend: ["barrage", "turret"], skills: ["advanced_hammer_fall", "advanced_shatter", "axe_tornado", "advanced_cart_termination", "third_arms_cannon", "vending", "third_cold_slower"]},
    {use: "alt", branch: 2, main: "advanced_cart_termination", plan: "merchant.k1", supports: ["heavy", "focus", "bleed"], ascend: ["barrage", "heat"], skills: ["advanced_cart_termination", "mammonite", "advanced_hammer_fall", "advanced_shatter", "axe_boomerang", "third_silver_sniper", "zeny_rain"]},
  ],
  minstrel: [
    {use: "boss", branch: -1, main: "double_strafe", plan: "archer.k2", supports: ["heavy", "drain"], ascend: [], skills: ["arrow_vulcan", "double_strafe", "advanced_marionette", "advanced_tarot", "advanced_frost_joke"]},
    {use: "clear", branch: -1, main: "advanced_tarot", plan: "archer.k1", supports: ["wide", "heavy"], ascend: [], skills: ["advanced_marionette", "advanced_tarot", "advanced_moonlit", "advanced_frost_joke", "dissonance"]},
    {use: "boss", branch: 2, main: "third_metallic_sound", plan: "archer.k2", supports: ["twice", "swift", "drain"], ascend: ["rain", "dissonance"], skills: ["third_metallic_sound", "double_strafe", "arrow_vulcan", "third_reverberation", "advanced_marionette", "arcane_shot", "advanced_special_singer"]},
    {use: "clear", branch: 1, main: "advanced_frost_joke", plan: "archer.k2", supports: ["heavy", "focus", "bleed"], ascend: ["rain", "march"], skills: ["advanced_frost_joke", "third_great_echo", "advanced_moonlit", "advanced_marionette", "advanced_tarot", "fire_arrow", "advanced_special_singer"]},
    {use: "alt", branch: 0, main: "double_strafe", plan: "archer.k2", supports: ["heavy", "drain"], ascend: ["rain", "march"], skills: ["arrow_vulcan", "double_strafe", "third_severe_rainstorm", "advanced_tarot", "advanced_marionette", "arcane_shot", "third_windmill_rush"]},
  ],
  ranger: [
    {use: "boss", branch: -1, main: "advanced_sharpshot", plan: "archer.k2", supports: ["heavy", "focus"], ascend: [], skills: ["advanced_sharpshot", "advanced_falcon_assault", "double_strafe", "blitz_beat", "detecting"]},
    {use: "clear", branch: -1, main: "advanced_ankle_snare", plan: "archer.k2", supports: ["twice", "swift"], ascend: [], skills: ["advanced_ankle_snare", "advanced_sharpshot", "advanced_falcon_assault", "advanced_freezing_trap", "arcane_shot"]},
    {use: "boss", branch: 1, main: "advanced_sharpshot", plan: "archer.k2", supports: ["twice", "focus", "drain"], ascend: ["traps", "eagle"], skills: ["advanced_falcon_assault", "advanced_sharpshot", "third_electric_shocker", "third_cluster_bomb", "blitz_beat", "double_strafe", "detecting"]},
    {use: "clear", branch: 2, main: "third_warg_strike", plan: "archer.k2", supports: ["heavy", "focus", "drain"], ascend: ["volley", "eagle"], skills: ["third_warg_strike", "third_aimed_bolt", "advanced_ankle_snare", "advanced_falcon_assault", "advanced_freezing_trap", "advanced_sharpshot", "advanced_true_sight"]},
    {use: "alt", branch: 0, main: "advanced_falcon_assault", plan: "archer.k2", supports: ["twice", "drain"], ascend: ["traps", "eagle"], skills: ["advanced_falcon_assault", "third_arrow_storm", "advanced_sharpshot", "double_strafe", "blitz_beat", "arcane_shot", "third_fear_breeze"]},
  ],
  rebellion: [
    {use: "boss", branch: -1, main: "triple_action", plan: "merchant.k1", supports: ["swift", "drain"], ascend: [], skills: ["triple_action", "rapid_shower", "desperado", "tracking", "ground_drift"]},
    {use: "clear", branch: -1, main: "spread_attack", plan: "merchant.k1", supports: ["focus", "heavy"], ascend: [], skills: ["desperado", "spread_attack", "triple_action", "rapid_shower", "tracking"]},
    {use: "boss", branch: 0, main: "third_fire_dance", plan: "merchant.k1", supports: ["heavy", "focus", "multi"], ascend: ["hunt", "ricochet"], skills: ["third_fire_dance", "rapid_shower", "triple_action", "tracking", "third_round_trip", "desperado", "spread_attack"]},
    {use: "clear", branch: 0, main: "third_fire_dance", plan: "archer.k2", supports: ["focus", "heavy", "drain"], ascend: ["ricochet", "dance"], skills: ["third_fire_dance", "desperado", "spread_attack", "third_round_trip", "rapid_shower", "triple_action", "tracking"]},
    {use: "alt", branch: 1, main: "spread_attack", plan: "merchant.k1", supports: ["twice", "focus", "swift"], ascend: ["hunt", "ricochet"], skills: ["spread_attack", "desperado", "third_crimson_marker", "triple_action", "rapid_shower", "third_dragon_tail", "tracking"]},
  ],
  royal_guard: [
    {use: "boss", branch: -1, main: "bash", plan: "swordsman.k2", supports: ["swift", "twice"], ascend: [], skills: ["advanced_shield_chain", "bash", "holy_cross", "advanced_martyr", "shield_charge"]},
    {use: "clear", branch: -1, main: "advanced_martyr", plan: "swordsman.k2", supports: ["wide", "heavy"], ascend: [], skills: ["advanced_martyr", "magnum", "holy_cross", "grand_cross", "sword_dance"]},
    {use: "boss", branch: 1, main: "bash", plan: "swordsman.k2", supports: ["swift", "drain"], ascend: ["wrath", "wall"], skills: ["third_shield_press", "bash", "advanced_shield_chain", "advanced_martyr", "holy_cross", "advanced_pressure", "provoke"]},
    {use: "clear", branch: 2, main: "advanced_martyr", plan: "swordsman.k2", supports: ["wide", "heavy", "bleed"], ascend: ["wrath", "wall"], skills: ["third_genesis_ray", "advanced_martyr", "magnum", "third_earth_drive", "sword_dance", "bash", "holy_cross"]},
    {use: "alt", branch: 0, main: "third_cannon_spear", plan: "swordsman.k1", supports: ["multi", "focus", "drain"], ascend: ["wrath", "wall"], skills: ["bash", "third_cannon_spear", "advanced_shield_chain", "advanced_martyr", "holy_cross", "advanced_pressure", "third_inspiration"]},
  ],
  rune_knight: [
    {use: "boss", branch: -1, main: "bash", plan: "swordsman.k2", supports: ["heavy", "bleed"], ascend: [], skills: ["bash", "advanced_spiral", "charge_attack", "spear_boomerang", "advanced_aura_blade"]},
    {use: "clear", branch: -1, main: "bash", plan: "swordsman.k2", supports: ["chain", "drain"], ascend: [], skills: ["bash", "magnum", "advanced_spiral", "sword_dance", "provoke"]},
    {use: "boss", branch: 2, main: "bash", plan: "swordsman.k2", supports: ["swift", "twice", "drain"], ascend: ["runes", "spears"], skills: ["bash", "charge_attack", "third_hundred_spear", "spear_boomerang", "advanced_spiral", "pierce", "magnum"]},
    {use: "clear", branch: 1, main: "third_dragon_breath", plan: "swordsman.k2", supports: ["heavy", "focus", "bleed"], ascend: ["runes", "dragon"], skills: ["third_dragon_breath", "bash", "magnum", "advanced_spiral", "charge_attack", "pierce", "third_dragon_howling"]},
    {use: "alt", branch: 0, main: "bash", plan: "swordsman.k2", supports: ["drain"], ascend: ["runes", "giant"], skills: ["bash", "charge_attack", "spear_boomerang", "advanced_spiral", "third_ignition_break", "pierce", "advanced_concentration"]},
  ],
  shadow_chaser: [
    {use: "boss", branch: -1, main: "envenom", plan: "thief.k2", supports: ["swift", "drain"], ascend: [], skills: ["envenom", "back_stab", "caltrops", "advanced_close_confine", "throw_stone"]},
    {use: "clear", branch: -1, main: "advanced_close_confine", plan: "thief.k2", supports: ["bleed", "drain"], ascend: [], skills: ["advanced_close_confine", "envenom", "fan_of_knives", "back_stab", "sand_attack"]},
    {use: "boss", branch: 2, main: "back_stab", plan: "thief.k2", supports: ["heavy", "bleed", "drain"], ascend: ["trick", "ball"], skills: ["envenom", "back_stab", "advanced_close_confine", "sand_attack", "caltrops", "throw_stone", "third_reproduce"]},
    {use: "clear", branch: 0, main: "fan_of_knives", plan: "thief.k2", supports: ["heavy", "bleed", "drain"], ascend: ["trick", "ball"], skills: ["advanced_close_confine", "fan_of_knives", "envenom", "back_stab", "advanced_full_strip", "third_masquerade", "advanced_preserve"]},
    {use: "alt", branch: 1, main: "advanced_close_confine", plan: "thief.k2", supports: ["heavy", "focus", "bleed"], ascend: ["trick", "ball"], skills: ["advanced_close_confine", "advanced_full_strip", "third_feint_bomb", "fan_of_knives", "third_fatal_menace", "back_stab", "advanced_preserve"]},
  ],
  sorcerer: [
    {use: "boss", branch: -1, main: "fire_wall", plan: "mage.k2", supports: ["heavy", "lasting"], ascend: [], skills: ["fire_wall", "soul_strike", "thunderstorm", "advanced_spider_web", "earth_spike"]},
    {use: "clear", branch: -1, main: "fire_wall", plan: "mage.k2", supports: ["wide", "heavy"], ascend: [], skills: ["advanced_soul_burn", "fire_wall", "advanced_mind_breaker", "sight", "soul_strike"]},
    {use: "boss", branch: 1, main: "fire_wall", plan: "mage.k2", supports: ["heavy", "lasting", "drain"], ascend: ["twins", "diamond"], skills: ["fire_wall", "thunderstorm", "soul_strike", "lightning", "advanced_soul_burn", "earth_spike", "third_vacuum_extreme"]},
    {use: "clear", branch: 1, main: "fire_wall", plan: "mage.k2", supports: ["heavy", "lasting", "wide"], ascend: ["twins", "storm"], skills: ["advanced_fog", "fire_wall", "advanced_soul_burn", "third_psychic_wave", "sight", "advanced_mind_breaker", "third_vacuum_extreme"]},
    {use: "alt", branch: 0, main: "fire_wall", plan: "mage.k2", supports: ["heavy", "lasting", "drain"], ascend: ["twins", "storm"], skills: ["fire_wall", "thunderstorm", "third_varetyr_spear", "soul_strike", "lightning", "advanced_soul_burn", "earth_spike"]},
  ],
  soul_reaper: [
    {use: "boss", branch: -1, main: "heel_drop", plan: "acolyte.k2", supports: ["heavy", "bleed"], ascend: [], skills: ["heel_drop", "estin", "esma", "tornado_kick", "roundhouse"]},
    {use: "clear", branch: -1, main: "esma", plan: "acolyte.k2", supports: ["heavy", "drain"], ascend: [], skills: ["tornado_kick", "esma", "roundhouse", "estin", "heel_drop"]},
    {use: "boss", branch: 0, main: "third_espa", plan: "acolyte.k2", supports: ["multi", "heavy", "drain"], ascend: ["plague", "harvest"], skills: ["third_espa", "esma", "third_eswhoo", "heel_drop", "estin", "tornado_kick", "sprint"]},
    {use: "clear", branch: 2, main: "third_soul_explosion", plan: "acolyte.k2", supports: ["wide", "swift", "bleed"], ascend: ["plague", "harvest"], skills: ["third_soul_explosion", "tornado_kick", "esma", "roundhouse", "estin", "heel_drop", "third_soul_collect"]},
    {use: "alt", branch: 1, main: "tornado_kick", plan: "acolyte.k2", supports: ["swift", "bleed", "drain"], ascend: ["plague", "harvest"], skills: ["tornado_kick", "roundhouse", "third_curse_explosion", "esma", "third_soul_curse", "estin", "sprint"]},
  ],
  star_emperor: [
    {use: "boss", branch: -1, main: "tornado_kick", plan: "acolyte.k2", supports: ["twice", "focus"], ascend: [], skills: ["heel_drop", "tornado_kick", "warmth_sun", "roundhouse", "solar_burst"]},
    {use: "clear", branch: -1, main: "warmth_sun", plan: "acolyte.k2", supports: ["twice", "focus"], ascend: [], skills: ["warmth_sun", "tornado_kick", "roundhouse", "heel_drop", "solar_burst"]},
    {use: "boss", branch: 0, main: "third_prominence_kick", plan: "acolyte.k2", supports: ["heavy", "focus", "multi"], ascend: ["flare", "nova"], skills: ["third_prominence_kick", "heel_drop", "tornado_kick", "roundhouse", "warmth_sun", "solar_burst", "third_universe_stance"]},
    {use: "clear", branch: 2, main: "third_nova_explosion", plan: "acolyte.k2", supports: ["focus", "bleed", "swift"], ascend: ["flare", "cosmos"], skills: ["third_nova_explosion", "third_flash_kick", "warmth_sun", "tornado_kick", "roundhouse", "solar_burst", "sprint"]},
    {use: "alt", branch: 1, main: "third_star_emperor_advent", plan: "acolyte.k2", supports: ["focus", "twice", "drain"], ascend: ["flare", "fall"], skills: ["third_star_emperor_advent", "tornado_kick", "warmth_sun", "third_gravity_control", "roundhouse", "heel_drop", "solar_burst"]},
  ],
  super_novice: [
    {use: "boss", branch: 0, main: "third_sn_breakthrough", plan: "swordsman.k2", supports: ["multi", "focus", "twice"], ascend: ["limit", "allround"], skills: ["third_sn_breakthrough", "bash", "mammonite", "envenom", "soul_strike", "third_sn_limit_break"]},
    {use: "clear", branch: 0, main: "third_sn_breakthrough", plan: "swordsman.k1", supports: ["chain", "drain"], ascend: ["limit", "shock"], skills: ["third_sn_breakthrough", "bash", "magnum", "mammonite", "envenom", "sword_dance"]},
  ],
  sura: [
    {use: "boss", branch: -1, main: "advanced_investigate", plan: "acolyte.k2", supports: ["twice", "bleed"], ascend: [], skills: ["holy_smite", "advanced_investigate", "advanced_chain_crush", "finger_offensive", "chain_combo"]},
    {use: "clear", branch: -1, main: "holy_smite", plan: "acolyte.k2", supports: ["bleed", "drain"], ascend: [], skills: ["ruwach", "holy_smite", "call_spirits", "advanced_investigate", "advanced_glacier_fist"]},
    {use: "boss", branch: 2, main: "third_knuckle_arrow", plan: "acolyte.k2", supports: ["multi", "heavy", "focus"], ascend: ["web", "tiger"], skills: ["third_tiger_cannon", "third_knuckle_arrow", "holy_smite", "finger_offensive", "advanced_investigate", "advanced_chain_crush", "blessing"]},
    {use: "clear", branch: 0, main: "holy_smite", plan: "acolyte.k2", supports: ["multi", "chain", "drain"], ascend: ["tiger", "spheres"], skills: ["ruwach", "call_spirits", "holy_smite", "advanced_glacier_fist", "advanced_investigate", "advanced_chain_crush", "third_raising_dragon"]},
    {use: "alt", branch: 1, main: "advanced_glacier_fist", plan: "acolyte.k2", supports: ["burst", "drain"], ascend: ["roar", "spheres"], skills: ["ruwach", "call_spirits", "advanced_glacier_fist", "advanced_investigate", "holy_smite", "third_rampage_blaster", "third_howling_of_lion"]},
  ],
  warlock: [
    {use: "boss", branch: -1, main: "meteor_storm", plan: "mage.k2", supports: ["heavy", "focus"], ascend: [], skills: ["advanced_magic_crasher", "meteor_storm", "fire_wall", "fire_pillar", "advanced_napalm_vulcan"]},
    {use: "clear", branch: -1, main: "meteor_storm", plan: "mage.k2", supports: ["heavy", "focus"], ascend: [], skills: ["meteor_storm", "storm_gust", "advanced_magic_crasher", "fire_wall", "thunderstorm"]},
    {use: "boss", branch: 1, main: "meteor_storm", plan: "mage.k2", supports: ["heavy", "focus", "drain"], ascend: ["meteors", "magma"], skills: ["meteor_storm", "advanced_magic_crasher", "fire_wall", "third_tetra_vortex", "thunderstorm", "fire_pillar", "advanced_napalm_vulcan"]},
    {use: "clear", branch: 0, main: "meteor_storm", plan: "mage.k2", supports: ["heavy", "focus", "drain"], ascend: ["meteors", "winter"], skills: ["meteor_storm", "storm_gust", "third_comet", "third_crimson_rock", "sight", "advanced_napalm_vulcan", "advanced_ganbantein"]},
    {use: "alt", branch: 2, main: "advanced_magic_crasher", plan: "mage.k2", supports: ["focus", "swift", "bleed"], ascend: ["meteors", "winter"], skills: ["advanced_magic_crasher", "meteor_storm", "fire_wall", "thunderstorm", "fire_pillar", "soul_strike", "lightning"]},
  ],
});

/** 這個角色現在能用的推薦流派；一轉還沒有，回傳空陣列。 */
export function recommendedBuilds(character) {
  if (!starState(character)) return [];
  const state = thirdState(character), def = state?.def ?? thirdOptions(character)[0];
  return (BUILDS[def?.id] ?? []).filter(b => state ? b.branch >= 0 : b.branch < 0).map(b => ({ ...b, def, title: def.branches[b.branch] ?? null }));
}

/** native(character) 回傳目前靠自己會的技能；專精不同而沒學到的，用技能星圖點亮，所以哪個專精都能用。 */
export function applyRecommended(character, build, native) {
  if (build.branch >= 0) {
    if (!thirdState(character)) return false;
    resetTalents(character);
    recommend(character, build.branch, "b");
    setAscend(character, [...build.ascend]);
  }
  if (build.plan && picksStart(character)) setStart(character, build.plan.split(".")[0]);
  if (build.plan) applyPlan(character, build.plan);
  character.starChart = { ...character.starChart, v: 1, main: build.main, supports: [...build.supports], skills: [] };
  // 主修排第一，格子不夠時才不會被擠掉。
  character.runSkills = [build.main, ...build.skills.filter(id => id !== build.main)];
  if (native) {
    const known = native(character);
    character.starChart.skills = build.skills.filter(id => !known.includes(id));
  }
  // 要帶的技能不能同時放逐，否則整場停在 1 級。
  if (character.runBans) character.runBans = character.runBans.filter(id => !build.skills.includes(id));
  return true;
}
