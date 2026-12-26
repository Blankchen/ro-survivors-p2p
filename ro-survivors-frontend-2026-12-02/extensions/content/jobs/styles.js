// 流派：選一個就全部配好，取代這個職業的三轉天賦、昇華、星盤、輔助寶石與珠寶。目前先給十字斬首者與咒術士試玩。
// 存在 thirdJob.style = 流派代號；沒選之前照舊用原本的配點，原本的配點也一直留在存檔裡，隨時可以換回去。
// 純資料，不匯入任何模組。
//   main    主力招式；skills 建議帶進場的技能，依重要順序
//   mods    招式加成 { 招式: { 技能欄位 } }；stats 角色能力。兩者隨三轉等級從 40% 成長到 100%，count 不縮放
//   more    招式最終傷害倍率 { 招式: 倍率 }，同樣隨等級成長；主力招式靠它成為主要輸出
//   perks   三個特性 [中文, 英文, ...規則]，依 PERK_LEVELS 解鎖，規則寫法見 ascend.js
//   power   整體傷害倍率，由 tests/style-balance.mjs 量出來的
export const PERK_LEVELS = Object.freeze([1, 20, 50]);
export const styleGrowth = level => .4 + .6 * Math.min(1, Math.max(0, level - 1) / 69);

export const STYLES = Object.freeze({
  guillotine_cross: [
    { key: "blade", zh: "旋刃", en: "Whirling Blades", use: ["清怪", "Crowds"], main: "rolling_cutter", power: 1,
      play: ["衝進怪群裡一直轉，越多怪越好打。", "Dive into the crowd and keep spinning."],
      skills: ["third_rolling_cutter", "third_cross_ripper_slasher", "advanced_meteor_assault", "third_hallucination_walk", "advanced_soul_rend", "envenom", "advanced_deadly_poison"],
      more: { rolling_cutter: 5, cross_ripper_slasher: 3 }, mods: { rolling_cutter: { dmg: 1.5, cd: 1, area: .25, count: 1 }, cross_ripper_slasher: { dmg: 1, area: .3, count: 2 } },
      stats: { damageReduction: .1, critChance: .1, critMult: .3 },
      perks: [["刃影", "Blade Shadow", ["nth", "rolling_cutter", 3, "cross_ripper_slasher", 1]],
        ["嗜血迴旋", "Bloodthirst", ["leech", "rolling_cutter", .03]],
        ["血肉橫飛", "Shrapnel", ["burst", "rolling_cutter", .1]]] },
    { key: "execute", zh: "處刑", en: "Execution", use: ["打王", "Bosses"], main: "cross_impact", power: 1,
      play: ["先用暗黑之爪標記，再用十字衝擊斬殺最強的敵人。", "Mark with Dark Claw, then behead with Cross Impact."],
      skills: ["third_cross_impact", "third_dark_claw", "envenom", "advanced_soul_rend", "sonic_blow", "third_hallucination_walk", "advanced_deadly_poison"],
      more: { cross_impact: 4, dark_claw: 3 }, mods: { cross_impact: { dmg: 1.5, cd: 1, count: 2 }, dark_claw: { dmg: .8, cd: .4 } },
      stats: { critChance: .1, critMult: .4, bossEliteMult: .2 },
      perks: [["死亡烙印", "Death Brand", ["expose", "dark_claw", .2, 6]],
        ["斬首", "Behead", ["cull", "cross_impact", .35, .5]],
        ["處刑連鎖", "Chained Execution", ["final", "cross_impact", "refresh"]]] },
    { key: "venom", zh: "劇毒", en: "Venom", use: ["邊跑邊打", "On the move"], main: "poison_smoke", power: 1,
      play: ["毒霧一直跟著你，不用停下來，繞著怪跑就好。", "The cloud never leaves you; just keep moving."],
      skills: ["third_poison_smoke", "third_hallucination_walk", "envenom", "third_dark_claw", "advanced_soul_rend", "advanced_meteor_assault", "advanced_deadly_poison"],
      more: { poison_smoke: .75 }, mods: { poison_smoke: { dmg: .5, cd: .7, area: .35, duration: .6 }, hallucination_walk: { cd: .5, duration: .5 } },
      stats: { speedMult: .12, flee: .08, dotDmg: .5, damageReduction: .06 },
      perks: [["腐蝕", "Corrosion", ["expose", "poison_smoke", .15, 4]],
        ["毒爆", "Toxic Blast", ["burst", "poison_smoke", .12]],
        ["幻影", "Phantom", ["hurt", 4, "poison_smoke", .5], ["leech", "poison_smoke", .02]]] },
  ],
  warlock: [
    { key: "comet", zh: "彗星", en: "Comet", use: ["清怪", "Crowds"], main: "comet", power: 1,
      play: ["把怪引成一團，用彗星和岩石轟炸整片。", "Gather them up and bomb the whole field."],
      skills: ["third_comet", "third_crimson_rock", "meteor_storm", "storm_gust", "advanced_magic_crasher", "fire_wall", "advanced_napalm_vulcan"],
      more: { comet: 2.6, crimson_rock: 2 }, mods: { comet: { dmg: 1, cd: 2, count: 1 }, crimson_rock: { dmg: 1, cd: .5, count: 1 } },
      stats: { critChance: .1, critMult: .3, areaMult: .1 },
      perks: [["隕落", "Skyfall", ["nth", "crimson_rock", 3, "comet", .6]],
        ["熔岩連鎖", "Chained Magma", ["spread", "crimson_rock", 2, .4]],
        ["焦土", "Scorched Earth", ["final", "comet", "field"]]] },
    { key: "sphere", zh: "元素球", en: "Elemental Spheres", use: ["打王", "Bosses"], main: "tetra_vortex", power: 1,
      play: ["法球一直繞著你護身，四重漩渦轟最強的敵人。", "Spheres guard you while Tetra Vortex hits the strongest foe."],
      skills: ["third_tetra_vortex", "third_summon_spheres", "advanced_magic_crasher", "meteor_storm", "fire_wall", "third_crimson_rock", "advanced_napalm_vulcan"],
      more: { tetra_vortex: 1.8, summon_spheres: 2.2 }, mods: { tetra_vortex: { dmg: 1.2, cd: 1, count: 4 }, summon_spheres: { dmg: 1, cd: .5, count: 2 } },
      stats: { critChance: .1, critMult: .3, bossEliteMult: .15, damageReduction: .06 },
      perks: [["法球釋放", "Release", ["after", "summon_spheres", "tetra_vortex", .7]],
        ["元素弱點", "Elemental Weakness", ["expose", "summon_spheres", .15, 5]],
        ["漩渦連鎖", "Vortex Chain", ["spread", "tetra_vortex", 2, .35]]] },
    { key: "frost", zh: "冰封", en: "Frozen Prison", use: ["安全", "Safe"], main: "jack_frost", power: 1,
      play: ["寒霧先凍住，傑克冰霜再打碎，怪幾乎碰不到你。", "Freeze them in mist, then shatter them."],
      skills: ["third_jack_frost", "third_frost_misty", "storm_gust", "meteor_storm", "advanced_magic_crasher", "fire_wall", "advanced_napalm_vulcan"],
      more: { jack_frost: 4, frost_misty: 3 }, mods: { jack_frost: { dmg: 1.5, cd: .8, area: .25, count: 1 }, frost_misty: { dmg: 1, cd: .5, area: .3 } },
      stats: { critChance: .08, critMult: .3, damageReduction: .12, maxHpPct: .1 },
      perks: [["極寒領域", "Deep Winter", ["every", 7, "frost_misty", 1]],
        ["冰甲", "Ice Armor", ["hurt", 4, "jack_frost", .6]],
        ["碎冰", "Shatter", ["burst", "jack_frost", .1]]] },
  ],
});
export const stylesOf = id => Object.hasOwn(STYLES, id) ? STYLES[id] : [];
