// 無際篇章：馬來亞五張、熔岩谷、風暴沼澤、聖骸遺跡、幽冥幻境各兩張。
// 鍛造、屬性強化這類反覆堆疊的系統不做，關卡只靠地形、怪物搭配與頭目招式拉開差異。
// 頭目血量剩一半會狂暴（攻擊與出招加倍），下面用 phased() 讓狂暴後換成另一套動作。
import { bossAttackRate } from "../../../standalone-boss-fury.js";

// ---- 本章專用的招式元件 ----
// 全部只用 ctx.rnd 與遊戲時鐘，隊友端重播同一招時結果相同；補血只在主機端執行。
const later = (game, boss, secs, run) => {
  const phase = boss.tierFury;
  game.schedule(secs / bossAttackRate(boss), () => { if (!boss.dead && !boss.removed && boss.tierFury === phase) run(); });
};
// 狂暴前後使用不同的招式
const phased = (calm, fury) => (game, boss, ctx) => (boss.tierFury ? fury : calm)(game, boss, ctx);
// 連段：[[幾秒後, 元件], …]
const combo = (...steps) => (game, boss, ctx) => {
  let total = 0;
  for (const [at, run] of steps) {
    if (at) { later(game, boss, at, () => run(game, boss, ctx)); total = Math.max(total, at + 1); }
    else total = Math.max(total, run(game, boss, ctx));
  }
  return total;
};
// 地上的有色圓圈，每 1/20 秒呼叫一次 step，結束或頭目倒下時收掉
function field(game, boss, { x, y, radius, secs, tint, follow, step }) {
  const decal = game.zoneDecal("circle"), phase = boss.tierFury, ticks = Math.round(secs * 20);
  decal.setTint(...tint); decal.progress = 1; decal.alpha = 0; decal.w = decal.h = radius * 2;
  let done = false;
  const close = () => { if (!done) { done = true; decal.dispose(); } };
  for (let i = 0; i <= ticks; i++) game.schedule(i / 20, () => {
    if (done) return;
    if (i === ticks || boss.dead || boss.removed || boss.tierFury !== phase) return close();
    const at = follow ? boss : { x, y };
    decal.x = at.x; decal.y = at.y;
    decal.alpha = .5 * Math.min(1, i / 5, (ticks - i) / 5);
    const { player } = game, dx = at.x - player.x, dy = at.y - player.y, distance = Math.hypot(dx, dy) || 1;
    step({ player, dx, dy, distance, inside: !player.dead && distance < radius, tick: i });
  });
}
// 吸向頭目（pull 為每秒距離，負數是推開），之後接 finish
const drag = (radius, secs, pull, tint, finish) => (game, boss, ctx) => {
  boss.setState("attack");
  field(game, boss, { x: boss.x, y: boss.y, radius, secs, tint, step({ player, dx, dy, distance, inside }) {
    if (!inside || (pull > 0 && distance < boss.def.radius + 24)) return;
    const x = player.x + dx / distance * pull / 20, y = player.y + dy / distance * pull / 20;
    [player.x, player.y] = game.walk ? game.walk.resolveSwept(player.x, player.y, x, y) : [x, y];
  } });
  if (finish) later(game, boss, secs * .55, () => finish(game, boss, ctx));
  return secs + .3;
};
// 站在圈內會變慢；跟著頭目移動
const hush = (radius, secs, slow, tint) => (game, boss) => {
  boss.setState("attack");
  field(game, boss, { radius, secs, tint, follow: true, step({ inside }) {
    if (inside && game.buffValue("slow") <= slow) game.addBuff("slow", slow, .4);
  } });
  return .5;
};
// 縮殼：secs 秒內受到的傷害減少 share，同時可以做別的事
const shell = (secs, share, tint, meanwhile) => (game, boss, ctx) => {
  boss.guard = share; boss.guardUntil = game.time + secs; boss.setState("attack");
  field(game, boss, { radius: boss.def.radius * 1.7, secs, tint, follow: true, step() {} });
  return Math.max(.6, meanwhile?.(game, boss, ctx) ?? 0);
};
// 引導補血：每半秒回一次，共 share；被暈眩、冰凍就中斷。
// 狂暴後冷卻減半，share 太大會抵銷掉玩家大半輸出，頭目用 .012、MVP 用 .008 以內
const mend = (secs, share, tint, meanwhile) => (game, boss, ctx) => {
  const beats = Math.round(secs * 2);
  let broken = false;
  boss.setState("attack"); game.passiveFx("blessing", boss);
  field(game, boss, { radius: boss.def.radius * 2.2, secs, tint, follow: true, step({ tick }) {
    if (broken ||= boss.stopped(game.time)) return;
    if (tick && tick % 10 === 0 && !game.coop?.replica) boss.hp = Math.min(boss.maxHp, boss.hp + boss.maxHp * share / beats);
  } });
  return Math.max(secs, meanwhile?.(game, boss, ctx) ?? 0);
};
// 隱去身形再出手。無論中途發生什麼都會現形
const veil = (secs, strike) => (game, boss, ctx) => {
  const steps = Math.ceil(secs * 20), phase = boss.tierFury;
  const gone = () => boss.dead || boss.removed || boss.sprite.destroyed;
  for (let i = 0; i <= steps; i++) game.schedule(i / 20, () => {
    if (gone()) return;
    if (i < steps && boss.tierFury === phase) boss.sprite.alpha = Math.max(.12, 1 - i / 6);
    else if (boss.sprite.alpha < 1) boss.sprite.alpha = 1;
  });
  game.schedule(secs, () => { if (!gone() && boss.tierFury === phase) strike(game, boss, ctx); });
  return secs + 1;
};

