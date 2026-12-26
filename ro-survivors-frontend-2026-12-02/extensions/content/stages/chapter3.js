// 第三章：四場祭典。天津百鬼夜行、吉芬尼亞假面舞會、托爾火山跨年煙火、達納托斯之塔中元鬼門。
import { bossAttackRate } from "../../../standalone-boss-fury.js";
import { MOODS } from "./moods.js";

// ---- 本章自己的招式元件 ----
const share = boss => boss.worldShare ?? boss.hp / boss.maxHp;
// 依血量換招：[[門檻, 元件], …] 由低到高，都不符合時用最後的 usual。
export const byHealth = (steps, usual) => (game, boss, cast) => (steps.find(([limit]) => share(boss) <= limit)?.[1] ?? usual)(game, boss, cast);
// 連段：[[延遲秒數, 元件], …]。頭目倒下或進入狂暴時，還沒放出的部分取消。
export const combo = (...parts) => (game, boss, cast) => {
  const fury = boss.tierFury, rate = bossAttackRate(boss);
  let end = 0;
  for (const [delay, run] of parts) {
    if (!delay) { end = Math.max(end, run(game, boss, cast)); continue; }
    game.schedule(delay / rate, () => { if (!boss.dead && !boss.removed && boss.tierFury === fury) run(game, boss, cast); });
    end = Math.max(end, delay + .9);
  }
  return end;
};
// 反射架勢：持續期間打牠會被彈回傷害。每 0.5 秒最多一次，離開 reach 就不受影響；停手也能躲掉。
export const reflect = (secs, dmg, reach = 300, tint = [.85, .4, 1]) => (game, boss) => {
  const ring = game.zoneDecal("circle"), fury = boss.tierFury, begun = game.time;
  let hp = boss.hp, next = begun + .6;
  ring.setTint(...tint); ring.progress = 1; ring.w = ring.h = reach * 2;
  boss.setState("attack");
  const tick = () => {
    const age = game.time - begun;
    if (boss.dead || boss.removed || boss.tierFury !== fury || age >= secs) return ring.dispose();
    ring.x = boss.x; ring.y = boss.y; ring.alpha = .38 * Math.min(1, age / .6) * (.8 + .2 * Math.sin(age * 9));
    if (game.time >= next) {
      const player = game.player, struck = boss.hp < hp;
      hp = boss.hp; next = game.time + .5;
      if (struck && !player.dead && Math.hypot(player.x - boss.x, player.y - boss.y) <= reach) game.hurtPlayer(boss.damage * dmg, boss, false, true);
    }
    game.schedule(1 / 60, tick);
  };
  tick();
  return .8;
};

