// 第四章：機械遺跡、機械工廠、生體研究所兩層，以及冬至、新年兩張節慶支線。
// 生體研究所沿用遊戲原有的地圖、音樂與實驗體圖集；頭目是另立的強化版，招式與地下一樓那六隻不同。
import { bossAttackRate } from "../../../standalone-boss-fury.js";

const share = boss => boss.worldShare ?? boss.hp / boss.maxHp;
// 血量低於 at 改用另一套動作。滿階裝備的關卡另有半血狂暴，這裡的門檻刻意錯開。
const below = (at, calm, wild) => (game, boss, cast) => (share(boss) <= at ? wild : calm)(game, boss, cast);
// 連段：每隔 gap 秒接下一個動作。進入狂暴時中斷，跟 repeat 一致。裡面不能放 summon。
const combo = (gap, ...steps) => (game, boss, cast) => {
  const fury = boss.tierFury;
  steps.forEach((step, i) => i && game.schedule(gap * i / bossAttackRate(boss), () => {
    if (!boss.dead && !boss.removed && boss.tierFury === fury) step(game, boss, cast);
  }));
  return steps[0](game, boss, cast) + gap * (steps.length - 1);
};
// 替附近血量比例最低的頭目回血（含自己）。只有主機改血量，隊友等主機同步。
const mend = (part, reach) => (game, boss) => {
  boss.setState("attack");
  if (game.coop?.replica) return .7;
  const hurt = game.bosses.filter(b => !b.dead && !b.removed && b.hp > 0 && b.hp < b.maxHp && Math.hypot(b.x - boss.x, b.y - boss.y) <= reach)
    .sort((a, b) => share(a) - share(b))[0];
  if (hurt) {
    hurt.hp = Math.min(hurt.maxHp, hurt.hp + Math.round(hurt.maxHp * part));
    game.events.onBosses(game.bosses);
  }
  return .7;
};

// 頭目名單與基準數值（同 stages-maps.json）。改數值會讓架構另立分身，所以只改出場時間，強弱用關卡腳本的 bossHp／bossDmg 調。
const BOSSES = {
  c4_biolab: [["seyren_windsor", 2750000, 182], ["eremes_guile", 3170000, 191], ["whitesmith_howard", 3580000, 201],
    ["lord_knight_seyren", 3990000, 211], ["assassin_cross_eremes", 14200000, 245]],
  c4f_newyear: [["c4f_wooden_golem", 2470000, 199], ["c4f_the_paper", 2840000, 207], ["c4f_green_maiden", 3210000, 215],
    ["c4f_white_lady", 3590000, 223], ["c4f_wanderer", 3960000, 231], ["c4f_zhu_po_long", 16920000, 268]],
};
const at = (stage, times) => BOSSES[stage].map(([id, hp, damage], i) => ({ id, t: times[i], hp, damage }));
const ease = (stage, hp, damage) => ({ bossHp: Object.fromEntries(BOSSES[stage].map(([id, full]) => [id, Math.round(full * hp)])),
  bossDmg: Object.fromEntries(BOSSES[stage].map(([id]) => [id, damage])) });

