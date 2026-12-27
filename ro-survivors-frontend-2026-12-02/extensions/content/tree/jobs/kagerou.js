// 影狼／朧的職業星盤。忍者沒有二轉招式，所以只有兩階。格式說明在 ../data.js；["form", …] 的打法在 ../../jobs/forms.js。
const T = "third_";
export default {
  tiers: [["忍者", "Ninja"], ["三轉・影狼／朧", "3rd · Kagerou / Oboro"]],
  base: { damageMult: .3, maxHpPct: .45, damageReduction: .12, critChance: .15, critMult: .5, haste: .25, areaMult: .1, flee: .1, speedMult: .08 },
  lanes: [
    ["huuma", "風魔", "Huuma", "#ffb3d9", [{ areaMult: .1 }, { critChance: .06 }, { maxHpPct: .1 }]],
    ["kunai", "苦無", "Kunai", "#ff9a5c", [{ critMult: .25 }, { haste: .08 }, { maxHpPct: .1 }]],
    ["shadow", "影刃", "Shadow Blades", "#a98cff", [{ bossEliteMult: .15 }, { flee: .05 }, { critChance: .06 }]]],
  skills: [
    ["huuma", 1, "huuma", "dna", ["雙風魔", "Twin Huuma", ["multi", "huuma", 1, .8]], ["風魔彈射", "Skipping Huuma", ["spread", "huuma", 2, .5]]],
    ["huuma", 1, "lightning_strike", "dac", ["雷遁疾走", "Lightning Dash", ["walk", 190, "lightning_strike", .6]], ["雷遁結界", "Lightning Seal", ["pull", "lightning_strike", 280], ["echo", "lightning_strike", .5, .5]]],
    ["huuma", 2, T + "swirling_petal", "dan", ["風魔護身", "Guarding Petals", ["form", T + "swirling_petal", "a", "兩把風魔手裏劍繞著你轉，跟著你走。", "sends two giant shuriken circling around you."]],
      ["風魔迴旋", "Returning Petal", ["form", T + "swirling_petal", "b", "風魔手裏劍橫掃出去再飛回來。", "sweeps far out and flies back."]]],
    ["huuma", 2, T + "spirit_charm", "dat", ["炎符疾走", "Blazing Run", ["walk", 170, "flaming_petals", .7, T + "spirit_charm"], ["sustain", T + "spirit_charm", 1]], ["符陣爆發", "Charm Burst", ["after", T + "spirit_charm", T + "swirling_petal", 1], ["burst", T + "spirit_charm", .15]]],

    ["kunai", 1, "kunai", "dnc", ["苦無風暴", "Kunai Storm", ["multi", "kunai", 2, .6]], ["苦無彈射", "Ricochet", ["spread", "kunai", 3, .5]]],
    ["kunai", 1, "flaming_petals", "dan", ["火遁連發", "Repeated Flames", ["echo", "flaming_petals", .5, .7]], ["火遁餘燼", "Embers", ["field", "flaming_petals", .25], ["burst", "flaming_petals", .1]]],
    ["kunai", 2, T + "kunai_explosion", "dan", ["爆裂結界", "Exploding Seal", ["form", T + "kunai_explosion", "a", "在四周插下六把爆裂苦無，一起引爆。", "plants six kunai around you that explode together."]],
      ["連環爆破", "Chain Demolition", ["form", T + "kunai_explosion", "b", "爆炸往前方一路推進，連炸五次。", "marches forward in five blasts."]]],
    ["kunai", 2, T + "kunai_splash", "dan", ["八方齊射", "Eightfold Volley", ["form", T + "kunai_splash", "a", "往八個方向各射出一排貫穿苦無。", "fires piercing lines in eight directions."]],
      ["亂針", "Needle Storm", ["form", T + "kunai_splash", "b", "苦無一把接一把，追著附近的敵人射。", "sends kunai one by one after nearby enemies."]]],

    ["shadow", 1, "shuriken", "dnc", ["影手裏劍", "Shadow Shuriken", ["echo", "shuriken", .3, .8]], ["追魂手裏劍", "Hunting Shuriken", ["cull", "shuriken", .4, .8], ["spread", "shuriken", 2, .4]]],
    ["shadow", 1, "mirror_image", "tct", ["分身反擊", "Decoy Counter", ["hurt", 2, T + "cross_slash", .6], ["after", "mirror_image", T + "cross_slash", 1]], ["分身潛行", "Behind the Decoy", ["buffs", "mirror_image", { damage: .25, crit: .15 }, 6]]],
    ["shadow", 2, T + "cross_slash", "dcn", ["瞬影十字", "Flashing Cross", ["form", T + "cross_slash", "a", "連續瞬移到四名敵人身邊，各斬一刀並留下十字傷。", "flashes to four enemies in turn, leaving a cross wound on each."]],
      ["交叉斬波", "Crossing Waves", ["form", T + "cross_slash", "b", "往前方放出兩道斬波，沿路的敵人都中刀。", "launches two cutting waves ahead of you."]]],
    ["shadow", 2, T + "shadow_warrior", "dcn", ["影武者軍團", "Shadow Legion", ["multi", T + "shadow_warrior", 2, .7]], ["如影隨形", "Closer Than a Shadow", ["after", T + "shadow_warrior", T + "cross_slash", 1], ["expose", T + "shadow_warrior", .15, 5]]],
  ],
  routes: [
    { key: "huuma", zh: "風魔", en: "Huuma", use: ["清怪", "Crowds"], play: ["風魔手裏劍繞身，直接走進怪群。", "Walk into the crowd with giant shuriken circling you."],
      targets: [T + "swirling_petal.a", T + "spirit_charm.a", "huuma.a", "lightning_strike.a", "flaming_petals.a"] },
    { key: "kunai", zh: "爆裂苦無", en: "Exploding Kunai", use: ["遠攻", "Ranged"], play: ["一路炸過去，靠近的用八方苦無清掉。", "Blast your way forward and clear what gets close."],
      targets: [T + "kunai_explosion.b", T + "kunai_splash.a", "kunai.a", "flaming_petals.b", "shuriken.a"] },
    { key: "shadow", zh: "影刃", en: "Shadow Blades", use: ["打王", "Bosses"], play: ["和影武者一起瞬移連斬。", "Flash between enemies alongside your shadow."],
      targets: [T + "cross_slash.a", T + "shadow_warrior.b", "mirror_image.a", "shuriken.b", "kunai.b"] },
  ],
};
