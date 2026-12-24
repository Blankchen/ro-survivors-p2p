// 皇家禁衛隊（十字軍）：加農矛直線貫穿、盾壓重擊、威望光環、大地與神聖的範圍攻擊。
const turn = (from, to, degrees) => {
  const a = Math.atan2(to.y - from.y, to.x - from.x) + degrees * Math.PI / 180, d = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  return { x: from.x + Math.cos(a) * d, y: from.y + Math.sin(a) * d };
};
const here = game => ({ x: game.player.x, y: game.player.y });

export default {
  outfit: { hue: 46, saturation: 0.95, light: 1.05 },
  skills: {
    cannon_spear: {
      type: "aoe", tags: ["physical", "melee", "projectile", "pierce", "neutral"], range: 360, length: 400, width: 88, count: 1, swing: true,
      power: 0.7, color: 0xffd36b, sound: "spear_boomerang",
      text: ["Fires a blast from the lance that pierces everyone in a line. Pierce chance becomes a chance for +50% damage. Extra hits fan out to the sides.",
        "從長矛射出砲擊，貫穿直線上的所有敵人。貫穿率會變成傷害 +50% 的機率；攻擊次數增加時向左右散射。"],
      cast({ game, point, origin, count, skill, line, repeat, beam, impact, str, sparks, shake, random }) {
        repeat(count, 0.12, i => {
          const aim = turn(origin, point, i ? (i % 2 ? 1 : -1) * 13 * Math.ceil(i / 2) : 0);
          const angle = line(aim, skill.length, undefined, () => (i ? 0.55 : 1) * (random() < game.stats.pierceChance ? 1.5 : 1), { knock: 60 });
          const spot = k => ({ x: origin.x + Math.cos(angle) * skill.length * k, y: origin.y + Math.sin(angle) * skill.length * k });
          beam(origin, spot(1), 0xffd36b, 24, 380);
          beam(origin, spot(0.9), 0xffffff, 9, 240);
          for (const k of [0.35, 0.65, 0.95]) impact(spot(k), 34, 0.8);
          str("str_firehit1", spot(0.14), 0.9);
          if (!i) { sparks(spot(0.2), "tex_pok1", { n: 10, tint: 0xffc46b, size: 0.6 }); shake(0.12, 3); }
        });
      },
    },
    inspiration: {
      type: "buff", tags: ["buff", "physical", "neutral"], self: true, range: 330, duration: 12,
      color: 0xffb84a, sound: "ef_angelus",
      text: ["Raises the banner for 12 s: +15% damage, +6% critical chance and +8% haste, and shakes off slow and silence. Nearby allies share the haste.",
        "高舉戰旗 12 秒：傷害 +15%、暴擊率 +6%、冷卻加速 +8%，並解除自己的緩速與沉默。附近隊友也得到冷卻加速。"],
      cast({ game, origin, buff, ring, str, sparks, visualOnly }) {
        ring(origin, 130, 0xffb84a, 620);
        ring(origin, 70, 0xfff0b0, 420);
        str("str_angelus", origin, 1);
        sparks(origin, "tex_ring_yellow", { n: 8, tint: 0xffd98a, ms: 1000, size: 0.9 });
        if (!visualOnly) for (const curse of ["slow", "silence"]) game.clearBuff(curse);
        buff({ damage: 0.15, crit: 0.06 });
        buff({ haste: 8 }, { party: true });
      },
    },
    shield_press: {
      type: "single", tags: ["physical", "melee", "single", "neutral"], pick: "strongest", range: 165, count: 1, swing: true,
      power: 0.4, color: 0xdfe8ff, sound: "ef_shieldpress",
      text: ["Crushes the strongest enemy in reach with the shield, stunning regular ones for 1.2 s. A worn shield adds 25% damage. Extra hits press again.",
        "用盾牌重壓範圍內最強的敵人，一般敵人暈眩 1.2 秒。裝備盾牌時傷害 +25%；攻擊次數增加時會連續重壓。"],
      cast({ game, enemy, point, count, hit, repeat, impact, ring, slash, str, shake, sound, visualOnly }) {
        const force = game.loadout?.shield ? 1.25 : 1;
        repeat(count, 0.32, i => {
          const at = visualOnly || !enemy ? point : { x: enemy.x, y: enemy.y };
          slash(at, 58, -Math.PI / 2, 0xdfe8ff, Math.PI * 1.1, 260);
          ring(at, 66, 0xffffff, 260);
          str("str_guardstance", at, 0.8);
          impact(at, 36, 1.5);
          if (i) sound("ef_shieldpress");
          shake(0.14, 4);
          hit(enemy, force * (i ? 0.5 : 1), { stun: 1.2, stunChance: 1, knock: 40 });
        });
      },
    },
    prestige: {
      type: "buff", tags: ["buff", "physical", "neutral"], self: true, range: 260, radius: 200, duration: 10,
      color: 0xbfd4ff, sound: "ef_endure",
      text: ["Royal presence for 10 s: 15% less damage taken and +8% flee. Every second, nearby enemies are cowed and deal 15% less damage.",
        "展現皇家威儀 10 秒：受到傷害 −15%、閃避 +8%。每秒震懾周圍敵人，使其造成的傷害 −15%。"],
      cast({ game, origin, radius, duration, mod, buff, around, status, repeat, ring, str, sparks, visualOnly }) {
        str("str_guardstance", origin, 1.3);
        sparks(origin, "tex_ring_white", { n: 8, tint: 0xbfd4ff, ms: 900, size: 0.9 });
        buff({ reduction: 0.15, flee: 0.08 });
        repeat(Math.max(1, Math.round(duration)), 1, () => {
          const at = visualOnly ? origin : here(game);
          ring(at, radius, 0xbfd4ff, 700);
          if (!visualOnly) for (const e of around(at)) status(e, { weaken: 0.15 * (1 + mod.dmg * 0.5), weakenTime: 1.5 });
        });
      },
    },
    earth_drive: {
      type: "aoe", tags: ["physical", "melee", "area", "aura", "earth"], self: true, range: 200, radius: 215, count: 3, swing: true,
      power: 0.45, color: 0xc89a5a, sound: "hammerfall",
      text: ["Drives the shield into the ground; three quakes roll outward, each wider than the last. Enemies close to you are hit by all of them.",
        "把盾牌砸進地面，三道地震由內向外擴散，一道比一道寬。貼近你的敵人會被每一道震到。"],
      cast({ origin, radius, count, area, repeat, ring, str, sparks, shake }) {
        repeat(count, 0.2, i => {
          const size = radius * (0.5 + 0.5 * (i + 1) / count);
          ring(origin, size, i % 2 ? 0xffd08a : 0xc89a5a, 380);
          for (let k = 0; k < 6; k++) {
            const a = k * Math.PI / 3 + i * 0.5, at = { x: origin.x + Math.cos(a) * size * 0.8, y: origin.y + Math.sin(a) * size * 0.8 };
            if (k % 2) str("str_dust", at, 0.9); else sparks(at, "tex_stone", { n: 4, tint: 0xffffff, ms: 480, size: 0.9 });
          }
          shake(0.14, 4);
          area(origin, 1, { knock: 35 }, size);
        });
      },
    },
    genesis_ray: {
      type: "aoe", tags: ["physical", "melee", "area", "ground", "holy"], pick: "cluster", ground: true, range: 330, radius: 175, count: 4,
      power: 0.95, color: 0xfff2a8, sound: "ef_signum",
      text: ["Calls holy rays onto a group. Each ray seeks an enemy in the area and burns those beside it for half damage; the last one covers the whole area.",
        "召喚聖光落在敵群中。每道光柱會追著範圍內的敵人落下，波及的敵人受到一半傷害，最後一道籠罩整個範圍。"],
      cast({ point, radius, count, area, around, repeat, beam, ring, decal, str, sparks, random, sound }) {
        decal({ kind: "circle", ...point, r: radius }, count * 0.2 + 0.4);
        repeat(count, 0.2, i => {
          const last = i === count - 1, near = around(point), prey = near[Math.floor(random() * near.length)];
          const at = last || !prey ? point : { x: prey.x, y: prey.y }, size = last ? radius : radius * 0.62;
          beam({ x: at.x, y: at.y - 420 }, at, 0xfff2a8, last ? 46 : 22, 420);
          ring(at, size, 0xfff7cf, 340);
          str(last ? "str_cross" : "str_holyhit", at, last ? 1.4 : 1);
          if (last) sparks(at, "tex_pok3", { n: 12, tint: 0xfff2a8, size: 0.5 });
          if (i) sound("ef_ruwach");
          area(at, e => last ? 0.8 : e === prey ? 1 : 0.5, {}, size);
        }, 0.05);
      },
    },
  },
  talents: [
    {
      p0: "先鋒之力", p1: "握槍心得", p2: "長槍射程", p3: "先鋒之眼", p4: "聖槍", p5: "結陣", p6: "怒氣爆發", p7: "近衛步伐", p8: "先鋒活力",
      s1a1: "散射矛光", s1a2: "矛砲裝填", s1a3: "震盪矛擊", s1a4: "寬幅矛擊", s1af: "雙重矛砲",
      s1b1: "矛術精通", s1b2: "矛砲爆擊", s1b3: "破甲印記", s1b4: "凝神持矛", s1bf: "加農爆破",
      s2a1: "長懸戰旗", s2a2: "嘹亮戰歌", s2a3: "近衛行軍", s2a4: "戰爭旗幟", s2af: "不朽戰旗",
      s2b1: "力量讚歌", s2b2: "專注讚歌", s2b3: "讚歌節拍", s2b4: "疾行讚歌", s2bf: "再唱讚歌",
    },
    {
      p0: "盾牆", p1: "守備架式", p2: "盾之咒文", p3: "虔誠", p4: "反射防護", p5: "皇家活力", p6: "皇家踐踏", p7: "防禦反應", p8: "王之近衛",
      s1a1: "再度盾壓", s1a2: "迅捷盾壓", s1a3: "削弱盾壓", s1a4: "銳利盾緣", s1af: "盾牌彈射",
      s1b1: "塔盾", s1b2: "盾壓爆擊", s1b3: "盾印", s1b4: "穩固持盾", s1bf: "撼地盾壓",
      s2a1: "長久威望", s2a2: "重振威望", s2a3: "皇家行軍", s2a4: "皇家威力", s2af: "永恆威望",
      s2b1: "力量恩典", s2b2: "專注恩典", s2b3: "恩典韻律", s2b4: "恩典步伐", s2bf: "皇家敕令",
    },
    {
      p0: "創世光輝", p1: "神聖之盾", p2: "月光斬", p3: "大地守護", p4: "聖歌", p5: "光輝延伸", p6: "神聖活力", p7: "超越極限", p8: "神聖步法",
      s1a1: "追加地震", s1a2: "急速地震", s1a3: "地面塌陷", s1a4: "寬廣地震", s1af: "地裂線",
      s1b1: "大地之力", s1b2: "震暈地震", s1b3: "龜裂大地", s1b4: "沉穩地震", s1bf: "地殼衝擊",
      s2a1: "追加光柱", s2a2: "急速光柱", s2a3: "炫目聖光", s2a4: "寬廣光柱", s2af: "雙重創世",
      s2b1: "神聖之力", s2b2: "神聖爆擊", s2b3: "審判印記", s2b4: "堅定祈禱", s2bf: "創世審判",
    },
  ],
};
