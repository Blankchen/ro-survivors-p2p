// 超級初心者的職業星盤：六個一轉職業的招式任選。格式說明在 ../data.js；["form", …] 的打法在 ../../jobs/forms.js。
// 每帶一種一轉職業的招式，兩招三轉招式都會變強，所以推薦路線會跨職業挑招。
const T = "third_", HIT = T + "sn_breakthrough", LIMIT = T + "sn_limit_break";
export default {
  tiers: [["六種一轉", "Six First Jobs"], ["超級初心者", "Super Novice"]],
  base: { damageMult: .35, maxHpPct: .6, damageReduction: .15, critChance: .15, critMult: .5, haste: .3, castHaste: .2, areaMult: .1, speedMult: .05 },
  lanes: [
    ["blade", "劍與刃", "Blades", "#ff9a7a", [{ critChance: .05 }, { maxHpPct: .1 }, { critMult: .2 }, { damageReduction: .04 }, { bossEliteMult: .12 }]],
    ["spell", "魔與聖", "Spells", "#a9b8ff", [{ areaMult: .08 }, { haste: .06 }, { maxHpPct: .1 }, { critChance: .05 }, { damageReduction: .04 }]],
    ["tools", "弓與車", "Bows and Carts", "#ffd36b", [{ areaMult: .08 }, { speedMult: .05 }, { critMult: .2 }, { maxHpPct: .1 }, { haste: .06 }]]],
  skills: [
    ["blade", 1, "bash", "dcn", ["破甲重擊", "Armor Breaker", ["expose", "bash", .15, 5], ["nth", "bash", 3, HIT, .5]], ["震地衝擊", "Shockwave", ["spread", "bash", 3, .6]]],
    ["blade", 1, "envenom", "dcn", ["毒刃連刺", "Venom Flurry", ["echo", "envenom", .3, .7]], ["毒發身亡", "Lethal Dose", ["burst", "envenom", .15], ["cull", "envenom", .4, .6]]],
    ["blade", 1, "magnum", "dac", ["火焰足跡", "Burning Steps", ["walk", 200, "magnum", .6]], ["連環爆裂", "Chain Blast", ["pull", "magnum", 220], ["burst", "magnum", .12]]],
    ["blade", 1, "poison_bomb", "dan", ["毒彈連鎖", "Chain Reaction", ["burst", "poison_bomb", .15]], ["毒霧", "Toxic Cloud", ["field", "poison_bomb", .25]]],
    ["blade", 1, "sword_dance", "dan", ["殺戮之舞", "Dance of Slaughter", ["kill", 2, null, "sword_dance", .7]], ["劍氣四射", "Flying Edges", ["spread", "sword_dance", 2, .4]]],
    ["blade", 1, "fan_of_knives", "dac", ["步步飛刀", "Strolling Knives", ["walk", 170, "fan_of_knives", .5]], ["飛刀風暴", "Knife Storm", ["still", "fan_of_knives", .3, 1.5]]],
    ["blade", 2, HIT, "dac", ["六連破格", "Six-Hit Breakthrough", ["form", HIT, "a", "連續衝向六名敵人，一人一擊。", "rushes six enemies in a row, one blow each."]],
      ["破格震波", "Breakthrough Wave", ["form", HIT, "b", "衝擊波變大，之後再分裂成六個小震波。", "makes a far larger shock that splits into six more."]]],
    ["blade", 2, LIMIT, "tct", ["極限連擊", "Limitless Combo", ["every", 6, HIT, .2], ["sustain", LIMIT, 1.5]], ["極限行軍", "Limitless March", ["walk", 170, HIT, .5, LIMIT], ["buffs", LIMIT, { crit: .15 }, 8]]],

    ["spell", 1, "firebolt", "dcn", ["火箭齊發", "Fire Volley", ["multi", "firebolt", 2, .5]], ["點燃", "Ignite", ["field", "firebolt", .2]]],
    ["spell", 1, "heal", "dca", ["聖光爆發", "Burst of Light", ["echo", "heal", .5, .7]], ["充滿元氣", "Full of Vigor", ["buffs", "heal", { reduction: .1, damage: .12 }, 5]]],
    ["spell", 1, "soul_strike", "dcn", ["靈魂分裂", "Split Souls", ["multi", "soul_strike", 2, .5]], ["靈魂回收", "Reclaimed Souls", ["leech", "soul_strike", .04], ["cull", "soul_strike", .4, .6]]],
    ["spell", 1, "blessing", "tct", ["戰意祝福", "Battle Blessing", ["buffs", "blessing", { damage: .12, crit: .1 }, 8]], ["祝福一擊", "Blessed Blow", ["after", "blessing", HIT, 1], ["sustain", "blessing", 1]]],
    ["spell", 1, "thunderstorm", "dan", ["雷雲追身", "Following Cloud", ["walk", 220, "thunderstorm", .6]], ["雷霆萬鈞", "Heavy Thunder", ["echo", "thunderstorm", .8, .7]]],
    ["spell", 1, "holy_light", "dcn", ["聖光連鎖", "Chained Light", ["spread", "holy_light", 3, .5]], ["天降聖光", "Light from Above", ["echo", "holy_light", .5, .7]]],

    ["tools", 1, "double_strafe", "dcd", ["二連再二連", "Double Double", ["echo", "double_strafe", .25, .7]], ["要害", "Vital Spot", ["cull", "double_strafe", .4, .8], ["expose", "double_strafe", .1, 4]]],
    ["tools", 1, "mammonite", "dcd", ["砸錢連打", "Cash Combo", ["echo", "mammonite", .3, .7]], ["金幣四濺", "Coin Spray", ["spread", "mammonite", 4, .5]]],
    ["tools", 1, "arrow_shower", "dac", ["扇形回射", "Return Volley", ["echo", "arrow_shower", .5, .7]], ["四面箭雨", "Arrows All Around", ["multi", "arrow_shower", 2, .6]]],
    ["tools", 1, "cart_revolution", "dan", ["推車連撞", "Repeated Ramming", ["echo", "cart_revolution", .4, .7]], ["橫衝直撞", "Run Them Down", ["blink", "cart_revolution"], ["burst", "cart_revolution", .12]]],
    ["tools", 1, "arrow_rain", "dan", ["箭雨連綿", "Endless Rain", ["echo", "arrow_rain", .8, .7]], ["追身箭雨", "Following Rain", ["walk", 220, "arrow_rain", .6]]],
    ["tools", 1, "zeny_rain", "dan", ["金幣風暴", "Coin Storm", ["echo", "zeny_rain", .8, .7]], ["見錢眼開", "Money Magnet", ["pull", "zeny_rain", 280], ["burst", "zeny_rain", .12]]],
  ],
  routes: [
    { key: "blade", zh: "破格", en: "Breakthrough", use: ["打王", "Bosses"], play: ["突破極限後衝上去連打。", "Break your limits and rush in swinging."],
      targets: [HIT + ".a", LIMIT + ".a", "bash.a", "firebolt.a", "double_strafe.b"] },
    { key: "spell", zh: "六藝魔法", en: "Six-Art Magic", use: ["清怪", "Crowds"], play: ["雷雲跟著走，靈魂和火箭自己找敵人。", "A thundercloud follows you while bolts find their targets."],
      targets: ["thunderstorm.a", "soul_strike.a", "firebolt.a", "bash.b", "arrow_shower.a", "heal.b"] },
    { key: "tools", zh: "萬用工具", en: "Every Tool", use: ["範圍", "Wide"], play: ["箭雨和推車把整片掃乾淨。", "Sweep the field with arrows and your cart."],
      targets: ["arrow_rain.b", "cart_revolution.a", "arrow_shower.b", "zeny_rain.a", "envenom.b", "holy_light.a"] },
  ],
};
