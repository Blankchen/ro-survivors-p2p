// 拳皇的職業星盤。格式說明在 ../data.js；["form", …] 的打法在 ../../jobs/forms.js。
const T = "third_";
export default {
  tiers: [["跆拳少年", "Taekwon"], ["拳聖", "Star Gladiator"], ["三轉・拳皇", "3rd · Star Emperor"]],
  base: { damageMult: .25, maxHpPct: .4, damageReduction: .12, critChance: .12, critMult: .45, haste: .25, areaMult: .1, speedMult: .08 },
  lanes: [
    ["sun", "太陽", "Sun", "#ffa24a", [{ areaMult: .08 }, { maxHpPct: .1 }, { critChance: .05 }, { haste: .06 }]],
    ["moon", "月亮", "Moon", "#d8c8ff", [{ critMult: .2 }, { bossEliteMult: .12 }, { critChance: .05 }, { maxHpPct: .08 }]],
    ["star", "星星", "Star", "#ffe37a", [{ haste: .06 }, { areaMult: .08 }, { damageReduction: .05 }, { critMult: .2 }]]],
  skills: [
    ["sun", 1, "tornado_kick", "dac", ["旋風步", "Whirlwind Steps", ["walk", 180, "tornado_kick", .6]], ["龍捲踢", "Cyclone Kick", ["pull", "tornado_kick", 280], ["echo", "tornado_kick", .4, .5]]],
    ["sun", 1, "sprint", "tct", ["火輪疾走", "Blazing Sprint", ["walk", 140, "tornado_kick", .8, "sprint"]], ["助跑", "Running Start", ["buffs", "sprint", { damage: .2, crit: .15 }, 6]]],
    ["sun", 2, "warmth_sun", "dat", ["烈日", "Scorching Sun", ["nth", "warmth_sun", 1, "solar_burst", 1.5], ["burst", "warmth_sun", .1]], ["日光普照", "Broad Daylight", ["pull", "warmth_sun", 300], ["leech", "warmth_sun", .05]]],
    ["sun", 2, "solar_burst", "dac", ["太陽風", "Solar Wind", ["multi", "solar_burst", 2, .6]], ["餘焰", "Afterglow", ["field", "solar_burst", .2], ["echo", "solar_burst", .5, .5]]],
    ["sun", 3, T + "prominence_kick", "dac", ["日珥連踢", "Flare Combo", ["form", T + "prominence_kick", "a", "連續衝到三名敵人身邊各踢一腳。", "rushes three enemies in turn."]],
      ["日冕", "Corona", ["form", T + "prominence_kick", "b", "踢中的地方噴出火柱，持續燃燒 3 秒。", "leaves pillars of fire burning for 3 s."]]],
    ["sun", 3, T + "universe_stance", "tct", ["日月同輝", "Sun and Moon", ["every", 6, T + "prominence_kick", .2], ["sustain", T + "universe_stance", 1]], ["宇宙步", "Cosmic Steps", ["walk", 180, "solar_burst", .8, T + "universe_stance"], ["buffs", T + "universe_stance", { damage: .12 }, 12]]],

    ["moon", 1, "heel_drop", "dcd", ["連環劈腿", "Axe Kick Chain", ["refresh", "heel_drop"], ["blink", "heel_drop"]], ["震地劈腿", "Quaking Heel", ["spread", "heel_drop", 4, .6]]],
    ["moon", 1, "counter_kick", "dac", ["見招拆招", "Read the Move", ["hurt", 1.8, "counter_kick", .8], ["leech", "counter_kick", .05]], ["以攻代守", "Best Defence", ["after", "counter_kick", "heel_drop", 1], ["buffs", "counter_kick", { reduction: .12 }, 4]]],
    ["moon", 2, "new_moon_kick", "dcd", ["朔月連跳", "New Moon Leaps", ["refresh", "new_moon_kick"], ["echo", "new_moon_kick", .4, .6]], ["暗月", "Dark Moon", ["expose", "new_moon_kick", .2, 5], ["cull", "new_moon_kick", .4, .6]]],
    ["moon", 3, T + "flash_kick", "dcn", ["流光", "Streaking Light", ["blink", T + "flash_kick"], ["multi", T + "flash_kick", 2, .6]], ["殘影踢", "Afterimage Kick", ["echo", T + "flash_kick", .35, .7], ["after", T + "flash_kick", T + "nova_explosion", .3]]],
    ["moon", 3, T + "nova_explosion", "dac", ["星光四射", "Radiating Nova", ["form", T + "nova_explosion", "a", "爆炸後星光再往前方連爆四次。", "follows the blast with four more marching forward."]],
      ["超新星", "Supernova", ["form", T + "nova_explosion", "b", "先把敵人全吸過來，再一次爆開。", "draws everyone in before a huge explosion."]]],

    ["star", 1, "roundhouse", "dac", ["連環轉身", "Spinning Chain", ["echo", "roundhouse", .4, .7]], ["掃堂腿", "Sweeping Leg", ["burst", "roundhouse", .13], ["expose", "roundhouse", .1, 4]]],
    ["star", 2, "full_moon_kick", "dac", ["滿月之舞", "Full Moon Dance", ["walk", 190, "full_moon_kick", .6]], ["月圓", "Moonrise", ["pull", "full_moon_kick", 280], ["leech", "full_moon_kick", .04]]],
    ["star", 3, T + "star_emperor_advent", "dan", ["流星雨", "Meteor Shower", ["form", T + "star_emperor_advent", "a", "星星分散開來，追著附近的敵人砸下。", "scatters the stars over nearby enemies."]],
      ["帝星墜落", "Falling Emperor", ["form", T + "star_emperor_advent", "b", "所有星星合成一顆，砸出一大片並暈眩敵人。", "merges them into one star that crushes and stuns a wide area."]]],
    ["star", 3, T + "gravity_control", "aca", ["重力墜星", "Gravity Well", ["after", T + "gravity_control", T + "star_emperor_advent", .6]], ["黑洞", "Black Hole", ["pull", T + "gravity_control", 380], ["expose", T + "gravity_control", .2, 5], ["echo", T + "gravity_control", 1, .6]]],
  ],
  routes: [
    { key: "sun", zh: "太陽", en: "Sun", use: ["清怪", "Crowds"], play: ["踢到哪燒到哪，太陽一直掛在身上。", "Everything you kick burns, with the sun always up."],
      targets: [T + "prominence_kick.b", T + "universe_stance.a", "solar_burst.a", "warmth_sun.b", "tornado_kick.a"] },
    { key: "moon", zh: "月亮", en: "Moon", use: ["打王", "Bosses"], play: ["閃光踢貼身，星印引爆新星。", "Flash kicks up close, then detonate the seals."],
      targets: [T + "flash_kick.b", T + "nova_explosion.b", "new_moon_kick.b", "counter_kick.a", "heel_drop.b"] },
    { key: "star", zh: "星星", en: "Star", use: ["遠攻", "Ranged"], play: ["先用重力抓住敵人，再讓星星砸下來。", "Catch them with gravity, then bring down the stars."],
      targets: [T + "star_emperor_advent.b", T + "gravity_control.a", "full_moon_kick.b", "roundhouse.a", "counter_kick.b"] },
  ],
};
