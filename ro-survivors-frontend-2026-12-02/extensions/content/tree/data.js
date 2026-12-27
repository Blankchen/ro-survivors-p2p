// 職業星盤的資料：整條職業路線（一轉→二轉→三轉）的主動技能都是星星，點亮才會用。
// 取代這個職業的一二轉天賦、三轉天賦、昇華、星盤、輔助寶石與珠寶。十字斬首者與咒術士寫在這裡，其他職業各一檔放在 jobs/。純資料，不匯入主程式。
//   lanes  三條路線 [代號, 中文, 英文, 顏色, 路徑點每點的能力（依序循環）]
//   skills [路線, 階段 1～3, 技能代號, 三顆小星, 終點 a, 終點 b]
//     小星：d 傷害、c 冷卻、a 範圍、n 次數、t 持續時間。終點：[中文, 英文, ...規則]，規則寫法見 ../jobs/rules.js，兩個只能選一個。
//   base   換用星盤後補回的底子（原本一二轉天賦給的生存能力）
//   routes 推薦路線，targets 依序走到點數用完
// 每招點滿的威力倍率在 power.js，由 tests/tree-balance.mjs 量出來。
import arch_bishop from "./jobs/arch_bishop.js";
import genetic from "./jobs/genetic.js";
import kagerou from "./jobs/kagerou.js";
import mechanic from "./jobs/mechanic.js";
import minstrel from "./jobs/minstrel.js";
import ranger from "./jobs/ranger.js";
import rebellion from "./jobs/rebellion.js";
import royal_guard from "./jobs/royal_guard.js";
import rune_knight from "./jobs/rune_knight.js";
import shadow_chaser from "./jobs/shadow_chaser.js";
import sorcerer from "./jobs/sorcerer.js";
import soul_reaper from "./jobs/soul_reaper.js";
import star_emperor from "./jobs/star_emperor.js";
import super_novice from "./jobs/super_novice.js";
import { CLASSICS } from "./classics.js";
import sura from "./jobs/sura.js";
export const SKILL_LIMIT = 6, BASE_POINTS = 13, LEVELS_PER_POINT = 6;
export const pointsAt = level => BASE_POINTS + Math.floor(level / LEVELS_PER_POINT);