export default {
  id: "chapter3",
  stages: ["c3_amatsu", "c3_gefenia", "c3_thor", "c3_thanatos"],
  // 節慶氣氛：沿用共用色調，只換飄浮光點。紙燈籠、舞會金粉、煙火星屑、盂蘭盆的青色鬼火。
  tune: {
    c3_amatsu: { script: { mood: { ...MOODS.violet, wisp: 0xffa04a, wispAlpha: .8 } } },
    c3_gefenia: { script: { mood: { ...MOODS.rose, tint: [1.04, .62, 1.08], fogAmount: .42, wisp: 0xffdf80, wispAlpha: .7 } } },
    c3_thor: { name: "托爾火山腳・熔岩洞窟", nameEn: "Lava Caves of Thor", script: { mood: { ...MOODS.ember, wisp: 0xffd860, wispAlpha: .85 } } },
    c3_thanatos: { script: { mood: { ...MOODS.moon, wisp: 0x66ffc4, wispAlpha: .8 } } },
  },
  skills: k => ({
    // ==== 天津・百鬼夜行祭 ====
    // 天狗：團扇颳風，從樹梢俯衝。
    tengu: [
      ["天狗風", "Tengu Gale", 7, 330, k.cone(320, .75, 1100, 1.7, "sound")],
      ["山伏落石", "Mountain Rockfall", 9, 660, k.barrage(5, 72, 1200, .28, 180, 1.4, "dust")],
      ["樹梢俯衝", "Treetop Dive", 8, 500, k.repeat(2, 1, k.leap(92, 1050, 1.5))],
    ],
    // 惡雲仙人：站在遠處引雷，靠近就騰雲離開。
    taoist_hermit: [
      ["引雷咒", "Thunder Talisman", 8, 690, k.barrage(6, 68, 1200, .24, 200, 1.4, "thunder")],
      ["連珠雷符", "Linked Talismans", 13, 660, k.chain(3, 220, 80, 44, 1300, .2)],
      ["騰雲", "Cloud Step", 9, 640, k.blink(120, 1100, 1.6, "thunder")],
    ],
    // 塔奧群卡：石像神明，慢而沉重。
    tao_gunka: [
      ["石神踏陣", "Stone God's March", 11, 560, k.rings([150, 300, 450], 1.2, 1900, 1.6)],
      ["巨像墜落", "Colossus Drop", 9, 480, k.leap(140, 1400, 2.1)],
      ["喚醒石像", "Wake the Statues", 22, 700, k.summon("stone_shooter", 3)],
    ],
    // 封印月夜貓：狐火與九尾連擊，封印讓牠每次只能放出幾條尾巴。
    sealed_cat_o_nine_tails: [
      ["狐火", "Foxfire", 9, 680, k.fire(5, 74, 1150, .28, 180, 1.4, 2.5)],
      ["九尾鞭打", "Ninefold Lash", 7, 280, k.repeat(3, .5, k.cone(270, .5, 950, 1.1))],
      ["月影撲擊", "Moonshadow Pounce", 8, 520, k.repeat(2, .95, k.leap(88, 950, 1.5, "blaze"))],
    ],
    // 狐仙首領：靠幻影接近，帶著一群狐仙。
    mao_guai_lord: [
      ["狐影惑心", "Fox Mirage", 8, 660, k.repeat(3, .95, k.blink(104, 950, 1.35))],
      ["魅惑之尾", "Bewitching Tail", 7, 300, k.cone(290, .9, 1100, 1.7, "dark")],
      ["狐群夜行", "Skulk Parade", 21, 700, k.summon("mao_guai", 3)],
    ],
    // 妖仙女王：落花成陣，花瓣停留處帶毒。
    evil_nymph_queen: [
      ["落花陣", "Falling Petals", 9, 680, k.barrage(7, 66, 1150, .22, 210, 1.4, "rose")],
      ["腐香花塚", "Rotting Blossoms", 11, 640, k.poison(4, 78, 1150, .32, 170, 1.3, 5, .28)],
      ["天女散華", "Celestial Scatter", 13, 580, k.spokes(5, 540, 2, 1350, 1.6)],
    ],
    // 元靈武士：居合、燕返、百鬼。血越少連段越長。
    samurai_specter: [
      ["居合斬", "Iaijutsu", 7, 580, byHealth([
        [.5, k.repeat(3, .95, k.charge(540, 74, 950, 1.6, "dark", { streak: true }))],
      ], k.charge(560, 78, 1100, 1.9, "dust", { streak: true }))],
      ["燕返", "Swallow Return", 6, 300, byHealth([
        [.5, k.repeat(3, .5, k.cone(310, .65, 950, 1.2))],
      ], k.repeat(2, .55, k.cone(290, .6, 1000, 1.3)))],
      ["怨靈刀陣", "Vengeful Blades", 12, 640, byHealth([
        [.3, combo([0, k.spokes(5, 600, 2, 1250, 1.6)], [2.7, k.leap(130, 1100, 2, "dark")])],
      ], k.spokes(4, 580, 2, 1350, 1.7))],
      ["間合", "Fatal Distance", 14, 580, k.gap(480, 60, 1500, .23)],
      ["夜行忍眾", "Night Shinobi", 22, 700, k.summon("shinobi", 3)],
    ],

    // ==== 吉芬尼亞・魔界假面舞會 ====
    // 黑暗祭司：倒轉的祝福。
    dark_priest: [
      ["逆十字", "Inverted Cross", 10, 620, k.spokes(4, 540, 2, 1350, 1.6)],
      ["暗夜禱詞", "Night Litany", 8, 690, k.barrage(5, 78, 1200, .3, 180, 1.5, "dark")],
      ["吸魂之觸", "Soul Touch", 8, 620, k.blink(130, 1100, 1.8)],
    ],
    // 米杜沙女王：石化凝視要跑進缺口，蛇髮毒液封住退路。
    medusa_queen: [
      ["石化凝視", "Petrifying Gaze", 13, 560, k.gap(460, 66, 1550, .23)],
      ["蛇髮毒液", "Serpent Locks", 10, 660, k.poison(5, 76, 1150, .28, 190, 1.3, 5, .28)],
      ["蛇尾橫掃", "Tail Sweep", 7, 270, k.burst(245, 1200, 1.8, "venom")],
    ],
    // 行妖術者：自己不靠近，讓死者先上。
    necromancer: [
      ["死者甦醒", "Raise the Dead", 18, 720, k.summon("zombie_prisoner", 4)],
      ["骸骨之雨", "Rain of Bones", 8, 700, k.barrage(7, 64, 1150, .22, 220, 1.35, "dust")],
      ["腐敗瘴氣", "Decaying Miasma", 11, 660, k.poison(4, 84, 1200, .34, 170, 1.3, 5, .3)],
    ],
    // 封印幽暗夢魘：龐大的陰影，步步進逼。
    sealed_gloom_under_night: [
      ["夢魘奔流", "Nightmare Surge", 8, 560, k.charge(560, 118, 1300, 1.9, "dark", { darkTrail: { secs: 3, mult: .35 } })],
      ["幽暗脈動", "Gloom Pulse", 12, 600, k.rings([170, 340, 510], 1.2, 2000, 1.7)],
      ["噩夢墜星", "Falling Nightmares", 12, 700, k.meteor()],
    ],
    // 惡魔侍者公爵、惡魔女僕女爵同時入場：公爵燒舞池，女爵追著人跳。
    incubus_duke: [
      ["焰舞圓舞曲", "Flame Waltz", 9, 680, k.fire(6, 74, 1150, .26, 200, 1.35, 2.5)],
      ["公爵的邀舞", "Duke's Invitation", 8, 540, k.charge(520, 88, 1200, 1.8, "blaze")],
      ["熾熱鞠躬", "Burning Bow", 7, 330, k.cone(320, .6, 1100, 1.8, "blaze")],
    ],
    succubus_duchess: [
      ["假面舞步", "Masked Steps", 8, 680, k.repeat(3, .9, k.blink(100, 900, 1.35, "rose"))],
      ["魅惑高音", "Alluring Aria", 9, 380, k.cone(370, .5, 1150, 1.8, "sound")],
      ["女僕列隊", "Maids in Waiting", 21, 700, k.summon("succubus", 3)],
    ],
    // 蘭特克力斯：選擇戰死者的女武神。後半改為連續審判。
    valkyrie_randgris: [
      ["女武神突槍", "Valkyrie Lance", 7, 600, byHealth([
        [.5, k.repeat(3, 1, k.charge(580, 84, 1000, 1.6, "dust", { streak: true }))],
      ], k.repeat(2, 1.15, k.charge(560, 88, 1150, 1.7, "dust", { streak: true })))],
      ["聖羽天降", "Feathers of Valhalla", 9, 720, byHealth([
        [.5, k.barrage(11, 74, 1050, .2, 250, 1.5, "holy")],
      ], k.barrage(7, 78, 1200, .26, 210, 1.6, "holy"))],
      ["英靈審判", "Judgement of the Slain", 14, 700, byHealth([
        [.3, combo([0, k.pillars(6, 92, 1150, .28, 230, .23)], [2.9, k.gap(480, 64, 1500, .24)])],
      ], k.pillars(6, 92, 1200, .32, 220, .23))],
      ["黃金盾環", "Golden Aegis", 8, 300, k.cone(300, 1.1, 1100, 1.9, "gold")],
      ["召來偽天使", "Call False Angels", 22, 720, k.summon("false_angel", 4)],
    ],

    // ==== 托爾火山・跨年煙火祭 ====
    // 漂流浪人：路過祭典的刀客，身上還帶著煙火筒。
    byorgue: [
      ["流浪快刀", "Drifter's Flurry", 6, 280, k.repeat(4, .38, k.cone(265, .45, 900, .95))],
      ["煙火筒", "Firework Tubes", 9, 680, k.barrage(7, 62, 1100, .2, 220, 1.35, "gold")],
      ["背後一擊", "Backstab", 9, 640, k.blink(112, 1000, 1.9, "slash")],
    ],
    // 卡薩：火之精靈，走到哪燒到哪。
    kasa: [
      ["火靈亂舞", "Fire Spirit Dance", 8, 690, k.fire(6, 78, 1200, .26, 200, 1.4, 3)],
      ["灼熱光環", "Scorching Halo", 8, 270, k.burst(250, 1250, 1.8, "blaze")],
      ["呼喚卡浩", "Call Kaho", 20, 700, k.summon("kaho", 3)],
    ],
    // 火蜥蜴：長吐息，潛進岩漿再竄出。
    salamander: [
      ["火龍吐息", "Dragonbreath", 7, 430, k.cone(420, .38, 1150, 1.9, "blaze")],
      ["岩漿潛行", "Magma Dive", 13, 640, k.burrow(3, 98, 950, 1.5)],
      ["焦土疾走", "Scorched Dash", 9, 560, k.charge(540, 92, 1200, 1.7, "fire", { trailFire: { secs: 3.5, mult: .35 } })],
    ],
    // 封印伊夫利特：只剩一部分力量，讓人先認識本尊的招。
    sealed_ifrit: [
      ["封印之炎", "Shackled Flame", 9, 680, k.fire(5, 88, 1250, .32, 180, 1.6, 3)],
      ["炎爪", "Flame Claw", 6, 300, k.cone(290, .8, 1050, 1.9, "blaze")],
      ["掙脫鎖鏈", "Break the Chains", 12, 580, k.spokes(4, 560, 2, 1400, 1.7)],
    ],
    // 兩隻石王同時出現：熔岩王留下火池，巨石王震地。
    lava_golem_king: [
      ["熔岩重壓", "Molten Slam", 8, 480, combo([0, k.leap(130, 1300, 2, "blaze")], [1.7, k.fire(4, 70, 1000, .2, 150, 1.2, 3)])],
      ["熔漿噴濺", "Lava Spatter", 9, 660, k.fire(6, 66, 1150, .24, 210, 1.3, 3)],
      ["熔岩分裂", "Molten Split", 21, 700, k.summon("lava_golem", 3)],
    ],
    golem_king: [
      ["大地震盪", "Earthshaker", 11, 580, k.rings([160, 320, 480], 1.2, 1950, 1.8)],
      ["投擲巨岩", "Boulder Toss", 9, 700, k.barrage(4, 104, 1350, .45, 150, 1.8, "dust")],
      ["碾壓", "Crush", 9, 460, k.charge(440, 124, 1450, 2.1, "dust")],
    ],
    // 伊夫利特：火之巨人。半血後火海連發，三成以下整片火山都在噴。
    ifrit: [
      ["煉獄之拳", "Infernal Fist", 6, 320, byHealth([
        [.5, combo([0, k.cone(330, .85, 1000, 1.9, "blaze")], [1.2, k.burst(230, 1000, 1.7, "blaze")])],
      ], k.cone(320, .8, 1100, 2.1, "blaze"))],
      ["火焰奔行", "Blazing Stride", 9, 600, k.repeat(2, 1.2, k.charge(560, 102, 1150, 1.7, "fire", { trailFire: { secs: 4, mult: .35 } }))],
      ["火山爆發", "Volcanic Eruption", 10, 720, byHealth([
        [.3, combo([0, k.fire(9, 80, 1100, .2, 260, 1.5, 3.5)], [2.4, k.barrage(6, 86, 1100, .24, 200, 1.6, "fire")])],
        [.5, k.fire(9, 80, 1150, .22, 250, 1.5, 3)],
      ], k.fire(6, 86, 1250, .3, 200, 1.6, 3))],
      ["跨年火柱", "New Year Pillars", 14, 700, k.pillars(7, 90, 1150, .3, 230, .24)],
      ["熔爐心跳", "Heart of the Forge", 13, 580, k.rings([170, 340, 510], 1.15, 1950, 1.8)],
      ["火靈集結", "Muster the Embers", 22, 720, k.summon("fire_imp", 4)],
    ],

    // ==== 達納托斯之塔・中元鬼門祭 ====
    // 慰勞者：溫柔的光也會傷人。
    lady_solace: [
      ["撫慰之光", "Consoling Light", 9, 690, k.barrage(6, 80, 1200, .28, 190, 1.5, "holy")],
      ["安魂羽陣", "Requiem Wings", 12, 580, k.spokes(3, 560, 2, 1350, 1.7)],
      ["請來安息者", "Invite the Sheltered", 21, 700, k.summon("mistress_of_shelter", 3)],
    ],
    // 悲哀：淚水。範圍大、節奏慢。
    maero_of_thanatos: [
      ["淚雨", "Rain of Tears", 8, 700, k.barrage(8, 70, 1250, .26, 230, 1.35, "water")],
      ["哭嚎", "Wail", 8, 390, k.cone(380, .6, 1200, 1.8, "sound")],
      ["悲傷漣漪", "Ripples of Grief", 12, 600, k.rings([150, 300, 450, 600], 1.1, 1900, 1.5)],
    ],
    // 苦惱：糾纏不放的連鎖。
    dolor_of_thanatos: [
      ["苦惱連鎖", "Chain of Anguish", 13, 670, k.chain(4, 220, 80, 46, 1300, .22)],
      ["糾纏之影", "Clinging Shade", 8, 560, k.charge(540, 90, 1200, 1.7, "dark", { darkTrail: { secs: 4, mult: .35 } })],
      ["心魔現身", "Inner Demon", 9, 660, k.repeat(2, 1.05, k.blink(120, 1050, 1.6))],
    ],
    // 封印黑暗之王：封印反而成了鏡子，牠發光時停手或拉開距離。
    sealed_dark_lord: [
      ["封印鏡壁", "Sealing Mirror", 16, 620, reflect(3, .3)],
      ["殘響隕石", "Echoing Meteors", 11, 710, k.meteor()],
      ["冥府之手", "Nether Grasp", 7, 320, k.cone(305, .85, 1100, 1.9, "dark")],
    ],
    // 憎恨、絕望同時出現：憎恨追著砍，絕望封走位。
    odium_of_thanatos: [
      ["憎恨狂斬", "Hateful Frenzy", 6, 290, k.repeat(4, .42, k.cone(275, .55, 900, 1))],
      ["怒火追獵", "Wrathful Hunt", 8, 580, k.repeat(2, 1.05, k.charge(540, 86, 1050, 1.6, "fire", { streak: true }))],
      ["血色怨念", "Crimson Grudge", 9, 680, k.barrage(6, 74, 1100, .24, 190, 1.5, "slash")],
    ],
    despero_of_thanatos: [
      ["絕望囚籠", "Cage of Despair", 13, 660, k.lanes(5, 116, 760, 1500, .21)],
      ["失色之地", "Faded Ground", 10, 660, k.poison(5, 80, 1200, .3, 190, 1.3, 5, .28)],
      ["無光之環", "Lightless Ring", 8, 270, k.burst(250, 1250, 1.8, "dark")],
    ],
    // 達納托斯的記憶：魔劍士。半血後魔劍反噬（反射），三成以下四種情緒的招接連出現。
    memory_of_thanatos: [
      ["魔劍連斬", "Demon Blade Combo", 6, 320, byHealth([
        [.5, combo([0, k.repeat(3, .48, k.cone(320, .6, 950, 1.25))], [2.1, k.leap(125, 1000, 1.9, "dark")])],
      ], k.repeat(3, .55, k.cone(300, .55, 1000, 1.2)))],
      ["斷魂突刺", "Soulrend Thrust", 8, 600, k.repeat(2, 1.1, k.charge(580, 90, 1100, 1.7, "dark", { streak: true, darkTrail: { secs: 3, mult: .35 } }))],
      ["魔劍反噬", "Blade's Recoil", 17, 640, byHealth([[.5, reflect(3, .22)]], k.burst(260, 1300, 1.9, "dark"))],
      ["破碎的記憶", "Shattered Memory", 14, 700, byHealth([
        [.3, combo([0, k.barrage(8, 76, 1100, .2, 230, 1.4, "water")], [2.4, k.rings([170, 340, 510], 1, 1700, 1.6)])],
      ], k.chain(4, 240, 88, 50, 1300, .24))],
      ["鬼門大開", "Gates Thrown Open", 13, 600, k.gap(490, 60, 1500, .25)],
      ["引路紅眼", "Red-Eyed Guides", 22, 720, k.summon("seeker", 4)],
    ],
  }),
};
