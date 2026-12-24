// 盧恩騎士（騎士）：盧恩符文、龍息與連刺。
export default {
  outfit: { hue: 208, saturation: 0.9, light: 1.02 },
  skills: {
    ignition_break: {
      type: "aoe", tags: ["physical", "melee", "area", "fire"], self: true, range: 190, radius: 195, count: 1,
      power: 0.65, color: 0xff7a32, sound: "ef_magnumbreak",
      text: ["Slams a rune into the ground: a wide fire blast around you that throws enemies back. Extra hits blast again.",
        "把符文砸進地面，以自己為中心炸開大範圍火焰並擊退敵人。攻擊次數增加時會連續引爆。"],
      cast({ origin, radius, count, area, repeat, ring, str, sparks, shake, visualOnly, game }) {
        repeat(count, 0.28, i => {
          const at = visualOnly ? origin : { x: game.player.x, y: game.player.y };
          ring(at, radius, 0xff8a3c, 420);
          for (let k = 0; k < 6; k++) str(`str_firehit${1 + k % 3}`, { x: at.x + Math.cos(k * 1.047) * radius * 0.55, y: at.y + Math.sin(k * 1.047) * radius * 0.55 }, 1.1);
          sparks(at, "tex_pok1", { n: 14, tint: 0xffa04a, size: 0.55 });
          shake(0.16, 4);
          // 追加的爆炸威力較低，次數天賦才不會變成單純的倍率。
          area(at, i ? 0.55 : 1, { knock: 170 });
        });
      },
    },
    giant_growth: {
      type: "buff", tags: ["buff", "physical", "neutral"], self: true, range: 320, duration: 10,
      color: 0x8fd3ff, sound: "ef_endure",
      text: ["Crushes a runestone: +15% damage and 10% less damage taken for 10 s.", "捏碎符文石，10 秒內傷害 +15%、受到傷害 −10%。"],
      cast({ origin, buff, ring, str, sparks }) {
        ring(origin, 95, 0x8fd3ff, 520);
        str("str_concentration", origin, 1);
        sparks(origin, "tex_alpha_center", { n: 12, tint: 0x9fe0ff, ms: 900 });
        buff({ damage: 0.15, reduction: 0.1 });
      },
    },
    dragon_breath: {
      type: "aoe", tags: ["physical", "melee", "area", "fire"], pick: "cluster", range: 270, radius: 285,
      damage: 74, power: 1.6, color: 0xff5a26, sound: "ef_fireball",
      text: ["Breathes a cone of fire at the largest group. The healthier you are, the hotter it burns, up to +30% at full HP.",
        "朝敵人最密集的方向噴出扇形火焰。自己的 HP 越滿威力越高，滿血時 +30%。"],
      cast({ game, point, origin, radius, cone, fan, str, sparks }) {
        const vigor = 1 + 0.3 * Math.min(1, game.hp / game.stats.maxHp);
        const angle = cone(point, radius, 80, vigor);
        fan(angle, radius, 80, 0xff5a26);
        // 越遠火焰越大、越散，看起來才像從口中噴出。
        for (let step = 1; step <= 4; step++) for (let k = 0; k < step; k++) {
          const a = angle + (k - (step - 1) / 2) * 0.36, r = radius * step * 0.23;
          str(`str_firehit${1 + (step + k) % 3}`, { x: origin.x + Math.cos(a) * r, y: origin.y + Math.sin(a) * r }, 0.45 + step * 0.17);
        }
        sparks({ x: origin.x + Math.cos(angle) * radius * 0.6, y: origin.y + Math.sin(angle) * radius * 0.6 }, "tex_pok1", { n: 12, tint: 0xff8a3c, size: 0.6 });
      },
    },
    dragon_howling: {
      type: "control", tags: ["physical", "melee", "area", "neutral"], self: true, range: 215, radius: 230,
      color: 0xc9a2ff, sound: "baphomet_breath",
      text: ["A dragon's roar throws nearby enemies back, freezes regular ones in fear for 1 s and cuts their damage by 20% for 5 s.",
        "以龍的咆哮震開周圍敵人，一般敵人嚇得動彈不得 1 秒，5 秒內造成的傷害 −20%。"],
      cast({ origin, radius, area, ring, sparks, mod, shake }) {
        for (const [k, color] of [0xc9a2ff, 0xffffff, 0x9f6cff].entries()) ring(origin, radius * (1 - k * 0.22), color, 380 + k * 120);
        sparks(origin, "tex_alpha_center", { n: 14, tint: 0xc9a2ff, ms: 700, size: 0.5 });
        shake(0.2, 4);
        area(origin, 1, { stun: 1, stunChance: 1, weaken: Math.max(0.2, mod.hit.weaken ?? 0), weakenTime: 5, knock: 200 });
      },
    },
    hundred_spear: {
      type: "single", tags: ["physical", "melee", "single", "burst", "neutral"], pick: "strongest", range: 300, radius: 95, count: 5, swing: true,
      damage: 17, power: 0.78, color: 0xffe08a, sound: "ef_bash",
      text: ["Five lightning-fast thrusts at the strongest enemy in reach. Every thrust also deals half damage to enemies beside it.",
        "對範圍內最強的敵人瞬間連刺五槍，每一槍都波及旁邊的敵人，造成一半傷害。"],
      cast({ enemy, point, origin, count, radius, hit, area, repeat, beam, impact, sound, visualOnly }) {
        repeat(count, 0.09, i => {
          const at = visualOnly || !enemy || enemy.dead ? point : { x: enemy.x, y: enemy.y };
          beam({ x: origin.x, y: origin.y + (i % 3 - 1) * 16 }, at, 0xffe08a, 9, 200);
          impact(at, 30, 0.8);
          if (i) sound("hit_sword");
          area(at, e => e === enemy ? 1 : 0.5, { knock: 20 });
          if (enemy && !enemy.dead && Math.hypot(enemy.x - at.x, enemy.y - at.y) > radius) hit(enemy);
        });
      },
    },
    wind_cutter: {
      type: "aoe", tags: ["physical", "melee", "area", "wind"], self: true, range: 150, radius: 160, count: 1, swing: true,
      power: 0.34, color: 0x8effc4, sound: "sonicblow",
      text: ["Spins once with a wind-wrapped weapon, cutting everyone around you.", "揮舞纏繞著風的武器旋轉一圈，砍中身邊所有敵人。"],
      cast({ game, origin, radius, count, area, repeat, slash, str, random, visualOnly }) {
        repeat(count, 0.22, i => {
          const at = visualOnly ? origin : { x: game.player.x, y: game.player.y }, angle = random() * Math.PI * 2;
          slash(at, radius, angle, 0x8effc4, Math.PI * 2.2, 380);
          slash(at, radius * 0.66, angle + Math.PI, 0xd8ffee, Math.PI * 2, 320);
          for (let k = 0; k < 3; k++) str(`str_windhit${k + 1}`, { x: at.x + Math.cos(angle + k * 2.1) * radius * 0.6, y: at.y + Math.sin(angle + k * 2.1) * radius * 0.6 }, 0.8);
          area(at, i ? 0.6 : 1);
        });
      },
    },
  },
  talents: [
    {
      p0: "符文解讀", p1: "石膚符文", p2: "活力符文", p3: "符文利刃", p4: "符文狂怒", p5: "千年盾", p6: "清新符文", p7: "豐饒符文", p8: "符文延伸",
      s1a1: "雙重引爆", s1a2: "速燃引信", s1a3: "灼熱符文", s1a4: "爆風擴散", s1af: "符文煉獄",
      s1b1: "符文蓄能", s1b2: "過載爆擊", s1b3: "灼燒印記", s1b4: "穩定符文", s1bf: "超載爆破",
      s2a1: "持久成長", s2a2: "嶄新符文", s2a3: "巨人步伐", s2a4: "泰坦之力", s2af: "泰坦之軀",
      s2b1: "鬥志湧現", s2b2: "敏銳鬥志", s2b3: "符文韻律", s2b4: "鬥志疾行", s2bf: "符文充能",
    },
    {
      p0: "龍鱗", p1: "龍血", p2: "馴龍術", p3: "龍眼", p4: "龍牙", p5: "飛龍之翼", p6: "龍之心", p7: "龍之靈氣", p8: "龍之脾氣",
      s1a1: "寬廣龍息", s1a2: "急促龍息", s1a3: "焦灼龍息", s1a4: "延燒烈焰", s1af: "龍焰焦土",
      s1b1: "巨龍之肺", s1b2: "龍息爆擊", s1b3: "龍之印記", s1b4: "穩定火焰", s1bf: "龍炎煉獄",
      s2a1: "遠揚咆哮", s2a2: "急促咆哮", s2a3: "龍之恐懼", s2a4: "獵物之吼", s2af: "無盡咆哮",
      s2b1: "轟鳴咆哮", s2b2: "震懾咆哮", s2b3: "力量之吼", s2b4: "巨大咆哮", s2bf: "龍之狂怒",
    },
    {
      p0: "槍兵專注", p1: "槍兵之力", p2: "長槍延伸", p3: "鋼鐵意志", p4: "騎士活力", p5: "突刺節奏", p6: "巨人獵手", p7: "雙重突刺", p8: "戰鬥步法",
      s1a1: "追加突刺", s1a2: "迅捷突刺", s1a3: "撕裂突刺", s1a4: "震懾突刺", s1af: "槍影彈射",
      s1b1: "盧恩槍技", s1b2: "要害突刺", s1b3: "槍傷", s1b4: "沉著長槍", s1bf: "千槍刺",
      s2a1: "追加旋風", s2a2: "疾風", s2a3: "風之牽引", s2a4: "寬廣疾風", s2af: "吸血疾風",
      s2b1: "銳風", s2b2: "風之爆擊", s2b3: "斬風印記", s2b4: "穩定疾風", s2bf: "暴風之刃",
    },
  ],
};
