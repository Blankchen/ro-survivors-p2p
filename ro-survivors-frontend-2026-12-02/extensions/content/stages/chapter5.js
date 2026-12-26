// 第五章：索格拉特沙漠、女王巢穴、王之試煉、次元裂縫，與兩張節慶支線。
// 螞蟻地獄與金字塔沿用遊戲原有的地圖、圖集與音樂，頭目招式另寫，不影響原本的蟻后討伐與金字塔關卡。

// ---- 本章共用的招式組合。招式會在每位隊員的畫面各跑一次，隨機只能用 ctx.rnd ----

// 血量降到 limit 以下改用另一招（全階級共通的半血狂暴之外，再換打法）。
const under = (limit, strong, weak) => (game, boss, ctx) => (boss.hp / boss.maxHp <= limit ? strong : weak)(game, boss, ctx);
// 兩招同時放。
const both = (...runs) => (game, boss, ctx) => Math.max(...runs.map(run => run(game, boss, ctx)));
// 前一招之後 secs 秒接下一招。
const then = (secs, first, second) => (game, boss, ctx) => {
  first(game, boss, ctx);
  game.schedule(secs, () => { if (!boss.dead && !boss.removed) second(game, boss, ctx); });
  return secs + 1;
};
// 依亂數挑一招（同一個種子，每位隊員挑到的相同）。
const mimic = (...runs) => (game, boss, ctx) => runs[Math.floor(ctx.rnd() * runs.length)](game, boss, ctx);

// 任意位置的落點；hit 只在這位玩家踩到時呼叫。
function strike(game, boss, x, y, radius, ms, hit) {
  game.groundWarning(x, y, radius, ms / 1000, boss, () => {
    game.wave(x, y, { shape: "ring", inner: 0, outer: radius, duration: 500, height: 40 });
    const p = game.player;
    if (!boss.dead && !p.dead && Math.hypot(p.x - x, p.y - y) < radius) hit();
  });
}
// 流沙：踩到受少量傷害並減速。
const quicksand = (count, radius, ms, spread, dmg, slow, secs) => (game, boss, ctx) => {
  const { x, y } = ctx.aim();
  boss.setState("attack");
  for (let i = 0; i < count; i++) {
    const angle = ctx.rnd() * Math.PI * 2, far = i ? spread * (.45 + .55 * ctx.rnd()) : 0;
    strike(game, boss, x + Math.cos(angle) * far, y + Math.sin(angle) * far, radius, ms, () => {
      game.hurtPlayer(boss.damage * dmg, boss, false, true);
      if (game.buffValue("slow") <= slow) game.addBuff("slow", slow, secs);
    });
  }
  return ms / 1000 + .2;
};
// 引力：把範圍內的玩家往頭目拉，最後接 finish（自己的警示要從頭開始顯示）。
const gravity = (secs, reach, pull, finish) => (game, boss, ctx) => {
  const { x, y } = boss, step = .05;
  for (let t = step; t < secs; t += step) game.schedule(t, () => {
    const p = game.player, dx = x - p.x, dy = y - p.y, far = Math.hypot(dx, dy);
    if (boss.dead || boss.removed || p.dead || far > reach || far < 30) return;
    const to = [p.x + dx / far * pull * step, p.y + dy / far * pull * step];
    [p.x, p.y] = game.walk ? game.walk.resolveSwept(p.x, p.y, ...to) : to;
  });
  return finish(game, boss, ctx);
};
// 反射護盾：減傷，且把部分傷害彈回給攻擊的人；每 .4 秒最多一次。
const mirror = (secs, guard, dmg) => (game, boss) => {
  let ready = game.time + .5;
  const hit = () => {
    if (game.time < ready || game.player.dead) return;
    ready = game.time + .4;
    game.hurtPlayer(boss.damage * dmg, boss, false, true);
  };
  boss.setState("attack");
  Object.assign(boss, { guard, guardUntil: game.time + secs, onGuardHit: hit });
  game.schedule(secs, () => { if (boss.onGuardHit === hit) boss.onGuardHit = null; });
  game.passiveFx("angelus", boss);
  return .9;
};
// 回血。隊員的血量跟著主機走，只在主機算。
const mend = (part, run) => (game, boss, ctx) => {
  if (!game.coop?.replica) boss.hp = Math.min(boss.maxHp, boss.hp + boss.maxHp * part);
  return run(game, boss, ctx);
};
// 在腳邊產卵，沒打破就孵成兵蟻。
const layEggs = (count, secs) => (game, boss, ctx) => {
  boss.setState("attack");
  if (game.coop?.replica || game.noSummons) return .8;
  const known = [...(game.script.summons ?? []), ...game.script.waves.flatMap(w => w.pool)];
  const egg = known.find(id => id === "ant_egg" || id === `${game.stageId}_ant_egg`);
  if (!egg) return .8;
  const turn = ctx.rnd() * Math.PI * 2;
  for (let i = 0; i < count; i++) {
    const angle = turn + i / count * Math.PI * 2, far = 150 + ctx.rnd() * 110;
    const nest = game.spawnMinion(egg, boss.x + Math.cos(angle) * far, boss.y + Math.sin(angle) * far);
    if (nest) game.schedule(secs, () => {
      if (nest.dead || nest.removed) return;
      nest.setState("dead");
      game.spawnMinion("soldier_andre", nest.x, nest.y);
    });
  }
  return .8;
};

