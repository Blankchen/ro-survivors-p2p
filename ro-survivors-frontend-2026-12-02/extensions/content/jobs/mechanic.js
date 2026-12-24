// 機械工匠（鐵匠）：魔導機甲的火砲、噴火、屏障與自走砲台。
const near = (at, angle, distance) => ({ x: at.x + Math.cos(angle) * distance, y: at.y + Math.sin(angle) * distance });

export default {
  outfit: { hue: 14, saturation: 0.95, light: 0.98 },
  skills: {
    arms_cannon: {
      type: "aoe", tags: ["physical", "ranged", "area", "neutral"], ground: true, pick: "cluster", range: 340, radius: 125, count: 1,
      power: 0.6, color: 0xffc04a, sound: "gunfire",
      text: ["Fires a shell at the largest group. It detonates on landing: full damage at the centre, 65% at the edge. Extra shells seek other groups.",
        "朝敵人最密集處發射砲彈，落地爆炸：中心受到完整傷害，邊緣 65%。多出的砲彈會各自找別的目標。"],
      cast({ origin, point, radius, count, targets, repeat, after, area, beam, sheet, ring, impact, sparks, shake, sound, visualOnly }) {
        const others = targets(count, "cluster").slice(1).map(e => ({ x: e.x, y: e.y }));
        repeat(count, 0.24, i => {
          const at = others[i - 1] ?? point;
          beam(origin, at, 0xffd27a, 13, 240);
          sparks(near(origin, Math.atan2(at.y - origin.y, at.x - origin.x), 34), "tex_pok1", { n: 6, tint: 0xffe0a0, ms: 350, size: 0.4 });
          if (i) sound("gunfire");
          const land = () => {
            ring(at, radius, 0xffb347, 340);
            sheet("fx_blast", at, { scale: radius / 85 });
            impact(at, 24, 1.3);
            shake(0.14, 4);
            area(at, e => 1 - 0.35 * Math.min(1, Math.hypot(e.x - at.x, e.y - at.y) / radius), { knock: 130 });
          };
          if (visualOnly) land(); else after(0.16, land);
        });
      },
    },
    cold_slower: {
      type: "control", tags: ["physical", "ranged", "area", "water"], ground: true, pick: "cluster", range: 320, radius: 150, duration: 4,
      damage: 21, power: 1, color: 0x86dcff, sound: "ef_frostdiver",
      text: ["A freezing shell: regular enemies are frozen solid for 1.2 s, then the frosted ground slows and hurts everyone on it for 4 s.",
        "冷凍彈炸開時把一般敵人凍結 1.2 秒，之後 4 秒內結霜的地面持續造成傷害並緩速。"],
      cast({ origin, point, radius, duration, area, field, beam, ring, str, sheet, sparks }) {
        beam(origin, point, 0xbdf0ff, 9, 220);
        ring(point, radius, 0x9fe6ff, 420);
        for (let k = 0; k < 6; k++) sheet("fx_icemine", near(point, k * 1.047, radius * 0.58), { scale: 0.9 });
        str("str_freeze", point, 1.1);
        sparks(point, "tex_pok1", { n: 14, tint: 0xc8f4ff, size: 0.45, ms: 900 });
        area(point, 1, { freeze: 1.2, slow: 2 });
        field(point, Math.max(1, Math.round(duration)), 1, 0.45, { slow: 1.4 });
      },
    },
    flame_launcher: {
      type: "aoe", tags: ["physical", "ranged", "area", "fire"], pick: "nearest", range: 215, radius: 235, count: 4,
      damage: 24, power: 1.4, color: 0xff6a22, sound: "ef_firewall",
      text: ["Holds the nozzle open: four bursts of flame sweep a cone in front of you and leave enemies burning.",
        "持續噴射火焰，四段火舌來回掃過前方扇形範圍，被燒到的敵人會持續灼傷。"],
      cast({ game, origin, point, radius, count, mod, cone, repeat, sheet, sparks, beam, visualOnly }) {
        repeat(count, 0.17, i => {
          const from = visualOnly ? origin : { x: game.player.x, y: game.player.y };
          const angle = Math.atan2(point.y - origin.y, point.x - origin.x) + (i % 2 ? 0.16 : -0.16);
          for (const r of [0.3, 0.6, 0.9]) sheet("fx_fireball", near(from, angle + (r - 0.6) * 0.4, radius * r), { scale: 1.1 + r * 1.4, ms: 320 });
          beam(from, near(from, angle, radius), 0xff7a26, 26, 260);
          sparks(near(from, angle, radius * 0.6), "tex_pok1", { n: 7, tint: 0xff9a3c, size: 0.6, ms: 520 });
          cone(near(origin, angle, 100), radius, 62, 1, { bleed: 0.15 + (mod.hit.bleed ?? 0) });
        });
      },
    },
    neutral_barrier: {
      type: "buff", tags: ["buff", "physical", "neutral"], self: true, range: 340, radius: 135, duration: 11,
      color: 0x7fe3ff, sound: "ef_shieldpress",
      text: ["Raises a force field for 11 s: 18% less damage taken, +2 armor and +8% damage. It pulses every 1.5 s, shoving enemies away, and shares its repair with allies.",
        "張開力場 11 秒：受到傷害 −18%、護甲 +2、傷害 +8%。力場每 1.5 秒震開貼近的敵人，並替隊友持續修復。"],
      cast({ game, origin, radius, duration, buff, around, status, repeat, ring, str, sparks }) {
        str("str_guardstance", origin, 1.1);
        sparks(origin, "tex_grid", { n: 12, tint: 0x8fe8ff, size: 0.6, ms: 900 });
        buff({ reduction: 0.18, armor: 2, damage: 0.08 });
        buff({ regen: game.stats.maxHp * 0.008 }, { party: true });
        repeat(Math.max(1, Math.floor(duration / 1.5)), 1.5, i => {
          const at = i ? { x: game.player.x, y: game.player.y } : origin;
          ring(at, radius, 0x7fe3ff, 460);
          for (const e of around(at, radius)) status(e, { knock: 90, slow: 0.5, fromX: at.x, fromY: at.y });
        });
      },
    },
    silver_sniper: {
      type: "single", tags: ["physical", "ranged", "single", "neutral"], self: true, range: 430, count: 1, duration: 12,
      damage: 60, power: 0.28, color: 0xdfe8ff, sound: "ef_trapon",
      text: ["Deploys an automatic sniper turret for 12 s. It shoots the toughest enemy in sight every second.",
        "部署自走砲台 12 秒，每秒狙擊視線內最強的敵人。攻擊次數增加時會多放幾座。"],
      cast({ origin, count, turret, decal, hit, beam, impact, sound, sparks }) {
        for (let k = 0; k < count; k++) {
          const at = near(origin, k * Math.PI * 2 / count + 0.5, 58);
          decal({ kind: "circle", x: at.x, y: at.y, r: 34 }, 1.2, 0xbfd4ff);
          sparks(at, "tex_pok1", { n: 6, tint: 0xdfe8ff, size: 0.35 });
          turret(at, { every: 1, pick: "strongest", sprite: "cruiser", scale: 0.95, shoot(enemy) {
            beam(at, enemy, 0xe6eeff, 5, 200);
            impact(enemy, 30, 0.9);
            sound("gunfire");
            hit(enemy, 1, {}, at);
          } });
        }
      },
    },
    vulcan_arm: {
      type: "single", tags: ["physical", "ranged", "single", "neutral"], pick: "nearest", range: 330, count: 3, countCards: 2,
      power: 0.7, color: 0xffe27a, sound: "gs_rapidshower",
      text: ["A rotary cannon burst at the nearest enemy. Bullets punch through and hit one more enemy behind it for 60%.",
        "機關砲朝最近的敵人連射，子彈會貫穿，並打中後方另一名敵人造成 60% 傷害。"],
      cast({ origin, enemy, point, count, repeat, targets, around, hit, beam, impact }) {
        const angle = Math.atan2(point.y - origin.y, point.x - origin.x);
        repeat(count, 0.07, i => {
          const first = enemy && !enemy.dead ? enemy : targets(1)[0], at = first ? { x: first.x, y: first.y } : point;
          const muzzle = near(origin, angle + Math.PI / 2, i % 2 ? 9 : -9);
          beam(muzzle, near(at, angle, 90), 0xffe27a, 5, 130);
          impact(at, 26 + i % 3 * 8, 0.6);
          if (!first) return;
          const behind = around(near(at, angle, 70), 80).find(e => e !== first);
          hit(first);
          if (behind) hit(behind, 0.6);
        });
      },
    },
  },
  talents: [
    {
      p0: "魔導機甲執照", p1: "砲術", p2: "射控系統", p3: "穿甲彈殼", p4: "爆破裝甲", p5: "主框架強化", p6: "散熱系統", p7: "紅外線掃描", p8: "齒輪裝甲",
      s1a1: "雙管砲", s1a2: "快速裝填", s1a3: "震撼彈", s1a4: "大口徑爆破", s1af: "二連砲擊",
      s1b1: "重型砲彈", s1b2: "砲手之眼", s1b3: "目標標定", s1b4: "砲管冷卻", s1bf: "巨神砲",
      s2a1: "廣域冰凍", s2a2: "冷卻液泵", s2a3: "脆化寒霜", s2a4: "冰霜標記", s2af: "冷凍機超載",
      s2b1: "持久低溫", s2b2: "寒霜彈頭", s2b3: "低溫引擎", s2b4: "極寒領域", s2bf: "冷流疾走",
    },
    {
      p0: "懸浮噴射", p1: "匿蹤塗裝", p2: "磁場護罩", p3: "緊急冷卻", p4: "維修套件", p5: "打樁機", p6: "自我修復", p7: "加厚裝甲", p8: "加速齒輪",
      s1a1: "第二噴嘴", s1a2: "燃料閥", s1a3: "凝固燃油", s1a4: "加長噴管", s1af: "焦土",
      s1b1: "高溫燃料", s1b2: "灼熱烈焰", s1b3: "熱能標記", s1b4: "壓力閥", s1bf: "煉獄噴射器",
      s2a1: "屏障電池", s2a2: "屏障線圈", s2a3: "屏障步伐", s2a4: "屏障之怒", s2af: "無盡屏障",
      s2b1: "護盾衝鋒齒輪", s2b2: "護盾專注", s2b3: "屏障節奏", s2b4: "懸浮加速", s2bf: "屏障重啟",
    },
    {
      p0: "機械研究", p1: "分析儀", p2: "型態變換", p3: "火箭飛拳", p4: "拆解術", p5: "魔力誘餌", p6: "彈鏈", p7: "側滑", p8: "砲台裝甲",
      s1a1: "第二座砲台", s1a2: "快速部署", s1a3: "牽制彈", s1a4: "暈眩彈", s1af: "自動重新部署",
      s1b1: "純銀彈", s1b2: "狙擊鏡", s1b3: "雷射瞄準", s1b4: "砲台保養", s1bf: "白銀風暴",
      s2a1: "追加砲管", s2a2: "加速旋轉", s2a3: "空尖彈", s2a4: "壓制射擊", s2af: "跳彈",
      s2b1: "鎢鋼彈芯", s2b2: "弱點射擊", s2b3: "曳光彈", s2b4: "穩定砲管", s2bf: "致命一擊",
    },
  ],
};