// ---- 本章專用的波次 ----
// rate 是出怪速度的倍率，要和 tune 的 hpMult 相抵；名單裡重複的怪物出現得比較多。
// 時間分段與其他關卡相同：開場、暖身、中段、頭目前、MVP。
const waves = (rate, ...pools) => [[0, 90, 1.5, 66], [90, 180, 2.2, 104], [180, 360, 3, 150], [360, 480, 3.9, 205], [480, 720, 4.5, 230]]
  .map(([from, to, perSecond, maxAlive], i) => ({ from, to, pool: pools[i], perSecond: Number((perSecond * rate).toFixed(2)), maxAlive: Math.min(260, Math.round(maxAlive * rate)) }));

const VIOLET = [.6, .3, .95], MOON = [.4, .55, 1], GREEN = [.4, .95, .45], GOLD = [1, .85, .35], RED = [1, .3, .25], STONE = [.75, .65, .45], TEAL = [.3, .9, .9];

export default {
  id: "endless",
  stages: [
    "bd1_ma_fild", "bd1_ma_buwaya", "bd1_ma_turtle", "bd1_ma_hosp", "bd1_ma_lake",
    "bd1_lava_f1", "bd1_lava_b", "bd1_marsh_f1", "bd1_marsh_b",
    "bd1_relic_f1", "bd1_relic_b", "bd1_phant_f1", "bd1_phant_b",
  ],
  skills: k => ({
    // ---- 馬來亞原野：讓旅人迷路的馬妖，與只會大笑的獨眼巨人 ----
    tikbalang_king: [
      ["迷途奔蹄", "Wayward Gallop", 7, 620, phased(
        k.repeat(2, 1.1, k.charge(560, 90, 1100, 1.5, "dust", { streak: true })),
        k.repeat(4, 1.2, k.charge(560, 90, 1100, 1.3, "dust", { streak: true })))],
      ["揚蹄", "Rearing Kick", 6, 250, k.cone(245, .75, 950, 1.8)],
      ["兜圈子", "Lost in Circles", 12, 560, k.spokes(3, 520, 3, 1250, 1.6)],
    ],
    bungisngis_king: [
      ["狂笑", "Mad Laughter", 11, 520, combo([0, hush(330, 3, .35, GOLD)], [.4, k.rings([150, 300, 450], 1.1, 1700, 1.7)])],
      ["巨掌拍地", "Giant Palm", 6, 280, phased(k.cone(275, .8, 1100, 2, "gold"), k.repeat(2, .8, k.cone(285, .8, 1000, 1.7, "gold")))],
      ["拔樹投擲", "Uprooted Toss", 9, 700, k.barrage(5, 92, 1250, .4, 190, 1.7, "dust")],
      ["獨眼凝視", "One-Eyed Glare", 14, 600, k.gap(480, 64, 1500, .24)],
      ["笑到跌倒", "Fall Over Laughing", 10, 460, phased(k.leap(135, 1250, 2.1), k.repeat(3, 1, k.leap(120, 1100, 1.7)))],
    ],
    // ---- 巨鱷洞窟 ----
    mangkukulam_elder: [
      ["巫毒針", "Hex Needles", 7, 640, k.barrage(6, 62, 1000, .22, 150, 1.3, "dark")],
      ["沼毒詛咒", "Bog Curse", 10, 660, k.poison(4, 84, 1150, .35, 190, 1.3, 5, .3)],
      ["以血養咒", "Blood Rite", 28, 600, mend(3, .012, GREEN, k.burst(190, 1500, 1.6, "jelly"))],
    ],
    buwaya: [
      ["巨顎撕咬", "Jaws of the Deep", 6, 290, phased(k.cone(290, .55, 950, 2.1), k.repeat(3, .6, k.cone(290, .5, 900, 1.5)))],
      ["泥底伏擊", "Mudbed Ambush", 13, 640, k.burrow(2, 105, 1050, 1.9)],
      ["甩尾濁浪", "Tail Surge", 10, 460, k.spray(430, .75, 1250, 1.9)],
      ["吞沒漩渦", "Swallowing Maw", 16, 560, drag(420, 2.6, 75, TEAL, k.burst(185, 1300, 2.2, "water"))],
      ["洞窟崩落", "Cave-in", 14, 700, k.pillars(6, 90, 1200, .32, 230, .22)],
    ],
    // ---- 烏龜島：四色龜兵與披甲的將軍 ----
    assaulter_captain: [
      ["旋風手裏劍", "Whirling Shuriken", 7, 640, k.barrage(6, 62, 950, .2, 170, 1.3, "slash")],
      ["忍步突襲", "Ninja Rush", 8, 660, k.repeat(3, .95, k.blink(100, 900, 1.4))],
      ["風刃", "Wind Blade", 6, 340, k.cone(330, .4, 950, 1.7, "sound")],
    ],
    turtle_general: [
      ["龜甲陣", "Tortoise Guard", 18, 620, shell(4, .6, STONE, k.rings([170, 330, 490], 1.2, 1800, 1.7))],
      ["將軍踐踏", "General's Stomp", 7, 270, phased(k.burst(230, 1250, 2), k.rings([160, 300, 440], .8, 1400, 1.8))],
      ["甲殼滾輪", "Shell Roller", 9, 600, phased(
        k.repeat(2, 1.3, k.charge(560, 115, 1250, 1.8)), k.repeat(4, 1.2, k.charge(520, 110, 1150, 1.5)))],
      ["海嘯號令", "Tidal Order", 12, 680, k.lanes(4, 105, 720, 1450, .23)],
      ["親衛入陣", "Royal Guard", 24, 700, k.summon("assaulter", 4)],
    ],
    // ---- 邦古特醫院：吸血的夜魔與在夢裡掐住人的死神 ----
    wakwak_giant: [
      ["振翅俯衝", "Wing Dive", 7, 600, k.repeat(2, 1, k.leap(105, 1000, 1.6, "dark"))],
      ["拍翅聲", "The Wak-Wak Sound", 10, 420, k.cone(400, .6, 1150, 1.8, "sound")],
      ["啃食", "Devour", 28, 300, mend(2.5, .012, RED, k.burst(170, 1100, 1.7, "dark"))],
    ],
    manananggal_queen: [
      ["斷身飛襲", "Severed Flight", 8, 660, k.repeat(3, .95, k.blink(108, 950, 1.5))],
      ["長舌穿刺", "Piercing Tongue", 6, 460, k.repeat(2, .65, k.cone(440, .16, 850, 1.7, "dark"))],
      ["夜血雨", "Night Blood Rain", 11, 680, k.poison(5, 74, 1100, .28, 200, 1.3, 4.5, .28)],
      ["搖籃哭聲", "Cradle Cries", 22, 700, k.summon("tiyanak", 4)],
    ],
    bangungot: [
      ["沉睡之霧", "Drowsing Mist", 12, 620, hush(300, 5, .4, VIOLET)],
      ["壓在胸口的影子", "Weight on the Chest", 9, 680, phased(
        veil(1.4, k.blink(150, 1050, 2.2)), veil(1.4, k.repeat(3, .9, k.blink(125, 950, 1.7))))],
      ["惡夢病房", "Nightmare Ward", 13, 680, k.lanes(4, 100, 700, 1400, .24)],
      ["窒息之手", "Choking Hands", 6, 300, k.cone(300, .85, 1050, 2, "dark")],
      ["醒不過來", "Never Wake", 16, 640, combo([0, drag(430, 2.2, 65, VIOLET)], [1, k.gap(460, 62, 1500, .26)])],
      ["病床邊的訪客", "Bedside Visitors", 24, 700, k.summon("wakwak", 4)],
    ],
    // ---- 巴科納瓦之湖：吞月之龍 ----
    engkanto_elder: [
      ["林靈障眼", "Fey Glamour", 9, 660, veil(1.1, k.blink(120, 1000, 1.8))],
      ["古樹之根", "Ancient Roots", 11, 640, k.burrow(3, 82, 950, 1.4)],
      ["精靈長槍", "Fey Lance", 6, 420, k.cone(400, .22, 950, 1.8, "gold")],
    ],
    leak: [
      ["吸命藤蔓", "Lifedrinker Vines", 15, 520, drag(380, 2.4, 70, GREEN, k.burst(170, 1250, 1.9, "dark"))],
      ["枯葉風暴", "Dead Leaf Storm", 9, 660, k.barrage(7, 68, 1050, .24, 210, 1.4, "slash")],
      ["樹影重重", "Looming Shade", 12, 560, k.spokes(4, 540, 2, 1350, 1.7)],
    ],
    bakonawa: [
      ["吞月", "Devour the Moon", 18, 700, combo([0, drag(520, 3, 85, MOON)], [1.4, k.burst(240, 1700, 2.4, "dark")])],
      ["湖面龍息", "Lake Breath", 7, 480, phased(k.spray(460, .5, 1150, 2), k.repeat(2, 1.4, k.spray(460, .55, 1050, 1.7)))],
      ["月蝕環", "Eclipse Rings", 12, 640, phased(k.rings([170, 330, 490], 1.15, 1900, 1.8), k.rings([130, 250, 370, 490, 610], .85, 1700, 1.8))],
      ["潮汐柵欄", "Tidal Bars", 14, 700, k.lanes(5, 95, 760, 1450, .24)],
      ["七月墜落", "Fall of Seven Moons", 13, 720, k.barrage(7, 88, 1250, .35, 230, 1.7, "holy")],
      ["湖畔夜嚎", "Lakeside Howl", 25, 700, k.summon("wakwak", 4)],
    ],
    // ---- 熔岩谷・蘇克拉特沙漠 ----
    headless_mule: [
      ["斷頸噴火", "Neckfire", 7, 420, k.cone(400, .45, 1100, 1.8, "blaze")],
      ["火蹄狂奔", "Burning Gallop", 8, 600, k.repeat(2, 1.15, k.charge(580, 88, 1100, 1.5, "blaze", { trailFire: { secs: 3.5, mult: .3 } }))],
      ["馬蹄鐵火星", "Horseshoe Sparks", 11, 640, k.fire(5, 70, 1100, .26, 190, 1.3, 2.5)],
    ],
    goat_chief: [
      ["衝角", "Ramming Horns", 7, 540, k.repeat(3, .95, k.charge(420, 85, 950, 1.4))],
      ["惡魔祈火", "Demon Pyre", 11, 680, k.fire(6, 78, 1150, .28, 210, 1.4, 3)],
      ["羊群踏陣", "Stampede Lanes", 14, 660, k.lanes(4, 100, 700, 1450, .2)],
      ["號召魔羌", "Call the Herd", 22, 700, k.summon("goat", 3)],
    ],
    bradium_king: [
      ["鈽鐳重拳", "Bradium Fist", 6, 280, phased(k.cone(275, .65, 1100, 2.2, "gold"), k.repeat(2, .75, k.cone(290, .7, 1000, 1.8, "gold")))],
      ["金屬結晶化", "Crystallize", 19, 620, shell(4.5, .65, GOLD, k.barrage(6, 80, 1200, .4, 200, 1.6, "gold"))],
      ["斷層裂地", "Fault Line", 11, 660, k.spokes(5, 620, 2, 1450, 1.9)],
      ["流沙陷落", "Quicksand", 15, 560, drag(400, 2.6, 60, STONE, k.burst(200, 1350, 2.1))],
      ["輻射光柱", "Radiant Shafts", 14, 700, phased(k.pillars(6, 90, 1200, .32, 230, .22), k.pillars(10, 86, 1150, .28, 260, .22))],
    ],
    // ---- 熔岩洞 ----
    duneyrr: [
      ["矮人飛斧", "Dvergr Axes", 7, 620, k.barrage(5, 70, 1000, .25, 160, 1.5, "slash")],
      ["鍛鎚", "Forge Hammer", 7, 260, k.burst(215, 1150, 1.9)],
      ["火藥桶", "Powder Kegs", 12, 640, k.fire(4, 88, 1300, .35, 180, 1.4, 2.5)],
    ],
    lost_dragon: [
      ["失落吐息", "Forgotten Breath", 8, 460, k.cone(440, .42, 1150, 1.9, "dark")],
      ["殘翼狂風", "Torn-Wing Gale", 13, 480, drag(400, 1.6, -130, VIOLET, k.cone(420, .7, 1100, 1.6, "sound"))],
      ["龍墜", "Dragonfall", 9, 560, k.leap(135, 1250, 2.1, "dark")],
    ],
    bradium_golem: [
      ["岩軀衝撞", "Boulder Rush", 8, 520, k.charge(500, 115, 1250, 2)],
      ["礦脈震動", "Ore Tremor", 12, 580, k.rings([160, 310, 460], 1.2, 1900, 1.7)],
      ["硬化", "Harden", 20, 560, shell(3.5, .55, GOLD)],
    ],
    boitata: [
      ["火蛇纏身", "Serpent Coil", 11, 560, phased(k.rings([150, 290, 430], .95, 1600, 1.7), combo([0, k.rings([150, 290, 430, 570], .8, 1500, 1.7)], [1.2, k.burst(150, 1200, 1.8, "fire")]))],
      ["灼目之光", "Blinding Eyes", 13, 600, k.gap(500, 58, 1500, .26)],
      ["熔岩遊走", "Magma Slither", 8, 620, phased(
        k.repeat(2, 1.2, k.charge(600, 100, 1150, 1.6, "blaze", { trailFire: { secs: 4, mult: .35 } })),
        k.repeat(4, 1.15, k.charge(560, 100, 1050, 1.4, "blaze", { trailFire: { secs: 4, mult: .3 } })))],
      ["燎原火雨", "Wildfire Rain", 12, 720, k.fire(8, 78, 1150, .26, 240, 1.4, 3)],
      ["蛇信火舌", "Forked Flame", 6, 380, k.repeat(2, .6, k.cone(370, .32, 950, 1.6, "blaze"))],
    ],
    // ---- 風暴沼澤・蛛網原野 ----
    gryphon_b1: [
      ["獅鷲俯掠", "Gryphon Swoop", 7, 620, k.repeat(2, 1.05, k.charge(600, 95, 1050, 1.6, "dust", { streak: true }))],
      ["雷鳴羽", "Thunderplume", 9, 680, k.barrage(6, 72, 1100, .26, 200, 1.5, "thunder")],
      ["狂風振翼", "Gale Wings", 13, 460, drag(390, 1.5, -140, TEAL, k.burst(200, 1100, 1.7, "sound"))],
    ],
    goblin_leader_b1: [
      ["長矛迴旋", "Spear Whirl", 7, 260, k.repeat(2, .8, k.burst(235, 1050, 1.6, "slash"))],
      ["隊長突刺", "Leader's Thrust", 7, 520, k.charge(500, 80, 1050, 1.9, "dust", { streak: true })],
      ["哥布靈衝鋒陣", "Goblin Charge", 13, 680, k.lanes(4, 100, 700, 1400, .22)],
      ["萬箭號令", "Volley Order", 11, 680, k.barrage(9, 58, 1000, .18, 220, 1.2, "slash")],
    ],
    ungoliant_b1: [
      ["黏絲領域", "Clinging Web", 12, 640, hush(340, 5, .5, [.85, .85, .95])],
      ["毒牙撲咬", "Venom Pounce", 7, 540, phased(k.repeat(2, 1, k.leap(115, 1050, 1.8, "jelly")), k.repeat(4, .95, k.leap(105, 950, 1.5, "jelly")))],
      ["噬光", "Light Eater", 17, 600, combo([0, drag(460, 2.8, 80, VIOLET)], [1.2, k.burst(220, 1600, 2.3, "dark")])],
      ["腐毒池", "Rotting Pools", 11, 680, k.poison(6, 80, 1150, .3, 230, 1.4, 6, .3)],
      ["八足穿刺", "Eightfold Stab", 12, 580, k.spokes(8, 540, 2, 1400, 1.8)],
      ["蛛群孵化", "Broodlings", 24, 700, k.summon("argos_b1", 3)],
    ],
    // ---- 雷雲蜂巢 ----
    hornet_captain: [
      ["編隊衝刺", "Formation Dash", 7, 560, k.repeat(3, .85, k.charge(440, 70, 900, 1.3, "dust", { streak: true }))],
      ["毒針齊射", "Stinger Volley", 9, 640, k.barrage(7, 56, 950, .18, 180, 1.2, "slash")],
      ["召集赤蒼蠅", "Rally Flies", 20, 700, k.summon("hunter_fly_b1", 4)],
    ],
    lady_tanee: [
      ["香蕉彈", "Banana Bombs", 9, 660, k.barrage(5, 88, 1200, .32, 200, 1.6, "gold")],
      ["熱帶甜香", "Tropical Perfume", 14, 520, drag(360, 2.2, 65, GOLD, k.burst(175, 1250, 1.8, "jelly"))],
      ["果樹庇蔭", "Orchard Shade", 28, 560, mend(3, .012, GREEN)],
      ["葉刃旋舞", "Leaf Dance", 12, 560, k.spokes(5, 540, 2, 1300, 1.6)],
    ],
    harpy_queen: [
      ["尖嘯", "Shriek", 7, 400, k.cone(390, .55, 1050, 1.8, "sound")],
      ["利爪連抓", "Raking Talons", 8, 580, k.repeat(3, .9, k.leap(92, 900, 1.4, "slash"))],
      ["羽旋風", "Feather Cyclone", 12, 600, k.rings([140, 270, 400, 530], .8, 1500, 1.5)],
    ],
    mistress_b1: [
      ["蜂后雷擊", "Jupitel Sting", 7, 700, phased(k.barrage(6, 74, 1050, .24, 180, 1.6, "thunder"), k.barrage(11, 74, 1000, .18, 230, 1.5, "thunder"))],
      ["雷雲連鎖", "Stormcloud Chain", 12, 700, k.chain(5, 220, 84, 46, 1250, .24)],
      ["女王蜂針", "Queen's Sting", 6, 540, k.repeat(2, .8, k.charge(480, 72, 900, 1.7, "dust", { streak: true }))],
      ["蜂巢屏障", "Hive Barrier", 20, 600, shell(4, .55, GOLD, k.rings([170, 330, 490], 1.1, 1700, 1.7))],
      ["全巢出動", "Empty the Hive", 23, 720, k.summon("hunter_fly_b1", 6)],
      ["蜂蠟沼", "Beeswax Mire", 13, 560, hush(290, 4.5, .4, GOLD)],
    ],
    // ---- 聖骸遺跡・亡者的修道院 ----
    skeggiold: [
      ["戰斧裁決", "Axe of Judgement", 7, 290, k.cone(285, .7, 1000, 1.9, "gold")],
      ["女武神俯衝", "Valkyrie Dive", 8, 580, k.leap(120, 1100, 2, "holy")],
      ["聖光之雨", "Rain of Light", 11, 680, k.barrage(6, 74, 1100, .26, 200, 1.4, "holy")],
    ],
    arc_angeling: [
      ["聖果凍彈跳", "Holy Bounce", 7, 560, k.repeat(4, .85, k.leap(98, 900, 1.3, "holy"))],
      ["大天使祝福", "Archangel's Grace", 28, 600, mend(3, .012, GOLD)],
      ["光環", "Halo", 12, 560, k.rings([150, 290, 430], 1, 1700, 1.6)],
      ["天使合唱", "Angelic Choir", 22, 700, k.summon("angeling_b1", 3)],
    ],
    dead_king: [
      ["王者重劍", "King's Greatsword", 6, 310, phased(k.cone(305, .85, 1100, 2.1, "dark"), combo([0, k.cone(305, .85, 1000, 1.8, "dark")], [.8, k.burst(240, 1100, 1.8, "dark")]))],
      ["不死王令", "Undying Decree", 32, 600, mend(3.5, .008, GREEN, k.rings([180, 340, 500], 1.1, 1900, 1.7))],
      ["掘墓", "Open Graves", 12, 680, k.burrow(3, 96, 1000, 1.7)],
      ["黃泉隕星", "Grave Meteors", 11, 720, k.meteor()],
      ["殉葬柵欄", "Burial Rows", 14, 700, k.lanes(5, 98, 760, 1450, .25)],
      ["亡者起身", "Rise, My Dead", 24, 700, k.summon("ragged_zombie", 5)],
    ],
    // ---- 墮落女武神的地下聖堂 ----
    skogul_b1: [
      ["皮鞭狂舞", "Whip Frenzy", 6, 320, k.repeat(3, .5, k.cone(315, .35, 850, 1.3, "dark"))],
      ["影戲", "Shadow Play", 9, 660, veil(1, k.repeat(2, .9, k.blink(115, 950, 1.6)))],
      ["痛苦迴響", "Echo of Pain", 12, 560, k.spokes(4, 540, 3, 1250, 1.5)],
    ],
    valkyrie_b1: [
      ["墮天之槍", "Fallen Spear", 7, 620, phased(
        k.repeat(2, 1, k.charge(600, 84, 1000, 1.8, "dark", { streak: true })),
        k.repeat(4, .95, k.charge(600, 84, 950, 1.5, "dark", { streak: true, darkTrail: { secs: 3, mult: .3 } })))],
      ["審判聖槍雨", "Judgement Lances", 11, 720, k.pillars(7, 88, 1150, .28, 230, .23)],
      ["折翼之舞", "Broken Wing Waltz", 12, 620, k.spokes(6, 600, 3, 1300, 1.8)],
      ["聖盾", "Aegis", 20, 600, shell(4, .6, GOLD, k.barrage(6, 78, 1150, .35, 200, 1.5, "holy"))],
      ["選靈", "Choosing the Slain", 15, 640, combo([0, k.blink(150, 1050, 2)], [1.6, k.gap(480, 58, 1450, .27)])],
      ["黑羽結界", "Black Feather Field", 13, 560, hush(310, 4.5, .4, VIOLET)],
    ],
    // ---- 停擺的鐘塔 ----
    wish_maiden: [
      ["許願燈", "Wishing Lanterns", 8, 680, k.barrage(6, 74, 1150, .28, 190, 1.4, "holy")],
      ["願望成真", "Wish Granted", 28, 600, mend(3, .012, TEAL)],
      ["紙鶴亂舞", "Paper Cranes", 11, 560, k.spokes(5, 540, 2, 1250, 1.6)],
    ],
    stalactic_golem_king: [
      ["鐘乳石落", "Falling Stalactites", 9, 700, k.barrage(8, 72, 1150, .22, 220, 1.4)],
      ["石灰外殼", "Limestone Crust", 20, 560, shell(4, .6, STONE)],
      ["洞窟撼動", "Cavern Quake", 12, 600, k.rings([160, 310, 460], 1.1, 1850, 1.8)],
      ["石臂橫掃", "Stone Sweep", 6, 270, k.cone(265, .9, 1100, 1.9)],
    ],
    evil_snake_lord_b1: [
      ["墨潮", "Ink Tide", 10, 680, phased(k.poison(5, 82, 1100, .3, 210, 1.4, 5, .3), k.poison(9, 80, 1050, .22, 260, 1.3, 6, .28))],
      ["筆走龍蛇", "Serpent Script", 8, 620, k.repeat(3, 1.05, k.charge(520, 90, 1050, 1.5, "dark", { darkTrail: { secs: 3.5, mult: .3 } }))],
      ["潑墨", "Splashed Ink", 6, 380, k.cone(370, .6, 1050, 1.9, "venom")],
      ["停擺的一刻", "The Stopped Moment", 16, 640, combo([0, hush(420, 3.5, .55, VIOLET)], [.6, k.rings([170, 330, 490], 1.05, 1900, 1.8)])],
      ["蛇君卷軸", "Unrolled Scroll", 14, 700, k.lanes(5, 98, 760, 1450, .26)],
    ],
    // ---- 時之迴廊 ----
    torturous_redeemer: [
      ["贖罪鐵鍊", "Chains of Atonement", 12, 620, drag(430, 1.8, 110, RED, k.cone(290, .8, 1000, 1.8, "dark"))],
      ["刑具亂擊", "Instruments of Pain", 6, 280, k.repeat(4, .4, k.cone(270, .5, 850, 1.1))],
      ["懺悔牢籠", "Penitent Cage", 13, 640, k.chain(4, 210, 84, 44, 1250, .22)],
    ],
    naght_sieger: [
      ["夜勝斬", "Night's Victory", 6, 340, phased(k.cone(335, .7, 1000, 2.1, "dark"), k.repeat(3, .6, k.cone(335, .6, 900, 1.6, "dark")))],
      ["炎冰雙劍", "Twin Swords of Fire and Ice", 9, 720, combo([0, k.fire(4, 80, 1100, .28, 200, 1.4, 3)], [.9, k.barrage(5, 82, 1100, .28, 210, 1.5, "water")])],
      ["時之凝滯", "Time Dilation", 15, 660, combo([0, hush(460, 4, .5, VIOLET)], [.5, k.rings([140, 270, 400, 530], .9, 1700, 1.8)])],
      ["幻夜步", "Phantom Nightwalk", 9, 700, phased(veil(1, k.blink(145, 1000, 2.2)), veil(.8, k.repeat(4, .85, k.blink(120, 900, 1.6))))],
      ["迴廊封鎖", "Corridor Lockdown", 14, 720, phased(k.gap(500, 56, 1450, .27), combo([0, k.gap(500, 60, 1450, .25)], [1.7, k.lanes(5, 96, 760, 1400, .25)]))],
      ["時光倒流", "Rewind", 32, 640, mend(3, .008, VIOLET, k.pillars(6, 88, 1150, .35, 220, .24))],
    ],
  }),
  // 每張關卡的怪群節奏。hpMult 是資料檔的數值乘上 1 ÷ rate 左右，整關的總血量不變。
  tune: {
    // 小波利與小妖精成群引路，馬妖和鱷魚人深入後才現身
    bd1_ma_fild: { script: { waves: waves(1,
      ["jejeling", "jejeling", "gremlin"], ["jejeling", "gremlin", "tiyanak"], ["jejeling", "tiyanak", "tikbalang", "gremlin", "alligator"],
      ["tikbalang", "tikbalang", "alligator", "gremlin"], ["tikbalang", "alligator", "tiyanak", "gremlin", "gremlin"]) } },
    // 重甲龜兵慢慢圍上來，風靈龜在外圈丟手裏劍；牠又快又遠，所以只佔一小部分
    bd1_ma_turtle: { script: { waves: waves(1,
      ["permeter", "solider"], ["permeter", "solider", "heater"], ["permeter", "solider", "heater", "alligator", "permeter", "solider", "assaulter"],
      ["permeter", "solider", "solider", "heater", "heater", "alligator", "gremlin", "assaulter"], ["permeter", "permeter", "solider", "heater", "heater", "alligator", "alligator", "assaulter"]) } },
    // 病房裡先聽見嬰兒哭聲，之後才輪到會飛的
    bd1_ma_hosp: { script: { waves: waves(1,
      ["tiyanak", "tiyanak", "gremlin"], ["tiyanak", "wakwak", "gremlin"], ["tiyanak", "wakwak", "manananggal", "alligator"],
      ["wakwak", "manananggal", "manananggal", "wakwak_giant_e"], ["wakwak", "manananggal", "wakwak_giant_e", "tiyanak", "tiyanak"]) } },
    // 蟲潮：數量多三成，單隻較脆
    bd1_marsh_b: { hpMult: 2.24, script: { waves: waves(1.3,
      ["anopheles", "anopheles", "hunter_fly_b1"], ["anopheles", "hunter_fly_b1", "breeze"], ["anopheles", "hunter_fly_b1", "breeze", "demon_pungus", "wind_ghost_b1"],
      ["anopheles", "hunter_fly_b1", "hunter_fly_b1", "harpy", "wind_ghost_b1"], ["anopheles", "anopheles", "hunter_fly_b1", "harpy", "demon_pungus", "wind_ghost_b1"]) } },
    // 屍潮：慢而密，天使波利混在裡面；會射箭的礦工只零星出現，否則密集時躲不完
    bd1_relic_f1: { hpMult: 2.47, script: { waves: waves(1.2,
      ["ragged_zombie", "orc_zombie_b1"], ["ragged_zombie", "orc_zombie_b1", "angeling_b1"], ["orc_zombie_b1", "orc_zombie_b1", "ragged_zombie", "ragged_zombie", "zombie_master", "angeling_b1", "skel_worker"],
      ["zombie_master", "zombie_master", "ragged_zombie", "ragged_zombie", "orc_zombie_b1", "wraith_dead_b1", "skel_worker"], ["ragged_zombie", "ragged_zombie", "orc_zombie_b1", "orc_zombie_b1", "zombie_master", "wraith_dead_b1", "angeling_b1", "skel_worker"]) } },
    // 停住的機關：會動的魔書與廢氣少，不會動的蛋與摩艾佔住走位
    bd1_phant_f1: { script: { waves: waves(1,
      ["deathword", "eggyra_b1", "noxious"], ["deathword", "noxious", "eggyra_b1", "megalith"], ["deathword", "noxious", "noxious", "stalactic_golem", "megalith"],
      ["deathword", "deathword", "noxious", "stalactic_golem", "stalactic_golem"], ["deathword", "deathword", "noxious", "stalactic_golem", "eggyra_b1"]) } },
    // 迷宮裡很難拉開距離，三隻小頭目又接連出場，血量各降兩成；夜勝魔維持原本的強度
    bd1_phant_b: { hpMult: 2.75, bosses: [
      { id: "wish_maiden", t: 185, hp: 6460000, damage: 269 }, { id: "torturous_redeemer", t: 300, hp: 7430000, damage: 291 },
      { id: "stalactic_golem_king", t: 370, hp: 8400000, damage: 312 }, { id: "naght_sieger", t: 540, hp: 29330000, damage: 363 },
    ] },
  },
};