// ---- 雙王：受傷的莫洛克與真身 ----
// 兩者同時在場：真身受到的傷害減少三成，並會互相共鳴，在兩王之間拉出一道裂縫。
// 其中一方倒下：另一方暴怒，攻擊 +25%、移動 +20%，共鳴改為追著玩家炸開。
const TWINS = { wounded_morocc: "morocc_incarnation_true", morocc_incarnation_true: "wounded_morocc" };
const twinOf = boss => Object.keys(TWINS).find(id => boss.def.id === id || boss.def.id.endsWith("_" + id));
const partner = (game, boss) => { const id = TWINS[twinOf(boss)]; return game.bosses.find(b => b !== boss && !b.dead && twinOf(b) === id); };
const raging = new WeakSet();

function twinState(game, boss, notice) {
  const other = partner(game, boss);
  if (other) {
    if (twinOf(boss) === "morocc_incarnation_true" && !(boss.guardUntil > game.time)) Object.assign(boss, { guard: .3, guardUntil: game.time + 6, onGuardHit: null });
  } else if (!raging.has(boss)) {
    raging.add(boss);
    boss.guardUntil = 0;
    boss.damage = Math.round(boss.damage * 1.25);
    if (boss.t3Dmg) boss.t3Dmg = Math.round(boss.t3Dmg * 1.25);
    boss.speedMult *= 1.2;
    game.passiveFx("increase_agi", boss);
    game.events.onAnnounce(notice.name);
  }
  return other;
}
const resonance = (alone) => (game, boss, ctx) => {
  const other = partner(game, boss);
  if (!other) return alone(game, boss, ctx);
  boss.setState("attack");
  other.setState("attack");
  // 裂縫穿過兩王，兩端各多延伸一格，最多 11 個落點。
  const dx = other.x - boss.x, dy = other.y - boss.y, far = Math.hypot(dx, dy) || 1, count = Math.min(9, Math.max(3, Math.ceil(far / 110)));
  for (let i = -1; i <= count; i++) {
    const t = i / (count - 1);
    strike(game, boss, boss.x + dx * t, boss.y + dy * t, 78, 1400, () => game.hurtPlayer(boss.damage * 1.5, boss, false, true));
  }
  return 1.7;
};

