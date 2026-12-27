// 叛亂者的職業星盤。神槍手沒有二轉招式，所以只有兩階。格式說明在 ../data.js；["form", …] 的打法在 ../../jobs/forms.js。
const T = "third_";
export default {
  tiers: [["神槍手", "Gunslinger"], ["三轉・叛亂者", "3rd · Rebellion"]],
  base: { damageMult: .3, maxHpPct: .45, damageReduction: .12, critChance: .15, critMult: .5, haste: .25, areaMult: .1, speedMult: .08 },
  lanes: [
    ["dance", "槍舞", "Gun Dance", "#ffd27a", [{ areaMult: .1 }, { critChance: .06 }, { maxHpPct: .1 }]],
    ["hunt", "獵殺", "The Hunt", "#ff5f7a", [{ bossEliteMult: .15 }, { critMult: .25 }, { maxHpPct: .1 }]],
    ["blast", "爆破", "Demolition", "#ff9a5c", [{ areaMult: .1 }, { maxHpPct: .12 }, { haste: .08 }]]],
  skills: [
    ["dance", 1, "rapid_shower", "dnc", ["連射彈跳", "Skipping Rounds", ["spread", "rapid_shower", 3, .5]], ["雙槍連射", "Akimbo", ["multi", "rapid_shower", 1, .8]]],
    ["dance", 1, "desperado", "dan", ["亡命漫步", "Outlaw's Stroll", ["walk", 180, "desperado", .6]], ["困獸之鬥", "Cornered", ["hurt", 2.5, "desperado", .9], ["leech", "desperado", .03]]],
    ["dance", 2, T + "fire_dance", "dac", ["行走槍舞", "Walking Dance", ["form", T + "fire_dance", "a", "邊走邊開槍，子彈一直掃過身邊的敵人。", "keeps firing around you as you walk."]],
      ["八方彈幕", "Bullet Hell", ["form", T + "fire_dance", "b", "往八個方向射出貫穿彈，射程更遠。", "sends piercing shots far out in eight directions."]]],
    ["dance", 2, T + "round_trip", "dan", ["迴旋彈", "Boomerang Rounds", ["form", T + "round_trip", "a", "整群子彈一起飛出去，再一起飛回來。", "flies out as one swarm and comes back."]],
      ["回收射擊", "Reeling Shot", ["form", T + "round_trip", "b", "往十個方向射出貫穿彈，再把敵人全拉過來。", "pierces in ten directions, then drags everyone back to you."]]],

    ["hunt", 1, "tracking", "dcd", ["一槍斃命", "One Shot", ["still", "tracking", .35, 1.8], ["cull", "tracking", .35, .8]], ["貫穿狙擊", "Collateral", ["spread", "tracking", 4, .6]]],
    ["hunt", 1, "triple_action", "dnc", ["三連再三連", "Triple Triple", ["echo", "triple_action", .25, .7]], ["掃蕩", "Mop Up", ["refresh", "triple_action"], ["multi", "triple_action", 2, .5]]],
    ["hunt", 2, T + "crimson_marker", "dcn", ["獵殺名單", "Hit List", ["multi", T + "crimson_marker", 1, .8], ["after", T + "crimson_marker", T + "dragon_tail", .15]], ["頭號目標", "Most Wanted", ["expose", T + "crimson_marker", .2, 8], ["cull", T + "crimson_marker", .4, .6]]],
    ["hunt", 2, T + "dragon_tail", "dcd", ["飛彈齊射", "Missile Salvo", ["echo", T + "dragon_tail", .4, .4]], ["集束飛彈", "Cluster Missiles", ["spread", T + "dragon_tail", 2, .4], ["burst", T + "dragon_tail", .15]]],

    ["blast", 1, "spread_attack", "dac", ["近身轟擊", "Point Blank", ["blink", "spread_attack"], ["echo", "spread_attack", .4, .6]], ["霰彈火海", "Dragon's Breath", ["field", "spread_attack", .2], ["burst", "spread_attack", .1]]],
    ["blast", 1, "ground_drift", "dan", ["一路丟雷", "Trailing Grenades", ["walk", 190, "ground_drift", .7]], ["手榴彈雨", "Grenade Rain", ["multi", "ground_drift", 2, .6]]],
    ["blast", 2, T + "howling_mine", "dan", ["地雷陣", "Minefield", ["form", T + "howling_mine", "a", "在四周埋下一圈地雷，一起引爆。", "lays a ring of mines around you that go off together."]],
      ["追蹤地雷", "Seeker Mines", ["form", T + "howling_mine", "b", "地雷一顆接一顆，追著附近的敵人爆炸。", "drops mine after mine on nearby enemies."]]],
    ["blast", 2, T + "hammer_of_god", "dac", ["連環天雷", "Rolling Thunder", ["form", T + "hammer_of_god", "a", "雷柱分成四道，各自轟擊不同的敵人；被標記的傷害更高。", "splits into four bolts; marked enemies take more."]],
      ["天罰", "Divine Punishment", ["form", T + "hammer_of_god", "b", "先把敵人吸住，再落下一道巨大雷柱。", "holds enemies in place, then drops one enormous bolt."]]],
  ],
  routes: [
    { key: "dance", zh: "槍舞", en: "Gun Dance", use: ["清怪", "Crowds"], play: ["在怪群裡邊走邊開槍。", "Stroll through the crowd with both guns blazing."],
      targets: [T + "fire_dance.a", T + "round_trip.b", "desperado.a", "rapid_shower.a", "spread_attack.a"] },
    { key: "hunt", zh: "獵殺", en: "The Hunt", use: ["打王", "Bosses"], play: ["先標記，再讓飛彈自己追過去。", "Mark the target and let the missiles follow."],
      targets: [T + "dragon_tail.a", T + "crimson_marker.a", "tracking.a", "triple_action.a", "rapid_shower.b"] },
    { key: "blast", zh: "爆破", en: "Demolition", use: ["大範圍", "Wide"], play: ["到處埋地雷，最後落下一道天雷。", "Mines everywhere, then one bolt from above."],
      targets: [T + "howling_mine.a", T + "hammer_of_god.b", "ground_drift.a", "spread_attack.b", "triple_action.b"] },
  ],
};
