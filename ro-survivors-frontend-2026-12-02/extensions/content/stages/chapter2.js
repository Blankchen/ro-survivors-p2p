// 第二章：吉芬地下、時計塔、深淵之湖補齊缺少的怪物；新增修道院與尼芙菲姆。
export default {
  id: "chapter2",
  additions: ["geffen_dungeon", "clock_tower", "abyss_03"],
  stages: ["c2_glast", "c2_nif"],
  skills: k => ({
    // ---- 吉芬地下迷宮 ----
    ogretooth: [
      ["獸牙飛斬", "Fang Slash", 6, 270, k.repeat(2, .5, k.cone(260, .6, 950, 1.3))],
      ["嗜血突進", "Bloodthirst Rush", 8, 520, k.charge(500, 90, 1200, 1.8, "dark", { streak: true })],
    ],
    dracula: [
      ["吸血蝠影", "Bat Shadow", 8, 640, k.repeat(3, .9, k.blink(105, 900, 1.4))],
      ["赤夜斗篷", "Crimson Cloak", 7, 300, k.cone(290, 1, 1100, 1.8, "dark")],
      ["召喚蝙蝠", "Call Bats", 20, 700, k.summon("drainliar", 3)],
    ],
    // ---- 時計塔 ----
    owl_duke: [
      ["雷羽", "Thunder Plume", 8, 660, k.barrage(5, 70, 1150, .28, 190, 1.5, "thunder")],
      ["貴族之鞭", "Noble Lash", 6, 280, k.cone(275, .7, 1000, 1.8, "sound")],
    ],
    executioner: [
      ["處刑", "Execution", 9, 520, k.leap(120, 1300, 2.3, "dark")],
      ["斷罪連斬", "Condemning Cuts", 7, 280, k.repeat(3, .45, k.cone(270, .5, 950, 1.1))],
    ],
    mysteltainn: [
      ["弒神劍陣", "Godslayer Lanes", 11, 640, k.spokes(3, 560, 2, 1300, 1.7)],
      ["魔劍突刺", "Demon Sword Thrust", 7, 540, k.charge(540, 80, 1150, 1.9, "dark", { darkTrail: { secs: 3, mult: .4 } })],
    ],
    owl_baron: [
      ["天雷連鎖", "Chain Thunder", 12, 660, k.chain(3, 230, 82, 46, 1250, .22)],
      ["暗夜俯衝", "Night Dive", 8, 500, k.repeat(2, 1, k.leap(100, 1000, 1.6, "dark"))],
    ],
    // ---- 修道院 ----
    chimera: [
      ["獅首烈焰", "Lion's Flame", 7, 380, k.cone(360, .5, 1150, 1.9, "blaze")],
      ["蛇尾毒液", "Serpent Venom", 10, 640, k.poison(4, 78, 1100, .3, 170, 1.4, 5, .3)],
      ["三首撲殺", "Triple Pounce", 9, 500, k.repeat(3, .9, k.leap(88, 900, 1.4))],
    ],
    abysmal_knight: [
      ["深淵突擊", "Abyssal Charge", 7, 560, k.repeat(2, 1.15, k.charge(500, 88, 1100, 1.6, "dark", { streak: true }))],
      ["黑槍橫掃", "Black Lance Sweep", 6, 280, k.cone(280, .95, 1050, 1.9, "dark")],
      ["亡靈步伐", "Dead March", 13, 600, k.rings([170, 340, 510], 1.2, 2000, 1.7)],
    ],
    bloody_knight: [
      ["血祭劍雨", "Blood Blades", 9, 680, k.barrage(7, 72, 1150, .24, 210, 1.5, "slash")],
      ["赤色處決", "Scarlet Execution", 10, 540, k.leap(135, 1350, 2.4, "dark")],
      ["血痕衝鋒", "Bloodtrail", 8, 540, k.charge(540, 90, 1200, 1.8, "fire", { trailFire: { secs: 3, mult: .35 } })],
    ],
    dark_illusion: [
      ["幻影步", "Mirage Step", 8, 660, k.repeat(2, 1.1, k.blink(140, 1050, 1.8))],
      ["虛實扇舞", "False Opening", 13, 560, k.gap(470, 58, 1500, .24)],
      ["幻夜隕星", "Mirage Meteors", 11, 700, k.meteor()],
    ],
    dark_lord: [
      ["審判隕石", "Judgement Meteors", 9, 720, k.meteor()],
      ["地獄之手", "Hell's Grasp", 7, 320, k.cone(310, .95, 1100, 2, "dark")],
      ["黑暗瞬移", "Dark Step", 9, 680, k.blink(165, 1150, 2.2)],
      ["冥府連鎖", "Nether Chain", 14, 680, k.chain(4, 250, 90, 50, 1250, .26)],
      ["喚醒戰俘", "Raise Prisoners", 22, 700, k.summon("zombie_prisoner", 3)],
    ],
    // ---- 尼芙菲姆 ----
    bloody_murderer: [
      ["屠刀亂斬", "Cleaver Frenzy", 6, 270, k.repeat(3, .42, k.cone(260, .55, 900, 1.1))],
      ["伏擊", "Ambush", 9, 660, k.blink(130, 1000, 2)],
    ],
    fallen_bishop_hibram: [
      ["墮落聖光", "Corrupted Light", 9, 700, k.barrage(6, 80, 1200, .3, 200, 1.6, "holy")],
      ["禁咒圓環", "Forbidden Rings", 13, 600, k.rings([160, 320, 480], 1.25, 2100, 1.8)],
      ["暗影懺悔", "Shadow Penance", 14, 660, k.pillars(5, 88, 1150, .32, 220, .2)],
    ],
    loli_ruri: [
      ["銀月舞步", "Silver Moon Waltz", 8, 680, k.repeat(3, .95, k.blink(108, 900, 1.5))],
      ["魔女之炎", "Witchfire", 10, 680, k.fire(5, 76, 1150, .28, 190, 1.4, 2.5)],
      ["呼喚南瓜魂", "Call Lude", 20, 700, k.summon("lude", 3)],
    ],
    dullahan: [
      ["斷頭迴旋", "Headless Whirl", 7, 270, k.burst(245, 1250, 2)],
      ["死亡宣告", "Death Sentence", 12, 560, k.gap(450, 62, 1500, .22)],
      ["幽冥衝刺", "Ghost Ride", 8, 540, k.charge(520, 92, 1200, 1.8, "dark")],
    ],
    lord_of_the_dead: [
      ["死騎踐踏", "Deathsteed Trample", 7, 580, k.repeat(2, 1.1, k.charge(560, 100, 1150, 1.8, "dark", { darkTrail: { secs: 3, mult: .4 } }))],
      ["冥王斬", "Death King's Arc", 6, 320, k.cone(320, .9, 1050, 2.1, "dark")],
      ["亡者之風", "Wind of the Dead", 13, 640, k.spokes(4, 640, 3, 1400, 1.9)],
      ["死域光柱", "Deadlands Pillars", 14, 700, k.pillars(6, 95, 1150, .3, 230, .25)],
      ["喚起鬼娃樹", "Raise Gibbets", 22, 700, k.summon("gibbet", 3)],
    ],
  }),
};