export default {
  id: "chapter5",
  stages: ["c5_sograt", "c5_anthell", "c5_sphinx", "c5_rift", "c5f_frost", "c5f_lunar"],
  tune: { c5_sograt: { name: "索格拉特綠洲・沙暴", nameEn: "Sograt Oasis: Sandstorm" }, c5f_frost: { mood: "moon" } }, // 長夜：同一片雪原，改成月光下的色調
  skills: k => {
    const rage = k.skill(["另一個魔王倒下，牠暴怒了！", "The other demon king has fallen. It flies into a rage!", 1, 1, () => 0]);
    const twin = list => list.map(([zh, en, cooldown, range, run]) => [zh, en, cooldown, range,
      run.summon ? run : (game, boss, ctx) => { twinState(game, boss, rage); return run(game, boss, ctx); }]);
    return {
      // ---- 索格拉特沙漠・沙暴 ----
      desert_wolf_alpha: [ // 帶頭圍獵：叫狼群、連撲、半血後拖著火線衝
        ["裂沙連撲", "Sandrend Pounces", 7, 500, k.repeat(3, .85, k.leap(88, 900, 1.4))],
        ["烈日獵殺", "Noonday Hunt", 8, 580, under(.5, k.repeat(2, 1.1, k.charge(540, 84, 1100, 1.6, "fire", { trailFire: { secs: 3, mult: .3 } })), k.charge(540, 84, 1150, 1.8, "dust", { streak: true }))],
        ["頭狼嚎叫", "Alpha's Howl", 19, 700, k.summon("desert_wolf", 4)],
      ],
      frilldora_king: [ // 張開頸傘噴火，平時隱身在沙裡
        ["張傘噴焰", "Frill Flare", 7, 340, k.cone(330, .75, 1100, 1.9, "blaze")],
        ["熱沙隱形", "Heat Haze", 12, 680, k.burrow(2, 105, 950, 1.7)],
        ["灼熱唾沫", "Searing Spittle", 10, 660, k.fire(5, 74, 1150, .26, 190, 1.4, 2.5)],
      ],
      sandman_colossus: [ // 慢而重：流沙困住人，再砸下來
        ["流沙陷阱", "Quicksand", 9, 680, quicksand(4, 92, 1150, 200, .9, .45, 2.5)],
        ["巨像崩拳", "Colossus Fist", 8, 520, k.leap(150, 1400, 2.3)],
        ["沙塵震盪", "Dune Tremor", 13, 600, k.rings([165, 330, 495], 1.2, 2000, 1.8)],
        ["沙中同伴", "Rise from Sand", 21, 700, k.summon("sandman", 3)],
      ],
      phreeoni: [ // 沙漠巨獸：弱點打擊、長舌、吞沙潛行，六成血後捲起沙暴
        ["長舌橫捲", "Tongue Lash", 6, 350, k.cone(345, .55, 1000, 2, "slash")],
        ["弱點重擊", "Critical Slam", 8, 540, under(.6, k.repeat(3, .9, k.leap(110, 950, 1.7)), k.leap(140, 1200, 2.3))],
        ["吞沙潛行", "Swallowed by Sand", 13, 720, k.burrow(3, 118, 950, 1.8)],
        ["沙暴席捲", "Sandstorm", 14, 660, under(.6, both(k.spokes(4, 660, 3, 1350, 1.8), k.barrage(6, 70, 1200, .4, 260, 1.4)), k.spokes(3, 600, 2, 1450, 1.8))],
        ["流沙漩渦", "Sand Maw", 16, 520, gravity(1.6, 520, 105, k.burst(235, 1700, 2.2))],
        ["召喚蠍群", "Call Scorpions", 22, 700, k.summon("scorpion", 4)],
      ],
      // ---- 螞蟻地獄・女王巢穴 ----
      maya_purple: [ // 發狂的女王：只攻不守，邊衝邊灑酸
        ["狂怒酸牙", "Raging Fangs", 6, 320, k.repeat(2, .55, k.cone(310, .6, 950, 1.4, "venom"))],
        ["裂巢衝撞", "Nestbreaker Rush", 8, 560, k.repeat(2, 1.15, k.charge(520, 96, 1100, 1.6, "dust", { streak: true }))],
        ["蟻酸暴雨", "Acid Downpour", 11, 680, k.poison(5, 78, 1100, .28, 200, 1.3, 5, .28)],
      ],
      soldier_ant_captain: [ // 指揮官：列隊衝鋒，並補充兵力
        ["列隊衝鋒", "Column Charge", 13, 660, k.lanes(4, 125, 1300, 1450, .22)],
        ["大顎夾擊", "Mandible Snap", 6, 270, k.repeat(2, .5, k.cone(260, .7, 950, 1.4))],
        ["鑽地突襲", "Tunnel Ambush", 10, 660, k.burrow(2, 100, 900, 1.7)],
        ["召集工蟻", "Muster Workers", 18, 700, k.summon("deniro", 4)],
      ],
      ant_egg_nest: [ // 卵巢：不斷產卵，靠近就被黏液噴
        ["大量產卵", "Mass Laying", 15, 720, layEggs(5, 7)],
        ["黏液噴濺", "Slime Burst", 7, 300, k.burst(255, 1250, 1.9, "jelly")],
        ["碎殼彈雨", "Shell Shrapnel", 8, 690, k.barrage(8, 60, 1050, .2, 220, 1.3, "jelly")],
      ],
      maya: [ // 蟻后：護衛、產卵、反射，血量越低酸液越密
        ["女王震翅", "Royal Wingbeat", 11, 640, under(.5, k.spokes(5, 640, 3, 1300, 1.8), k.spokes(3, 600, 2, 1400, 1.8))],
        ["地底尖刺", "Heaven's Drive", 9, 700, under(.5, k.chain(5, 230, 90, 48, 1200, .23), k.chain(3, 230, 90, 48, 1250, .22))],
        ["濃縮蟻酸", "Concentrated Acid", 10, 690, k.poison(5, 88, 1100, .3, 210, 1.5, 5, .3)],
        ["女王鎧甲", "Queen's Carapace", 18, 600, mirror(4, .45, .35)],
        ["產下新軍", "Lay the Brood", 17, 720, layEggs(5, 7)],
        ["親衛集結", "Royal Guard", 23, 720, k.summon("andre", 4)],
      ],
      // ---- 人面獅身像・王之試煉 ----
      anubis: [ // 第一試：秤量靈魂，只留一條生路
        ["靈魂天秤", "Scales of the Soul", 12, 560, k.gap(480, 62, 1500, .23)],
        ["審魂之杖", "Staff of Judgement", 6, 300, k.cone(290, .75, 1000, 1.8, "gold")],
        ["冥途聖火", "Funeral Pyre", 10, 680, k.barrage(6, 76, 1150, .28, 200, 1.5, "holy")],
        ["喚來祭司", "Call the Requiem", 21, 700, k.summon("requiem", 3)],
      ],
      c5_ancient_mummy: [ // 第二試：貼身纏鬥
        ["裹布鞭笞", "Bandage Lash", 6, 300, k.repeat(3, .45, k.cone(290, .45, 950, 1.1))],
        ["腐朽撲擊", "Rotting Lunge", 8, 500, k.repeat(2, 1, k.leap(105, 1000, 1.7, "dark"))],
        ["千年瘴氣", "Millennial Miasma", 11, 660, k.poison(4, 86, 1150, .3, 180, 1.3, 5, .3)],
      ],
      c5_mimic: [ // 第三試：貪婪的箱子，瞬移咬人、噴金幣
        ["開箱驚喜", "Nasty Surprise", 7, 680, k.repeat(3, .85, k.blink(100, 850, 1.4, "gold"))],
        ["金幣噴發", "Coin Eruption", 8, 690, k.barrage(9, 58, 1000, .17, 220, 1.2, "gold")],
        ["咬住不放", "Clamp Down", 9, 320, gravity(1.1, 360, 130, k.burst(190, 1250, 2))],
      ],
      pharaoh: [ // 第四試：法術與詛咒，保持距離
        ["法老詛咒", "Pharaoh's Curse", 12, 680, k.pillars(5, 90, 1150, .3, 220, .21)],
        ["冥火連珠", "Netherfire Volley", 8, 700, k.barrage(7, 72, 1100, .22, 210, 1.4, "dark")],
        ["王者瞬步", "Royal Step", 10, 680, then(1.3, k.blink(125, 1000, 1.6), k.cone(300, .7, 950, 1.6, "gold"))],
        ["王座號令", "Throne's Command", 22, 700, k.summon("pasana", 3)],
      ],
      amon_ra: [ // 最後的王：大地尖刺與日輪，越打越密
        ["大地尖刺", "Earth Spikes", 10, 700, under(.5, k.lanes(5, 118, 1400, 1300, .24), k.lanes(4, 125, 1300, 1450, .22))],
        ["日輪審判", "Sun Disc", 12, 700, under(.5, both(k.rings([150, 300, 450, 600], 1, 1800, 1.8), k.barrage(5, 74, 1200, .5, 240, 1.4, "holy")), k.rings([170, 340, 510], 1.2, 2000, 1.8))],
        ["石化凝視", "Petrifying Gaze", 11, 560, quicksand(5, 96, 1200, 190, 1.5, .6, 2)],
        ["王者威光", "Radiance of Kings", 13, 580, k.gap(520, 54, 1450, .25)],
        ["喚醒陪葬者", "Wake the Entombed", 22, 720, k.summon("c5_mummy", 4)],
      ],
      // ---- 次元裂縫・魔王甦醒 ----
      mutant_dragonoid: [
        ["扭曲龍息", "Warped Breath", 7, 400, k.cone(385, .5, 1150, 1.9, "dark")],
        ["裂翼俯衝", "Torn-wing Dive", 8, 560, k.repeat(2, .95, k.leap(112, 950, 1.7, "dark"))],
        ["甩尾", "Tail Whip", 6, 260, k.burst(225, 1150, 1.8)],
      ],
      morocc_incarnation_1: [ // 憤怒：連續衝撞，地上全是火
        ["怒火狂奔", "Furious Rampage", 8, 600, k.repeat(3, 1.05, k.charge(480, 92, 1050, 1.4, "fire", { trailFire: { secs: 3, mult: .3 } }))],
        ["怒濤連砸", "Wrathful Pounding", 7, 300, k.repeat(2, 1.2, k.burst(250, 1100, 1.7, "blaze"))],
        ["熾怒領域", "Burning Hatred", 11, 680, k.fire(6, 80, 1150, .25, 210, 1.4, 3)],
      ],
      satan_morocc: [ // 魔王的投影：什麼都會一點
        ["魔王之握", "Demon King's Grasp", 7, 340, k.cone(330, .9, 1100, 1.9, "dark")],
        ["撕開次元", "Rend Dimension", 12, 640, k.spokes(3, 620, 2, 1350, 1.7)],
        ["暗星墜落", "Falling Dark Stars", 11, 700, k.meteor()],
        ["裂縫魔物", "Riftspawn", 21, 700, k.summon("arclouze", 4)],
      ],
      morocc_incarnation_2: [ // 暗影：看不見牠在哪裡
        ["影中三斬", "Three Cuts from Shadow", 8, 700, k.repeat(3, .9, k.blink(110, 880, 1.4))],
        ["潛影", "Shadow Dive", 12, 700, k.burrow(3, 98, 850, 1.5)],
        ["暗幕缺口", "Gap in the Veil", 13, 560, k.gap(500, 56, 1450, .23)],
      ],
      morocc_incarnation_3: [ // 不死：吸取生命、叫出亡者
        ["噬魂", "Soul Drain", 13, 640, mend(.025, k.pillars(5, 90, 1150, .3, 220, .2))],
        ["死者之沼", "Mire of the Dead", 10, 680, quicksand(5, 88, 1150, 210, 1.2, .4, 2.5)],
        ["枯骨橫掃", "Withering Sweep", 6, 310, k.cone(300, .85, 1050, 1.8, "dark")],
        ["亡者歸來", "The Dead Return", 20, 700, k.summon("c5_mummy", 4)],
      ],
      wounded_morocc: twin([ // 殘破的肉身：笨重，但傷口會流出黑暗
        ["殘軀猛撞", "Broken Body Slam", 7, 580, k.charge(560, 110, 1250, 1.9, "dark", { darkTrail: { secs: 3, mult: .35 } })],
        ["魔血四濺", "Spilt Demon Blood", 9, 680, under(.5, k.fire(7, 80, 1100, .22, 230, 1.4, 3), k.fire(4, 80, 1150, .28, 190, 1.4, 2.5))],
        ["雙王共鳴", "Twin Resonance", 12, 760, resonance(k.barrage(8, 78, 1100, .2, 220, 1.5, "dark"))],
        ["傷口裂開", "Reopened Wound", 13, 560, k.rings([170, 340, 510], 1.1, 1900, 1.7)],
      ]),
      morocc_incarnation_true: twin([ // 真身：空間、隕星、引力，半血後連招不停
        ["次元斬", "Dimension Slash", 9, 700, under(.5, k.lanes(5, 118, 1400, 1250, .24), k.lanes(4, 125, 1300, 1400, .22))],
        ["真身幻步", "True Form Step", 8, 700, under(.5, k.repeat(3, .95, k.blink(125, 900, 1.6)), k.blink(155, 1100, 2.1))],
        ["深淵引力", "Abyssal Gravity", 14, 560, gravity(1.7, 560, 115, k.burst(245, 1800, 2.3, "dark"))],
        ["魔王隕星", "Demon King's Meteors", 11, 720, k.meteor()],
        ["雙王共鳴", "Twin Resonance", 12, 800, resonance(both(k.barrage(6, 78, 1100, .22, 210, 1.5, "dark"), k.burst(200, 1300, 1.8, "dark")))],
        ["末日降臨", "Doomsday", 17, 640, under(.5, then(1.6, k.gap(560, 56, 1400, .25), k.rings([170, 340, 510], 1, 1700, 1.8)), k.gap(520, 62, 1500, .23))],
      ]),
      // ---- 冰原長夜 ----
      c5f_tendrilion: [
        ["藤蔓突刺", "Vine Thrust", 9, 680, k.chain(4, 210, 82, 44, 1200, .2)],
        ["獅吼", "Lion's Roar", 7, 340, k.cone(330, .8, 1100, 1.8, "sound")],
        ["荊棘撲殺", "Bramble Pounce", 8, 500, k.repeat(2, 1, k.leap(108, 1000, 1.7))],
      ],
      c5f_cornus: [ // 聖獸：快，直線來回
        ["聖角連突", "Holy Horn Rush", 7, 620, k.repeat(3, 1, k.charge(520, 76, 1000, 1.4, "dust", { streak: true }))],
        ["雪夜聖光", "Light on the Snow", 9, 700, k.barrage(7, 74, 1150, .25, 210, 1.5, "holy")],
        ["淨化光環", "Purifying Halo", 13, 580, k.rings([150, 300, 450], 1.1, 1900, 1.7)],
      ],
      c5f_naga: [ // 長矛與鱗甲：打牠會被彈回來
        ["長矛連刺", "Spear Flurry", 6, 330, k.repeat(3, .42, k.cone(320, .32, 900, 1.2))],
        ["冰河噴流", "Glacial Jet", 8, 440, k.spray(430, .34, 1050, 1.7)],
        ["鏡鱗", "Mirror Scales", 17, 560, mirror(3.5, .4, .35)],
        ["盤尾絞殺", "Coiling Crush", 11, 340, gravity(1.2, 380, 120, k.burst(205, 1350, 2, "water"))],
      ],
      c5f_koshei: [ // 不死：死亡藏在針裡，血越少回得越多
        ["針中之死", "Death in the Needle", 13, 700, under(.5, mend(.05, k.pillars(6, 82, 1100, .25, 230, .2)), k.pillars(4, 82, 1150, .3, 200, .2))],
        ["霜骨寒風", "Frostbone Wind", 8, 640, k.spokes(4, 560, 2, 1350, 1.6)],
        ["冷血瞬身", "Cold-blooded Step", 9, 680, k.repeat(2, 1, k.blink(118, 950, 1.6))],
      ],
      c5f_hardrock_mammoth: [ // 冰原之王：衝撞、踏地、雪崩，硬石皮在低血時龜裂
        ["猛瑪衝鋒", "Mammoth Charge", 8, 640, under(.5, k.repeat(3, 1.1, k.charge(580, 118, 1100, 1.7, "dust", { streak: true })), k.charge(600, 118, 1300, 2.1, "dust", { streak: true }))],
        ["長鼻掃雪", "Trunk Sweep", 6, 330, k.cone(330, 1, 1050, 2, "slash")],
        ["冰原震裂", "Icefield Fracture", 13, 640, under(.5, both(k.rings([160, 320, 480, 640], 1, 1800, 1.8), k.barrage(5, 70, 1150, .5, 250, 1.4, "water")), k.rings([170, 340, 510], 1.2, 2000, 1.8))],
        ["長夜雪崩", "Long Night Avalanche", 11, 720, quicksand(7, 88, 1250, 260, 1.5, .4, 2)],
        ["硬石皮甲", "Hardrock Hide", 19, 600, mirror(4, .5, .3)],
        ["獸群呼喚", "Call of the Herd", 23, 720, k.summon("c5f_tatacho", 4)],
      ],
      // ---- 新春聚會 ----
      c5f_new_year_doll: [ // 放鞭炮拜年
        ["鞭炮連響", "Firecracker String", 8, 690, k.barrage(12, 52, 950, .12, 200, 1.1, "fire")],
        ["跳步拜年", "New Year Hop", 7, 520, k.repeat(4, .75, k.leap(78, 800, 1.2, "gold"))],
        ["紅包撒落", "Scattered Red Envelopes", 11, 660, k.rings([140, 280, 420], 1, 1800, 1.6)],
      ],
      c5f_rice_cake: [ // 又黏又彈
        ["搗年糕", "Rice Pounding", 7, 480, k.repeat(3, 1, k.leap(122, 1000, 1.6, "jelly"))],
        ["黏腳", "Sticky Floor", 10, 680, quicksand(6, 84, 1100, 210, 1, .5, 2.5)],
        ["熱氣騰騰", "Piping Hot", 8, 290, k.burst(245, 1250, 1.9, "holy")],
      ],
      c5f_mime_monkey: [ // 學其他頭目的招，每次都不一樣
        ["有樣學樣", "Monkey See", 7, 620, mimic(k.repeat(2, 1, k.charge(500, 86, 1050, 1.6)), k.repeat(3, .85, k.leap(92, 900, 1.4)), k.repeat(2, 1, k.blink(118, 950, 1.6)))],
        ["舞獅鼓點", "Lion Dance Beat", 11, 620, mimic(k.spokes(4, 580, 2, 1350, 1.6), k.rings([150, 300, 450], 1.1, 1900, 1.7), k.gap(480, 60, 1500, .22))],
        ["亂丟年貨", "Flying Groceries", 8, 700, mimic(k.barrage(8, 60, 1050, .18, 210, 1.3, "gold"), k.fire(5, 72, 1100, .26, 190, 1.3, 2.5))],
      ],
      c5f_leak: [ // 枯樹：定點控場
        ["枯根纏足", "Withered Roots", 10, 700, quicksand(5, 86, 1100, 200, 1.1, .55, 2)],
        ["落葉瘴", "Leaf-fall Miasma", 11, 680, k.poison(5, 80, 1150, .28, 200, 1.3, 5, .3)],
        ["橫枝掃地", "Branch Sweep", 6, 310, k.cone(300, 1, 1050, 1.8)],
        ["朽木光柱", "Rotwood Pillars", 14, 700, k.pillars(5, 88, 1150, .3, 220, .2)],
      ],
      c5f_lady_tanee: [ // 新春的主角：風與花，半血後盛開
        ["雷箭花雨", "Thunder Petals", 8, 720, under(.5, k.barrage(12, 74, 1100, .16, 250, 1.5, "thunder"), k.barrage(7, 74, 1150, .24, 210, 1.5, "thunder"))],
        ["芭蕉旋葉", "Whirling Fronds", 11, 660, under(.5, k.spokes(5, 640, 3, 1250, 1.8), k.spokes(4, 600, 2, 1400, 1.8))],
        ["春雷連鎖", "Spring Thunder", 13, 720, k.chain(5, 230, 88, 46, 1200, .24)],
        ["花香醉人", "Heady Fragrance", 12, 640, quicksand(6, 94, 1200, 220, 1.3, .5, 2.5)],
        ["盛開", "Full Bloom", 15, 560, under(.5, gravity(1.7, 540, 110, k.burst(250, 1800, 2.2, "holy")), k.burst(240, 1350, 2, "holy"))],
        ["呼喚塔嚕安", "Call Tamruan", 22, 720, k.summon("c5f_tamruan", 3)],
      ],
    };
  },
};