export default {
  id: "chapter4",
  stages: ["c4_juperos", "c4_kiel", "c4_biolab", "c4_biolab3", "c4f_dongzhi", "c4f_newyear"],
  tune: {
    // 走廊窄、怪物容易擠成一團，同樣數值實測比前後兩關都難，所以調低小怪倍率，並讓騎士領主提早登場，不與十字刺客同時出現。
    c4_biolab: { mood: "sick", mult: 7.9, hpMult: 1.85, bosses: at("c4_biolab", [100, 220, 330, 435, 540]),
      script: ease("c4_biolab", .94, .93) },
    // 原本四種有三種是遠程，補兩種近戰實驗體，最後一波才不會只剩彈幕。
    // 這張地圖套紅色調會變成一片秋天草地，實驗體也看不清楚，改用冷色。
    c4_biolab3: { mood: "nether", monsters: ["howard_alt_eisen", "margaretha_sorin", "wickebine_tres", "cecil_damon", "kathryne_keyron", "egnigem_cenia"] },
    // 兩張節慶支線與最深處同級，不再往上疊：原數值連三轉的輸出都來不及在時限內打倒豬婆龍。
    // 冬至把慢而厚的元宵童子、玩具士兵排到後段：原順序最後一波幾乎全是高速雪獸，會被圍死。
    c4f_dongzhi: { mood: "moon", mult: 8.8, hpMult: 2, monsters: ["c4f_siroma", "c4f_xmas_cookie", "c4f_snowier", "c4f_cruiser", "c4f_dumpling"] },
    c4f_newyear: { mult: 9.3, hpMult: 1.95, bosses: at("c4f_newyear", [85, 180, 270, 350, 435, 540]), script: ease("c4f_newyear", .74, .94) },
  },
  skills: k => ({
    // ---- 朱諾遺跡：還在運轉的防衛系統 ----
    dame_of_sentinel: [
      ["警戒掃描", "Sentry Sweep", 8, 600, k.spokes(2, 560, 3, 1150, 1.5)],
      ["定點排除", "Marked Removal", 8, 660, k.barrage(4, 74, 1150, .4, 90, 1.6, "thunder")],
      ["近身斥力", "Repulse", 7, 230, k.burst(215, 1150, 1.8)],
    ],
    gemini_s58: [
      ["雙體換位", "Twin Exchange", 9, 660, k.repeat(2, 1.2, k.blink(125, 1050, 1.6))],
      ["冷卻液噴射", "Coolant Jet", 7, 400, k.spray(390, .36, 1050, 1.7)],
      ["鏡像夾擊", "Mirror Pincer", 11, 520, combo(1.1, k.cone(330, .7, 1000, 1.5, "water"), k.leap(110, 1050, 1.7, "water"))],
    ],
    monemus: [
      ["爐心外洩", "Core Leak", 10, 660, k.fire(5, 82, 1200, .32, 180, 1.4, 3)],
      ["熱浪外擴", "Heat Bloom", 13, 560, k.rings([160, 310, 460], 1.2, 2000, 1.7)],
      ["熔臂重壓", "Molten Press", 8, 440, k.leap(135, 1350, 2.1, "fire")],
    ],
    apocalipse: [
      ["六臂連打", "Six-Arm Barrage", 7, 280, k.repeat(4, .4, k.cone(265, .5, 950, 1))],
      ["飛彈覆蓋", "Missile Carpet", 10, 700, k.barrage(9, 66, 1150, .2, 240, 1.4, "fire")],
      ["履帶輾壓", "Tread Crush", 8, 560, k.repeat(2, 1.2, k.charge(540, 100, 1200, 1.7, "dust", { streak: true }))],
    ],
    vesper: [
      ["審判光束", "Verdict Beam", 7, 600, below(.7,
        k.charge(580, 96, 1200, 1.9, "blaze", { streak: true }),
        k.repeat(2, 1.2, k.charge(580, 96, 1150, 1.8, "blaze", { streak: true })))],
      ["天頂齊射", "Zenith Salvo", 9, 720, below(.35, k.barrage(7, 80, 1200, .26, 210, 1.6, "holy"), k.barrage(11, 76, 1150, .2, 250, 1.6, "holy"))],
      ["過載柵欄", "Overload Grid", 14, 680, k.lanes(5, 104, 900, 1450, .24)],
      ["獸核咆哮", "Beastcore Roar", 11, 420, below(.35, k.burst(265, 1350, 2.1), combo(1.4, k.burst(245, 1250, 1.9), k.rings([330, 480], .9, 1300, 1.7)))],
      ["重啟哨兵", "Reboot Sentries", 22, 720, k.summon("venatu", 3)],
    ],
    // ---- 齊爾的機械工廠：失控的產線 ----
    rsx_0806: [
      ["液壓重拳", "Hydraulic Fist", 6, 270, k.cone(265, .7, 1050, 2)],
      ["震地步", "Stamping Gait", 11, 480, k.repeat(3, .95, k.burst(190, 950, 1.4))],
      ["機體衝撞", "Chassis Ram", 8, 540, k.charge(520, 108, 1300, 2)],
    ],
    alicel_prototype: [
      ["旋刃突進", "Rotor Lunge", 7, 520, k.repeat(3, .9, k.charge(380, 74, 900, 1.3, "dust", { streak: true }))],
      ["試射彈道", "Test Trajectory", 9, 680, k.barrage(6, 60, 1000, .35, 60, 1.4, "gold")],
      ["失衡迴旋", "Unbalanced Spin", 12, 560, k.spokes(5, 520, 2, 1300, 1.6)],
    ],
    aliot_guardian: [
      ["守衛盾擊", "Guardian Bash", 6, 260, k.cone(250, 1.05, 1100, 1.9, "gold")],
      ["封鎖通道", "Seal the Corridor", 14, 660, k.lanes(4, 112, 820, 1500, .22)],
      ["燃油彈", "Fuel Canister", 10, 660, k.fire(4, 86, 1200, .4, 150, 1.4, 3)],
    ],
    aliza_head_maid: [
      ["掃除時間", "Cleaning Time", 7, 300, k.repeat(2, .7, k.cone(285, 1, 1000, 1.5))],
      ["餐刀投擲", "Cutlery Toss", 8, 660, k.barrage(8, 54, 950, .16, 170, 1.2, "slash")],
      ["禮貌性接近", "Polite Approach", 9, 640, combo(1.3, k.blink(110, 950, 1.5), k.burst(190, 950, 1.6))],
      ["呼叫女僕", "Ring for Service", 21, 700, k.summon("aliza", 3)],
    ],
    kiel_d01: [
      ["殘像錯位", "Afterimage Shift", 8, 680, below(.7, k.repeat(2, 1.15, k.blink(130, 1050, 1.8)), k.repeat(3, .95, k.blink(125, 950, 1.7)))],
      ["暗影指令", "Shadow Command", 7, 320, k.cone(315, .9, 1050, 2, "dark")],
      ["重力塌縮", "Gravity Collapse", 13, 640, below(.35, k.rings([480, 330, 180], 1.1, 1900, 1.9), combo(1.2, k.rings([480, 330, 180], .9, 1700, 1.8), k.blink(150, 1000, 1.8)))],
      ["回路過載", "Circuit Overload", 14, 700, k.chain(4, 240, 88, 48, 1250, .25)],
      ["產線加班", "Overtime Line", 21, 720, k.summon("constant", 4)],
    ],
    // ---- 生體工學研究所：保有本能的前衛職業 ----
    seyren_windsor: [
      ["集團擊退", "Line Breaker", 8, 440, combo(.9, k.cone(250, .6, 950, 1.4), k.leap(125, 1000, 1.7))],
      ["怒劍疾走", "Furious Advance", 8, 540, k.charge(520, 90, 1150, 1.9, "fire", { streak: true })],
      ["格擋反震", "Parry Shock", 7, 220, k.burst(200, 850, 1.5)],
    ],
    eremes_guile: [
      ["隱身伏殺", "Unseen Ambush", 8, 660, combo(1.25, k.blink(105, 950, 1.4), k.cone(230, .6, 700, 1.5, "venom"))],
      ["八連拳刃", "Eightfold Katar", 8, 250, k.repeat(4, .3, k.cone(235, .42, 850, .9))],
      ["撒毒", "Scatter Toxin", 11, 600, k.poison(4, 74, 1050, .3, 150, 1.2, 5, .28)],
    ],
    whitesmith_howard: [
      ["推車終結", "Cart Finisher", 9, 520, k.charge(500, 112, 1350, 2.3)],
      ["鐵鎚震盪", "Hammer Tremor", 10, 360, k.repeat(2, 1.1, k.burst(230, 1100, 1.6))],
      ["灑金爆裂", "Coin Burst", 9, 640, k.barrage(7, 64, 1050, .22, 180, 1.4, "gold")],
    ],
    lord_knight_seyren: [
      ["螺旋貫穿", "Spiral Lance", 8, 620, k.charge(640, 72, 1200, 2.2, "blaze", { streak: true })],
      ["狂怒之後", "Past Reason", 9, 300, below(.5, k.repeat(2, .7, k.cone(280, .8, 1000, 1.6, "blaze")), k.repeat(4, .45, k.cone(280, .7, 850, 1.2, "blaze")))],
      ["焦土印記", "Scorched Trail", 12, 560, k.charge(520, 92, 1200, 1.7, "fire", { trailFire: { secs: 4, mult: .4 } })],
      ["頭骨震擊", "Skull Shock", 12, 480, k.gap(420, 66, 1450, .2)],
    ],
    assassin_cross_eremes: [
      ["靈魂斬波", "Soul Wave", 7, 620, below(.7, k.spray(560, .2, 1100, 1.9), k.repeat(2, .9, k.spray(560, .2, 1000, 1.7)))],
      ["無影連殺", "Shadowless Kill", 8, 680, below(.35, k.repeat(3, .95, k.blink(112, 920, 1.6)), k.repeat(5, .78, k.blink(105, 850, 1.4)))],
      ["十字迸發", "Cross Impact", 10, 420, combo(1, k.burst(180, 950, 1.6), k.spokes(4, 480, 2, 1050, 1.7))],
      ["致命劇毒", "Lethal Venom", 12, 680, below(.7, k.poison(5, 80, 1100, .3, 190, 1.4, 5, .32), k.poison(8, 78, 1050, .24, 230, 1.4, 6, .34))],
      ["死亡倒數", "Final Count", 15, 680, k.pillars(5, 90, 1150, .34, 200, .24)],
    ],
    // ---- 最深處：變異體與完成品 ----
    mutated_egnigem: [
      ["失控揮砍", "Wild Hacking", 6, 270, k.repeat(3, .5, k.cone(255, .75, 950, 1.2))],
      ["肉體膨脹", "Swelling Mass", 10, 300, k.burst(260, 1450, 2.1)],
      ["灼血撲擊", "Burning Blood", 9, 520, combo(1.1, k.leap(110, 1050, 1.6, "fire"), k.fire(3, 72, 950, .2, 90, 1.1, 2.5))],
    ],
    mutated_kavach: [
      ["畸形弓弦", "Warped String", 7, 660, k.repeat(3, .75, k.spray(540, .12, 900, 1.4))],
      ["散射雨", "Scatter Rain", 9, 700, k.barrage(10, 56, 1000, .16, 230, 1.2, "slash")],
      ["脫離跳", "Disengage", 9, 300, k.leap(100, 900, 1.5, "dust")],
    ],
    sniper_cecil: [
      ["精準狙擊", "Deadeye", 8, 700, k.spray(680, .09, 1300, 2.3)],
      ["鷹擊", "Falcon Dive", 9, 700, k.repeat(3, .85, k.barrage(1, 92, 950, .1, 0, 1.6, "gold"))],
      ["連環陷阱", "Snare Field", 13, 620, k.pillars(6, 74, 1300, .16, 200, .2)],
      ["疾風箭幕", "Gale Volley", 10, 560, k.cone(500, .5, 1150, 1.7, "sound")],
    ],
    mutated_errende: [
      ["逆轉祝福", "Inverted Blessing", 9, 660, k.barrage(5, 82, 1150, .32, 160, 1.5, "holy")],
      ["腐壞治癒", "Rotten Mending", 18, 620, mend(.03, 620)],
      ["聖痕擴散", "Spreading Stigma", 12, 520, k.rings([140, 280, 420], 1.1, 1900, 1.6)],
      ["重鎚", "Heavy Mace", 6, 240, k.cone(235, .7, 1050, 1.9, "gold")],
    ],
    high_priest_margaretha: [
      ["光之重壓", "Weight of Light", 9, 680, k.repeat(2, 1, k.barrage(1, 120, 1150, .1, 0, 2, "holy"))],
      ["淨化陣", "Purging Array", 14, 680, k.pillars(6, 92, 1200, .3, 210, .22)],
      ["代禱", "Intercession", 20, 640, mend(.04, 700)],
      ["聖域拒絕", "Sanctuary Denied", 11, 300, k.burst(250, 1300, 1.9)],
    ],
    high_wizard_kathryne: [
      ["隕石術式", "Meteor Formula", 9, 720, k.meteor()],
      ["暴風雪", "Whiteout", 10, 680, below(.7, k.barrage(8, 84, 1200, .22, 210, 1.5, "water"), k.barrage(12, 80, 1100, .17, 250, 1.5, "water"))],
      ["雷球貫通", "Thunder Orb", 7, 620, below(.35, k.spray(600, .16, 1150, 1.9), k.repeat(3, .8, k.spray(600, .16, 1000, 1.6)))],
      ["凍結新星", "Frost Nova", 9, 280, combo(1.1, k.burst(230, 1150, 1.9), k.blink(110, 950, 1.4))],
      ["怒雷領域", "Wrathful Field", 15, 700, below(.35, k.chain(4, 240, 88, 48, 1250, .24), k.chain(6, 230, 86, 48, 1200, .24))],
    ],
    // ---- 冬至：最長的夜晚，霜雪一波波壓上來 ----
    c4f_gazeti: [
      ["長夜冰箭", "Long-Night Arrows", 8, 660, k.repeat(2, .9, k.barrage(4, 62, 1000, .14, 150, 1.3, "water"))],
      ["霜牆", "Frost Wall", 14, 640, k.lanes(4, 108, 800, 1500, .2)],
      ["凍土推進", "Permafrost Push", 9, 500, k.charge(480, 100, 1250, 1.8)],
    ],
    c4f_freezer: [
      ["破冰水柱", "Icebreaker Jet", 7, 420, k.repeat(2, 1, k.spray(410, .3, 950, 1.5))],
      ["甲殼陀螺", "Shell Top", 9, 520, k.repeat(4, .75, k.leap(82, 850, 1.2, "water"))],
      ["寒潮", "Cold Tide", 12, 520, k.rings([150, 290, 430], 1, 1800, 1.6)],
    ],
    c4f_baby_hatii: [
      ["雪地追逐", "Snow Chase", 7, 560, k.repeat(3, .95, k.charge(420, 78, 900, 1.4, "dust", { streak: true }))],
      ["撲咬", "Pouncing Bite", 7, 440, combo(.9, k.leap(95, 900, 1.5, "flour"), k.cone(210, .7, 750, 1.4))],
      ["稚嫩長嚎", "Young Howl", 11, 360, k.cone(340, .9, 1150, 1.6, "sound")],
    ],
    c4f_stormy_knight: [
      ["風雪突刺", "Blizzard Thrust", 8, 580, k.charge(560, 84, 1100, 1.9, "dust", { streak: true })],
      ["旋風劍圈", "Cyclone Ring", 12, 600, k.spokes(6, 560, 2, 1350, 1.7)],
      ["落雷劍", "Lightning Blade", 9, 660, k.barrage(6, 72, 1100, .26, 180, 1.5, "thunder")],
      ["冰暴連鎖", "Icestorm Chain", 15, 660, k.chain(3, 240, 84, 46, 1300, .22)],
    ],
    c4f_ice_titan: [
      ["冰山崩落", "Iceberg Fall", 10, 520, k.leap(165, 1550, 2.4, "water")],
      ["凍裂大地", "Shattered Ground", 11, 660, k.barrage(5, 104, 1350, .4, 190, 1.7, "dust")],
      ["巨臂橫掃", "Glacial Swing", 7, 290, k.cone(285, 1.15, 1250, 2)],
    ],
    c4f_hatii: [
      ["極夜獠牙", "Polar Fangs", 7, 600, below(.7, k.repeat(2, 1.1, k.charge(560, 98, 1100, 1.8, "dust", { streak: true })), k.repeat(3, .95, k.charge(520, 94, 1000, 1.6, "dust", { streak: true })))],
      ["凍息", "Freezing Breath", 7, 400, below(.35, k.cone(390, .6, 1150, 2, "water"), k.repeat(3, .8, k.cone(390, .5, 1000, 1.6, "water")))],
      ["冬至長嚎", "Solstice Howl", 13, 560, k.gap(480, 60, 1500, .25)],
      ["暴雪夜", "Night of Snow", 11, 720, below(.7, k.barrage(8, 82, 1200, .24, 220, 1.6, "water"), k.barrage(12, 80, 1150, .18, 260, 1.6, "water"))],
      ["喚來雪獸", "Call the Snow Pack", 21, 720, k.summon("c4f_siroma", 4)],
    ],
    // ---- 新年：廟會、爆竹與舞龍 ----
    c4f_wooden_golem: [
      ["搗年糕", "Rice Cake Pounding", 9, 460, k.repeat(3, .9, k.leap(112, 1000, 1.5, "flour"))],
      ["木樁橫掃", "Timber Sweep", 7, 290, k.cone(280, 1, 1150, 1.9)],
      ["盤根", "Creeping Roots", 11, 620, k.burrow(2, 100, 1100, 1.8)],
    ],
    c4f_the_paper: [
      ["剪紙飛舞", "Cut-Paper Dance", 8, 660, k.barrage(10, 52, 950, .14, 210, 1.2, "slash")],
      ["折疊瞬移", "Folded Step", 8, 660, k.repeat(3, .9, k.blink(98, 880, 1.4))],
      ["春聯封路", "Couplet Barrier", 14, 640, k.lanes(3, 124, 820, 1450, .2)],
    ],
    c4f_green_maiden: [
      ["青蛇毒霧", "Verdant Venom", 10, 660, k.poison(5, 78, 1100, .3, 170, 1.3, 5, .3)],
      ["水袖", "Flowing Sleeves", 7, 330, k.repeat(2, .75, k.cone(320, .65, 950, 1.5, "venom"))],
      ["蛇行", "Serpentine Rush", 9, 540, k.repeat(3, .9, k.charge(360, 76, 880, 1.3, "dark"))],
    ],
    c4f_white_lady: [
      ["漫湖水勢", "Rising Lake", 13, 600, k.rings([170, 330, 490], 1.15, 1950, 1.8)],
      ["白綾雷引", "Silk Lightning", 14, 660, k.chain(4, 230, 82, 46, 1250, .21)],
      ["傘下雨幕", "Umbrella Rain", 9, 680, k.barrage(8, 66, 1100, .2, 190, 1.4, "water")],
      ["請出春兔", "Spring Company", 22, 700, k.summon("c4f_spring_rabbit", 3)],
    ],
    c4f_wanderer: [
      ["拔刀一閃", "Drawn Flash", 7, 600, k.charge(600, 66, 950, 2.1, "dark", { streak: true })],
      ["居合殘月", "Waning Moon Cut", 7, 280, k.repeat(2, .55, k.cone(270, .85, 900, 1.5))],
      ["無聲踏步", "Silent Tread", 9, 660, combo(1.2, k.blink(108, 920, 1.5), k.charge(380, 80, 850, 1.6, "dark"))],
    ],
    c4f_zhu_po_long: [
      ["舞龍巡街", "Dragon Parade", 8, 600, below(.7, k.repeat(3, 1, k.charge(480, 92, 1000, 1.5, "fire", { streak: true })), k.repeat(4, .9, k.charge(480, 92, 950, 1.5, "fire", { streak: true })))],
      ["連環爆竹", "Firecracker String", 9, 700, below(.35, k.barrage(12, 58, 1050, .13, 200, 1.3, "fire"), k.barrage(18, 56, 1000, .1, 250, 1.3, "fire"))],
      ["滿天煙花", "Sky Full of Fireworks", 14, 700, k.pillars(7, 88, 1200, .26, 230, .24)],
      ["吐珠", "Pearl Breath", 7, 420, k.cone(400, .5, 1100, 2, "gold")],
      ["鑼鼓震天", "Gongs and Drums", 13, 580, below(.35, k.rings([170, 330, 490], 1.1, 1900, 1.8), k.spokes(6, 600, 3, 1200, 1.7))],
      ["貓兒討紅包", "Red Envelope Cats", 22, 720, k.summon("c4f_leaf_cat", 4)],
    ],
  }),
};
