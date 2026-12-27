// 獵靈士的職業星盤。格式說明在 ../data.js；["form", …] 的打法在 ../../jobs/forms.js。
const T = "third_";
export default {
  tiers: [["跆拳少年", "Taekwon"], ["悟靈士", "Soul Linker"], ["三轉・獵靈士", "3rd · Soul Reaper"]],
  base: { damageMult: .25, maxHpPct: .4, damageReduction: .12, critChance: .12, critMult: .45, haste: .25, castHaste: .2, areaMult: .1 },
  lanes: [
    ["esper", "靈體", "Espers", "#a9b8ff", [{ areaMult: .08 }, { haste: .06 }, { maxHpPct: .08 }, { critChance: .05 }]],
    ["curse", "詛咒", "Curses", "#c46bff", [{ maxHpPct: .1 }, { areaMult: .08 }, { damageReduction: .05 }, { critMult: .2 }]],
    ["reap", "收割", "Harvest", "#7fd8ff", [{ bossEliteMult: .12 }, { critMult: .2 }, { critChance: .05 }, { haste: .06 }]]],
  skills: [
    ["esper", 1, "tornado_kick", "dac", ["旋風步", "Whirlwind Steps", ["walk", 180, "tornado_kick", .6]], ["龍捲踢", "Cyclone Kick", ["pull", "tornado_kick", 280], ["echo", "tornado_kick", .4, .5]]],
    ["esper", 1, "sprint", "tct", ["靈體疾走", "Spirit Run", ["walk", 150, "estin", .8, "sprint"]], ["助跑", "Running Start", ["buffs", "sprint", { damage: .2, crit: .15 }, 6]]],
    ["esper", 2, "estin", "dan", ["靈風連環", "Chained Gusts", ["spread", "estin", 2, .5]], ["靈風漩渦", "Spirit Vortex", ["pull", "estin", 280], ["echo", "estin", .5, .6]]],
    ["esper", 2, "esma", "dcn", ["靈箭齊射", "Spirit Volley", ["multi", "esma", 2, .6]], ["靈箭追魂", "Soul Seeker", ["cull", "esma", .4, .7], ["leech", "esma", .03]]],
    ["esper", 3, T + "eswhoo", "dan", ["靈體護身", "Spirit Whirl", ["form", T + "eswhoo", "a", "靈體繞著你盤旋，跟著你走並把敵人捲過來。", "whirls around you as you walk, drawing enemies in."]],
      ["靈體橫掃", "Spirit Sweep", ["form", T + "eswhoo", "b", "靈體捲出去橫掃一圈再飛回來。", "sweeps out through the crowd and back."]]],
    ["esper", 3, T + "espa", "dcn", ["靈體群襲", "Spirit Pack", ["form", T + "espa", "a", "靈體接連撲向四名敵人，波及旁邊。", "sends spirits at four enemies in turn, splashing those beside them."]],
      ["靈體貫穿", "Spirit Lance", ["form", T + "espa", "b", "靈體往前方貫穿一整排敵人，連續兩次。", "drives spirits through a whole line of enemies, twice."]]],

    ["curse", 1, "roundhouse", "dac", ["連環轉身", "Spinning Chain", ["echo", "roundhouse", .4, .7]], ["掃堂腿", "Sweeping Leg", ["burst", "roundhouse", .13], ["expose", "roundhouse", .1, 4]]],
    ["curse", 1, "counter_kick", "dac", ["見招拆招", "Read the Move", ["hurt", 1.8, "counter_kick", .8], ["leech", "counter_kick", .05]], ["怨念反擊", "Spiteful Counter", ["after", "counter_kick", T + "curse_explosion", .4]]],
    ["curse", 2, "kaizel", "tct", ["死而復生", "Back from the Dead", ["hurt", 3, T + "soul_curse", .7], ["buffs", "kaizel", { damage: .15 }, 15]], ["靈魂護體", "Soul Ward", ["buffs", "kaizel", { reduction: .12, crit: .1 }, 15]]],
    ["curse", 3, T + "curse_explosion", "dan", ["詛咒足跡", "Trail of Curses", ["form", T + "curse_explosion", "a", "黑暗能量往前方一路炸開並緩速敵人。", "erupts in a line ahead of you, slowing enemies."]],
      ["詛咒分裂", "Splitting Curse", ["form", T + "curse_explosion", "b", "爆炸後再分裂成六個小爆炸。", "splits into six smaller blasts."]]],
    ["curse", 3, T + "soul_curse", "aca", ["咒爆連動", "Cursed Detonation", ["after", T + "soul_curse", T + "curse_explosion", .4]], ["萬咒歸宗", "Gathered Curses", ["pull", T + "soul_curse", 340], ["expose", T + "soul_curse", .2, 6], ["kill", 2, null, T + "curse_explosion", .4]]],

    ["reap", 1, "heel_drop", "dcd", ["連環劈腿", "Axe Kick Chain", ["refresh", "heel_drop"], ["blink", "heel_drop"]], ["震地劈腿", "Quaking Heel", ["spread", "heel_drop", 4, .6]]],
    ["reap", 2, "estun", "dcd", ["靈魂震盪", "Soul Tremor", ["expose", "estun", .18, 5], ["echo", "estun", .4, .6]], ["靈魂衝擊波", "Soul Wave", ["spread", "estun", 4, .6]]],
    ["reap", 3, T + "soul_explosion", "dac", ["靈魂連爆", "Soul Chain", ["multi", T + "soul_explosion", 2, .6], ["burst", T + "soul_explosion", .15]], ["靈魂收割", "Reaping", ["cull", T + "soul_explosion", .5, .8], ["refresh", T + "soul_explosion"], ["echo", T + "soul_explosion", .5, .5]]],
    ["reap", 3, T + "soul_collect", "tct", ["豐收", "Bountiful Harvest", ["every", 3.5, T + "soul_explosion", .5], ["sustain", T + "soul_collect", 1.5]], ["亡者行軍", "March of the Dead", ["walk", 180, T + "espa", .6, T + "soul_collect"], ["buffs", T + "soul_collect", { crit: .15 }, 10]]],
  ],
  routes: [
    { key: "esper", zh: "靈體", en: "Espers", use: ["清怪", "Crowds"], play: ["靈體繞著你轉，走進怪群就好。", "Spirits whirl around you; just walk in."],
      targets: [T + "eswhoo.a", T + "espa.a", "estin.b", "esma.a", "tornado_kick.a"] },
    { key: "curse", zh: "詛咒", en: "Curses", use: ["控場", "Control"], play: ["先下詛咒，再一路引爆。", "Curse them, then set it all off."],
      targets: [T + "curse_explosion.b", T + "soul_curse.a", "kaizel.a", "counter_kick.b", "roundhouse.b"] },
    { key: "reap", zh: "收割", en: "Harvest", use: ["打王", "Bosses"], play: ["收集靈魂，一次一次引爆在王身上。", "Gather souls and burst them on the boss."],
      targets: [T + "soul_explosion.b", T + "soul_collect.a", "estun.a", "heel_drop.a", "counter_kick.a"] },
  ],
};