const T = "third_", A = "advanced_";
const BASE = {
  guillotine_cross: {
    tiers: [["一轉・盜賊", "1st · Thief"], ["二轉・刺客", "2nd · Assassin"], ["三轉・十字斬首者", "3rd · Guillotine Cross"]],
    base: { damageMult: .2, maxHpPct: .3, damageReduction: .08, flee: .1, speedMult: .08, critChance: .1, critMult: .4, doubleChance: .1, haste: .1, poisonDmg: .4, poisonTime: 2.5 },
    lanes: [
      ["blade", "旋刃", "Blades", "#b48cff", [{ maxHpPct: .08 }, { critChance: .05 }, { damageReduction: .04 }, { areaMult: .08 }]],
      ["execute", "處刑", "Execution", "#ff7a86", [{ critMult: .2 }, { bossEliteMult: .12 }, { maxHpPct: .08 }, { critChance: .05 }]],
      ["venom", "劇毒", "Venom", "#a4d65a", [{ speedMult: .06 }, { flee: .04 }, { maxHpPct: .08 }, { dotDmg: .2 }]]],
    skills: [
      ["blade", 1, "fan_of_knives", "dac", ["步步飛刀", "Strolling Knives", ["walk", 170, "fan_of_knives", .5]], ["飛刀風暴", "Knife Storm", ["still", "fan_of_knives", .3, 1.5]]],
      ["blade", 1, "sand_attack", "dac", ["流沙", "Quicksand", ["pull", "sand_attack", 240], ["field", "sand_attack", .2]], ["揚沙反擊", "Dust Counter", ["hurt", 2, "sand_attack", 1]]],
      ["blade", 1, "throw_stone", "dnc", ["彈跳石", "Skipping Stone", ["spread", "throw_stone", 3, .6]], ["碎石爆", "Rubble", ["skill", "throw_stone", { cd: -.3, dmg: 1 }], ["burst", "throw_stone", .15]]],
      ["blade", 2, "grimtooth", "dac", ["四面影牙", "Fangs All Around", ["multi", "grimtooth", 3, .5]], ["影牙回刺", "Returning Fangs", ["echo", "grimtooth", .5, .8]]],
      ["blade", 2, "venom_knife", "dnc", ["回力毒刃", "Boomerang Knife", ["echo", "venom_knife", .45, .6], ["spread", "venom_knife", 2, .4]], ["貼身毒殺", "Point Blank", ["blink", "venom_knife"], ["cull", "venom_knife", .35, .8]]],
      ["blade", 2, A + "meteor_assault", "dac", ["暗影突進", "Shadow Rush", ["blink", A + "meteor_assault"], ["refresh", A + "meteor_assault"]], ["暗影漩渦", "Shadow Vortex", ["pull", A + "meteor_assault", 280], ["every", 5, A + "meteor_assault", .6]]],
      ["blade", 2, A + "katar_mastery", "tct", ["嗜血不停", "Bloodlust", ["sustain", A + "katar_mastery", 1.5]], ["拔刀迴旋", "Drawing Spin", ["after", A + "katar_mastery", T + "rolling_cutter", 2]]],
      ["blade", 3, T + "rolling_cutter", "dac", ["無盡迴旋", "Endless Spin", ["form", T + "rolling_cutter", "a", "一直轉不停，邊走邊砍身邊所有敵人。", "keeps spinning while you move, cutting everyone around you."]],
        ["迴旋飛刃", "Flying Rotor", ["form", T + "rolling_cutter", "b", "刀刃脫手飛出去再飛回來，來回都會砍。", "the blades fly out and come back, cutting both ways."]]],
      ["blade", 3, T + "cross_ripper_slasher", "dna", ["十字彈跳", "Bouncing Cross", ["form", T + "cross_ripper_slasher", "a", "每道十字刃命中後再彈向 2 名敵人。", "every blade bounces to two more enemies."]],
        ["大十字", "Grand Cross", ["form", T + "cross_ripper_slasher", "b", "改成以自己為中心，往四個方向劈開整個畫面。", "splits the screen in four directions from where you stand."]]],

      ["execute", 1, "shadowstep", "ccc", ["影襲", "Shadow Strike", ["after", "shadowstep", "sonic_blow", 1]], ["殺戮節奏", "Killing Rhythm", ["kill", 2.5, null, "shadowstep", 1], ["buffs", "shadowstep", { crit: .2, damage: .15 }, 3]]],
      ["execute", 1, "hiding", "ctc", ["伏擊", "Ambush", ["after", "hiding", T + "cross_impact", .7]], ["煙幕", "Smoke Screen", ["after", "hiding", "sand_attack", 1.5], ["buffs", "hiding", { reduction: .25 }, 5]]],
      ["execute", 2, "sonic_blow", "dcd", ["追魂", "Soul Chaser", ["blink", "sonic_blow"], ["refresh", "sonic_blow"]], ["音速殘影", "Sonic Afterimage", ["echo", "sonic_blow", .4, .7]]],
      ["execute", 2, "cloaking", "tct", ["暗殺", "Assassinate", ["after", "cloaking", T + "cross_impact", 1]], ["潛行毒跡", "Venom Trail", ["walk", 150, "venom_dust", .5, "cloaking"]]],
      ["execute", 2, A + "soul_rend", "dac", ["撕魂連鎖", "Chained Souls", ["spread", A + "soul_rend", 3, .4]], ["靈魂收割", "Reaper", ["leech", A + "soul_rend", .04], ["cull", A + "soul_rend", .4, .8]]],
      ["execute", 3, T + "cross_impact", "dcn", ["瞬移追殺", "Relentless Hunt", ["form", T + "cross_impact", "a", "每一斬都瞬移到下一名敵人身邊，過程中打不到你。", "every slash teleports you to another enemy; you cannot be hit meanwhile."]],
        ["原地連砍", "Stand and Slash", ["form", T + "cross_impact", "b", "站著多砍 4 刀，每刀砍中身邊所有敵人。", "four more slashes, each hitting everyone around you."]]],
      ["execute", 3, T + "dark_claw", "dcn", ["爪痕引爆", "Bursting Scars", ["form", T + "dark_claw", "a", "爪痕 1.2 秒後爆炸，炸傷周圍的敵人。", "the scars explode 1.2 s later, hurting everyone nearby."], ["expose", T + "dark_claw", .15, 6]],
        ["狂爪橫掃", "Raking Claws", ["form", T + "dark_claw", "b", "改成往前方橫掃三次，扇形內的敵人全部中招。", "rakes a wide cone in front of you three times."]]],

      ["venom", 1, "envenom", "dcd", ["毒素蔓延", "Contagion", ["spread", "envenom", 2, .6]], ["淬毒連刺", "Poisoned Flurry", ["basic", .25, "envenom", 1]]],
      ["venom", 1, "poison_bomb", "dac", ["集束毒彈", "Cluster Vials", ["multi", "poison_bomb", 2, .6]], ["屍體毒爆", "Corpse Bomb", ["kill", 2, null, "poison_bomb", .6]]],
      ["venom", 1, "caltrops", "dat", ["沿路撒釘", "Littered Path", ["walk", 200, "caltrops", .5]], ["釘刺陷阱", "Spike Trap", ["pull", "caltrops", 260], ["expose", "caltrops", .15, 5]]],
      ["venom", 2, "enchant_poison", "tct", ["毒血噴濺", "Toxic Blood", ["kill", 2, null, "venom_dust", .6]], ["劇毒普攻", "Venomous Strikes", ["basic", .2, "envenom", 1.2]]],
      ["venom", 2, "venom_dust", "dat", ["隨身毒雲", "Trailing Cloud", ["walk", 220, "venom_dust", .5]], ["毒雲爆炸", "Volatile Cloud", ["burst", "venom_dust", .15], ["pull", "venom_dust", 220]]],
      ["venom", 2, A + "deadly_poison", "tct", ["越殺越毒", "Rampage", ["sustain", A + "deadly_poison", 1.5]], ["一口氣爆發", "All at Once", ["skill", A + "deadly_poison", { duration: -.4, cd: .4 }], ["buffs", A + "deadly_poison", { crit: .25 }, 4]]],
      ["venom", 2, A + "create_poison", "dac", ["三毒齊發", "Three Flasks", ["multi", A + "create_poison", 2, .6]], ["腐蝕池", "Corrosive Pool", ["pull", A + "create_poison", 240], ["expose", A + "create_poison", .2, 5]]],
      ["venom", 2, A + "poison_react", "tct", ["以毒還毒", "Eye for an Eye", ["hurt", 2, "poison_bomb", .8]], ["毒霧護身", "Miasma Guard", ["after", A + "poison_react", T + "poison_smoke", 1], ["buffs", A + "poison_react", { reduction: .2 }, 6]]],
      ["venom", 3, T + "poison_smoke", "dat", ["毒沼足跡", "Poisoned Steps", ["form", T + "poison_smoke", "a", "走過的地方都留下毒沼，把怪引過來就好。", "you leave pools of poison wherever you walk."]],
        ["吞噬毒霧", "Devouring Miasma", ["form", T + "poison_smoke", "b", "會把敵人吸過來，結束時大爆炸。", "the cloud drags enemies in and explodes at the end."]]],
      ["venom", 3, T + "hallucination_walk", "tct", ["殘影飛刃", "Afterimage Blades", ["walk", 130, T + "cross_ripper_slasher", .5, T + "hallucination_walk"]], ["幻影反擊", "Phantom Riposte", ["hurt", 1.5, T + "dark_claw", 1]]],
    ],
    routes: [
      { key: "blade", zh: "旋刃", en: "Whirling Blades", use: ["清怪", "Crowds"], play: ["衝進怪群一直轉，飛刃彈來彈去。", "Spin through the crowd while blades bounce around."],
        targets: ["third_rolling_cutter.a", "third_cross_ripper_slasher.a", "advanced_meteor_assault.b", "advanced_katar_mastery.b"] },
      { key: "execute", zh: "處刑", en: "Execution", use: ["打王", "Bosses"], play: ["瞬移到敵人身邊連斬，殺完換下一個。", "Teleport from target to target, slashing as you go."],
        targets: ["third_cross_impact.a", "third_dark_claw.a", "sonic_blow.a", "cloaking.a"] },
      { key: "venom", zh: "劇毒", en: "Venom", use: ["邊跑邊打", "On the move"], play: ["一直跑，走過的地方全是毒。", "Keep running; everything behind you is poison."],
        targets: ["third_poison_smoke.a", "venom_dust.a", "third_hallucination_walk.a", "enchant_poison.a"] },
    ],
  },
  warlock: {
    tiers: [["一轉・魔法師", "1st · Mage"], ["二轉・巫師", "2nd · Wizard"], ["三轉・咒術士", "3rd · Warlock"]],
    base: { damageMult: .3, maxHpPct: .3, damageReduction: .15, critChance: .1, critMult: .6, haste: .3, castHaste: .15, areaMult: .1 },
    lanes: [
      ["fire", "火與隕石", "Fire", "#ff9a5c", [{ areaMult: .08 }, { critChance: .05 }, { maxHpPct: .1 }, { critMult: .2 }]],
      ["arcane", "雷與念力", "Arcane", "#c9a2ff", [{ critMult: .2 }, { bossEliteMult: .12 }, { maxHpPct: .1 }, { haste: .06 }]],
      ["ice", "冰霜", "Frost", "#8fdcff", [{ damageReduction: .05 }, { maxHpPct: .1 }, { areaMult: .08 }, { critChance: .05 }]]],
    skills: [
      ["fire", 1, "firebolt", "dcn", ["引燃隕石", "Kindled Rock", ["nth", "firebolt", 4, T + "crimson_rock", .7]], ["火花四濺", "Flying Sparks", ["spread", "firebolt", 2, .5]]],
      ["fire", 1, "fire_wall", "dat", ["火牆行軍", "Marching Wall", ["walk", 200, "fire_wall", .6]], ["火牢", "Burning Cage", ["pull", "fire_wall", 260], ["expose", "fire_wall", .15, 4]]],
      ["fire", 1, "sight", "dan", ["火狩齊射", "Sight Barrage", ["after", "sight", "firebolt", 2]], ["焚身反擊", "Burning Rebuke", ["hurt", 2.5, "fire_pillar", .6]]],
      ["fire", 2, "meteor_storm", "dan", ["二波隕石", "Second Wave", ["echo", "meteor_storm", 1.2, .8]], ["末日詠唱", "Doom Chant", ["still", "meteor_storm", .3, 1.8]]],
      ["fire", 2, "fire_pillar", "dac", ["火柱陣", "Pillar Array", ["multi", "fire_pillar", 2, .6]], ["燃屍", "Pyre", ["kill", 2.5, null, "fire_pillar", .7]]],
      ["fire", 2, A + "gravity", "dac", ["黑洞", "Black Hole", ["pull", A + "gravity", 320], ["burst", A + "gravity", .12]], ["隨身重力", "Personal Gravity", ["walk", 230, A + "gravity", .6]]],
      ["fire", 2, A + "magic_power", "tct", ["過載", "Overload", ["after", A + "magic_power", T + "comet", .6]], ["魔力不絕", "Endless Power", ["sustain", A + "magic_power", 1.5]]],
      ["fire", 3, T + "comet", "dac", ["蓄力巨彗", "Gathering Comet", ["form", T + "comet", "a", "站著越久，彗星越大顆也越痛（5 秒到頂）。", "the longer you stand still, the bigger and harder it lands (5 s to peak)."], ["skill", T + "comet", { cd: 1.5 }]],
        ["彗星雨", "Comet Rain", ["form", T + "comet", "b", "變成一整片小彗星，隨機砸向敵人。", "becomes a rain of small comets on random enemies."], ["skill", T + "comet", { cd: 1.5 }]]],
      ["fire", 3, T + "crimson_rock", "dna", ["熔岩滾石", "Rolling Magma", ["form", T + "crimson_rock", "a", "岩石落地後往前滾，沿路輾過敵人。", "the rock keeps rolling and crushes everything in its way."]],
        ["岩漿坑", "Lava Pit", ["form", T + "crimson_rock", "b", "落點變成岩漿坑，持續燒 4 秒。", "leaves a pit of lava that burns for 4 s."]]],

      ["arcane", 1, "lightning", "dcn", ["連鎖閃電", "Chain Lightning", ["spread", "lightning", 3, .5]], ["靜電法杖", "Static Staff", ["basic", .25, "lightning", .8]]],
      ["arcane", 1, "thunderstorm", "dac", ["跟隨雷雲", "Following Storm", ["walk", 220, "thunderstorm", .6]], ["落雷反擊", "Thunder Rebuke", ["hurt", 2, "thunderstorm", 1]]],
      ["arcane", 1, "soul_strike", "dcn", ["怨靈", "Vengeful Spirits", ["kill", 1.2, null, "soul_strike", 1]], ["吸魂彈", "Siphoning Spirits", ["leech", "soul_strike", .05], ["echo", "soul_strike", .4, .6]]],
      ["arcane", 1, "napalm", "dac", ["念力共振", "Resonance", ["nth", "napalm", 3, A + "napalm_vulcan", .8]], ["念爆", "Mind Blast", ["burst", "napalm", .12], ["pull", "napalm", 180]]],
      ["arcane", 2, "jupitel_thunder", "dcn", ["雷球齊射", "Thunder Volley", ["multi", "jupitel_thunder", 3, .5]], ["雷球回擊", "Returning Thunder", ["echo", "jupitel_thunder", .5, .8]]],
      ["arcane", 2, "lord_of_vermilion", "dac", ["雷神降臨", "Thunder God", ["still", "lord_of_vermilion", .3, 1.8]], ["雷雨不息", "Unending Storm", ["after", "lord_of_vermilion", "thunderstorm", 1], ["every", 5, "thunderstorm", .7]]],
      ["arcane", 2, A + "napalm_vulcan", "dac", ["念力擴散", "Spreading Mind", ["multi", A + "napalm_vulcan", 2, .6]], ["念力鎖定", "Mind Lock", ["expose", A + "napalm_vulcan", .2, 5], ["cull", A + "napalm_vulcan", .4, .6]]],
      ["arcane", 2, A + "magic_crasher", "dac", ["近身魔擊", "Close Quarters", ["blink", A + "magic_crasher"], ["buffs", A + "magic_crasher", { reduction: .3 }, 3]], ["魔擊共鳴", "Crasher Echo", ["after", A + "magic_crasher", T + "tetra_vortex", .5]]],
      ["arcane", 2, A + "soul_drain", "dac", ["靈魂豐收", "Harvest", ["kill", 2, null, A + "soul_drain", .7]], ["生命虹吸", "Life Siphon", ["leech", A + "soul_drain", .06], ["pull", A + "soul_drain", 260]]],
      ["arcane", 3, T + "tetra_vortex", "dcn", ["漩渦分裂", "Split Vortex", ["form", T + "tetra_vortex", "a", "四道漩渦各打不同的敵人，並波及周圍。", "each vortex strikes a different enemy and those beside it."]],
        ["漩渦匯聚", "Converging Vortex", ["form", T + "tetra_vortex", "b", "把周圍的敵人捲到目標身上，一起挨打。", "drags nearby enemies onto the target and hits them all."]]],
      ["arcane", 3, T + "summon_spheres", "dnt", ["法球砲台", "Sphere Battery", ["form", T + "summon_spheres", "a", "法球不再繞圈，改成不停對敵人射擊。", "spheres stop orbiting and keep shooting instead."]],
        ["法球護盾", "Sphere Shield", ["form", T + "summon_spheres", "b", "法球貼身快轉，碰到就痛，期間受到的傷害 −25%。", "spheres spin tight and hurt on touch; you take 25% less damage."]]],

      ["ice", 1, "coldbolt", "dcn", ["冰箭散射", "Splitting Ice", ["spread", "coldbolt", 2, .5]], ["凍結連射", "Freezing Barrage", ["nth", "coldbolt", 4, "frost_nova", 1]]],
      ["ice", 1, "frost_diver", "cnc", ["冰痕爆裂", "Bursting Ice", ["after", "frost_diver", "coldbolt", 1]], ["冰封蔓延", "Creeping Frost", ["multi", "frost_diver", 3, 1], ["every", 6, "frost_nova", .7]]],
      ["ice", 2, "frost_nova", "dac", ["冰環突進", "Frost Rush", ["blink", "frost_nova"], ["refresh", "frost_nova"]], ["寒冰反震", "Icy Rebuke", ["hurt", 2.5, "frost_nova", 1]]],
      ["ice", 2, "storm_gust", "dac", ["跟隨風雪", "Walking Blizzard", ["walk", 280, "storm_gust", .5]], ["暴風眼", "Eye of the Storm", ["pull", "storm_gust", 340], ["still", "storm_gust", .2, 1]]],
      ["ice", 2, A + "ganbantein", "dac", ["破咒連鎖", "Chained Dispel", ["spread", A + "ganbantein", 3, .5]], ["真空", "Vacuum", ["pull", A + "ganbantein", 300], ["cull", A + "ganbantein", .4, .8]]],
      ["ice", 3, T + "jack_frost", "dac", ["碎冰連鎖", "Shattering Chain", ["form", T + "jack_frost", "a", "打到受寒或凍結的敵人會碎裂，碎冰再傷害旁邊的敵人。", "chilled or frozen enemies shatter and hurt those beside them."]],
        ["冰甲護身", "Ice Armor", ["form", T + "jack_frost", "b", "穿上冰甲 6 秒：受到的傷害 −25%，每秒往外爆一圈冰。", "six seconds of ice armor: 25% less damage taken and a burst of ice every second."]]],
      ["ice", 3, T + "frost_misty", "dat", ["隨身寒霧", "Wandering Mist", ["form", T + "frost_misty", "a", "會跟著你走，靠近的敵人都會變慢。", "the mist follows you and slows whoever comes close."]],
        ["冰棺", "Ice Coffin", ["form", T + "frost_misty", "b", "結束時整片凍結 2 秒並炸開。", "the mist ends by freezing everything for 2 s and bursting."]]],
    ],
    routes: [
      { key: "comet", zh: "彗星", en: "Comet", use: ["清怪", "Crowds"], play: ["站穩詠唱，巨大彗星一次砸光。", "Stand firm and drop one giant comet."],
        targets: ["third_comet.a", "third_crimson_rock.a", "meteor_storm.b", "advanced_magic_power.a"] },
      { key: "sphere", zh: "元素球", en: "Elemental Spheres", use: ["打王", "Bosses"], play: ["法球自動射擊，漩渦把怪捲成一團。", "Spheres shoot on their own while vortices gather the crowd."],
        targets: ["third_summon_spheres.a", "third_tetra_vortex.b", "advanced_magic_crasher.b", "advanced_napalm_vulcan.b"] },
      { key: "frost", zh: "冰封", en: "Frozen Prison", use: ["安全", "Safe"], play: ["寒霧跟著你，靠近的怪先凍住再打碎。", "Mist surrounds you; whoever comes close freezes and shatters."],
        targets: ["third_jack_frost.a", "third_frost_misty.a", "storm_gust.a", "frost_nova.b"] },
    ],
  },
  rune_knight, ranger, arch_bishop,
  sura, royal_guard, mechanic, genetic, sorcerer, shadow_chaser, minstrel,
  kagerou, rebellion, star_emperor, soul_reaper, super_novice,
};
export const TREES = Object.freeze(Object.fromEntries(Object.entries(BASE).map(([id, tree]) => [id, { ...tree, routes: [...tree.routes, CLASSICS[id]] }])));
export const hasTree = id => Object.hasOwn(TREES, id);
