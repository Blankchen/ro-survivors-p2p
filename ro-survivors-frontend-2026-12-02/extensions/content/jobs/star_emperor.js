// 拳皇（拳聖）：太陽、星辰與重力的踢技。
const near = (at, angle, distance) => ({ x: at.x + Math.cos(angle) * distance, y: at.y + Math.sin(angle) * distance });
// 閃光踢留下的星印：敵人 → 到期時間。新星爆炸會引爆它。
const seals = new WeakMap();
const sealed = (game, enemy) => (seals.get(enemy) ?? 0) > game.time;

export default {
  outfit: { hue: 268, saturation: 0.95, light: 0.98 },
  skills: {
    prominence_kick: {
      type: "aoe", tags: ["physical", "melee", "area", "fire"], pick: "cluster", range: 170, radius: 130, count: 1, swing: true,
      power: 1.25, color: 0xff8f2e, sound: "hit_fist3",
      text: ["A blazing kick at close range. Enemies beside the target take 25%, then a solar flare erupts around it for another 50% (15% to the rest).",
        "近身踢出灼熱的一腳，旁邊的敵人受到 25% 傷害；0.25 秒後目標身上噴出日珥，再造成 50% 傷害（旁邊 15%）。"],
      cast({ game, enemy, point, origin, radius, count, repeat, after, area, slash, ring, sheet, impact, sparks, sound, shake, visualOnly }) {
        repeat(count, 0.36, i => {
          const at = !visualOnly && enemy && !enemy.dead ? { x: enemy.x, y: enemy.y } : point;
          const from = visualOnly ? origin : { x: game.player.x, y: game.player.y };
          slash(from, 95, Math.atan2(at.y - from.y, at.x - from.x), 0xffb347, Math.PI * 1.1, 260);
          impact(at, 34, 1.2);
          if (i) sound("hit_fist4");
          area(at, e => (e === enemy ? 1 : 0.25) * (i ? 0.6 : 1), { knock: 60 });
          const flare = () => {
            ring(at, radius, 0xff8f2e, 380);
            for (let k = 0; k < 5; k++) sheet("fx_firepillar", near(at, k * 1.257 + i, radius * 0.6), { scale: 0.75, ms: 520 });
            sparks(at, "tex_pok1", { n: 12, tint: 0xffc060, size: 0.55 });
            sound("ef_firehit");
            shake(0.1, 3);
            area(at, e => (e === enemy ? 0.5 : 0.15) * (i ? 0.6 : 1));
          };
          if (visualOnly) flare(); else after(0.25, flare);
        });
      },
    },
    universe_stance: {
      type: "buff", tags: ["buff", "physical", "neutral"], self: true, range: 340, duration: 15,
      color: 0xb89bff, sound: "monk_fury",
      text: ["Sun, moon and star together for 15 s: +12% damage, +5% critical chance, 6% less damage taken and 8% haste. Allies share the haste.",
        "太陽、月亮、星星同時加護 15 秒：傷害 +12%、暴擊率 +5%、受到傷害 −6%、冷卻加速 +8%，加速會分享給隊友。"],
      cast({ origin, buff, ring, str, sparks }) {
        ring(origin, 110, 0xffb347, 420);
        ring(origin, 85, 0x9fd0ff, 540);
        ring(origin, 60, 0xe0b8ff, 660);
        str("str_concentration", origin, 1.2);
        for (const [k, [texture, tint]] of [["tex_ring_yellow", 0xffc860], ["tex_ring_blue", 0x9fd0ff], ["tex_ring_white", 0xe8c8ff]].entries())
          sparks(near(origin, k * 2.094, 46), texture, { n: 5, tint, size: 0.55, ms: 1000 });
        buff({ damage: 0.12, crit: 0.05, reduction: 0.06 });
        buff({ haste: 8 }, { party: true });
      },
    },
    star_emperor_advent: {
      type: "aoe", tags: ["physical", "ranged", "area", "neutral"], ground: true, pick: "cluster", range: 330, radius: 165, count: 4,
      power: 2, color: 0xffe37a, sound: "ef_beginspell",
      text: ["Four stars home in on the toughest enemy in the area, then the Star Emperor lands on it for double damage. Others take 20%, and regular enemies are stunned for 1 s.",
        "四顆星星接連砸向範圍內最強的敵人，最後星帝降臨，造成雙倍傷害。其他敵人受到 20%，一般敵人暈眩 1 秒。"],
      cast({ point, radius, count, repeat, after, area, around, random, decal, str, sheet, ring, impact, sparks, sound, shake, visualOnly }) {
        const chief = visualOnly ? null : around(point).sort((a, b) => b.maxHp - a.maxHp)[0], share = e => e === chief ? 1 : 0.2;
        const spin = random() * Math.PI * 2, end = visualOnly ? 0 : count * 0.16 + 0.22;
        decal({ kind: "circle", ...point, r: radius }, end + 0.4);
        repeat(count, 0.16, i => {
          const at = near(point, spin + i * 2.4, radius * 0.38);
          str(`str_meteor${1 + i % 4}`, at, 0.75);
          impact(at, 20, 0.9);
          sparks(at, "tex_pok1", { n: 6, tint: 0xffe89a, size: 0.45, ms: 500 });
          area(point, share);
        });
        const advent = () => {
          ring(point, radius, 0xffe37a, 460);
          str("str_holyhit", point, 1.7);
          sheet("fx_blast", point, { scale: radius / 90, tint: 0xffe9a0 });
          sound("meteor");
          shake(0.2, 5);
          area(point, e => 2 * share(e), { stun: 1, stunChance: 1 });
        };
        if (visualOnly) advent(); else after(end, advent);
      },
    },
    gravity_control: {
      type: "control", tags: ["physical", "ranged", "area", "neutral"], ground: true, pick: "cluster", range: 330, radius: 185,
      damage: 50, power: 1, color: 0x8f7bff, sound: "ef_portal",
      text: ["Bends gravity: enemies are dragged to one point for 0.75 s, then slammed into the ground, slowed and dealing 12% less damage for 4 s. The toughest one is crushed for triple damage.",
        "扭曲重力，0.75 秒內把敵人拉向同一點，再重重摔下。之後緩速，4 秒內造成的傷害 −12%。其中最強的一名承受三倍傷害。"],
      cast({ point, radius, mod, repeat, after, around, status, area, decal, ring, str, sparks, sound, shake, visualOnly }) {
        decal({ kind: "circle", ...point, r: radius }, 1.1, 0x6a52ff);
        const extra = { slow: 2 + (mod.hit.slow ?? 0), weaken: 0.12 + (mod.hit.weaken ?? 0), weakenTime: 4 };
        repeat(3, 0.25, i => {
          ring(point, radius * (1 - i * 0.28), 0x8f7bff, 300);
          sparks(point, "tex_magic_violet", { n: 6, tint: 0xb8a8ff, size: 0.4, ms: 500 });
          if (!visualOnly) for (const e of around(point)) status(e, { slow: 0.4, knock: -Math.min(120, Math.hypot(e.x - point.x, e.y - point.y) * 1.1), fromX: point.x, fromY: point.y });
        });
        const slam = () => {
          ring(point, radius * 0.8, 0xffffff, 300);
          str("str_dust", point, 1.5);
          sparks(point, "tex_stone", { n: 14, tint: 0xc8bcff, size: 1, ms: 700 });
          sound("hammerfall");
          shake(0.2, 6);
          const core = around(point).sort((a, b) => b.maxHp - a.maxHp)[0];
          area(point, e => e === core ? 3 : 1, extra);
        };
        if (visualOnly) slam(); else after(0.75, slam);
      },
    },
    flash_kick: {
      type: "single", tags: ["physical", "melee", "single", "neutral"], pick: "strongest", range: 270, count: 3, swing: true,
      damage: 40, power: 1.7, color: 0xd8c8ff, sound: "sonicblow",
      text: ["Three kicks at the speed of light, the last one 50% stronger. Leaves a star seal for 8 s that Nova Explosion can detonate.",
        "以光速連踢三腳，最後一腳傷害 +50%，並留下 8 秒的星印，可被「新星爆炸」引爆。"],
      cast({ game, enemy, point, origin, count, repeat, hit, targets, beam, impact, str, sparks, sound, visualOnly }) {
        let target = enemy;
        repeat(count, 0.1, i => {
          if (!visualOnly && (!target || target.dead)) target = targets(1, "strongest")[0];
          const at = target && !visualOnly ? { x: target.x, y: target.y } : point, last = i === count - 1;
          // 每一腳都從不同方向閃現。
          beam(i ? near(at, i * 2.3, 120) : origin, near(at, i * 2.3 + Math.PI, 40), 0xd8c8ff, last ? 14 : 8, 230);
          impact(at, 26 + i % 3 * 10, last ? 1.3 : 0.8);
          if (i) sound("hit_fist2");
          if (last) { str("fx_crit", at, 0.9); sparks(at, "tex_ring_yellow", { n: 4, tint: 0xffe89a, size: 0.5, ms: 800 }); }
          if (!target || visualOnly) return;
          seals.set(target, game.time + 8);
          hit(target, last ? 1.5 : 1, { knock: last ? 60 : 0 });
        });
      },
    },
    nova_explosion: {
      type: "aoe", tags: ["physical", "melee", "area", "neutral"], self: true, range: 190, radius: 205,
      damage: 100, power: 1, color: 0xff9ae0, sound: "ef_rageburst",
      text: ["Gathers starlight for 0.5 s and explodes around you: up to 30% more damage the closer the enemy. Detonates star seals for double damage.",
        "聚集星光 0.5 秒後以自己為中心爆炸，越近傷害越高，最多 +30%。身上有星印的敵人受到雙倍傷害。"],
      cast({ game, origin, radius, after, area, ring, sheet, str, sparks, decal, sound, shake, visualOnly }) {
        decal({ kind: "circle", ...origin, r: radius }, 0.55, 0xff9ae0);
        sparks(origin, "tex_alpha_center", { n: 16, tint: 0xffc8f0, size: 0.7, ms: 600 });
        const burst = () => {
          const at = visualOnly ? origin : { x: game.player.x, y: game.player.y };
          ring(at, radius, 0xff9ae0, 420);
          ring(at, radius * 0.6, 0xffffff, 300);
          sheet("fx_blast", at, { scale: radius / 75, tint: 0xffb8ec });
          str("str_holyhit", at, 1.8);
          sparks(at, "tex_pok2", { n: 14, tint: 0xffd0f4, size: 0.4, ms: 800 });
          sound("meteor");
          shake(0.24, 6);
          area(at, e => {
            const close = 1.3 - 0.3 * Math.min(1, Math.hypot(e.x - at.x, e.y - at.y) / radius), seal = sealed(game, e);
            if (seal) { seals.delete(e); str("str_cross", { x: e.x, y: e.y }, 0.7); }
            return close * (seal ? 2 : 1);
          }, { knock: 150 });
        };
        if (visualOnly) burst(); else after(0.5, burst);
      },
    },
  },
  talents: [
    {
      p0: "天體", p1: "星之弟子", p2: "月之反射", p3: "太陽之力", p4: "寬廣軌道", p5: "雙重踢擊", p6: "月球漫步", p7: "星之獵手", p8: "星辰之軀",
      s1a1: "第二道日珥", s1a2: "迅捷黎明", s1a3: "灼熱踢擊", s1a4: "廣域日冕", s1af: "焦土",
      s1b1: "太陽精通", s1b2: "烈焰腳跟", s1b3: "太陽烙印", s1b4: "穩定之日", s1bf: "太陽極大期",
      s2a1: "持久架式", s2a2: "迅捷架式", s2a3: "月之步", s2a4: "星之怒", s2af: "永恆宇宙",
      s2b1: "太陽之怒", s2b2: "星之專注", s2b3: "月之韻律", s2b4: "彗星步", s2bf: "宇宙重置",
    },
    {
      p0: "帝王護衛", p1: "星殼", p2: "軌道閃避", p3: "引力延伸", p4: "星之休息", p5: "大霹靂", p6: "天空反射", p7: "帝王活力", p8: "鋼鐵軌道",
      s1a1: "追加流星", s1a2: "迅捷降臨", s1a3: "沉重墜落", s1a4: "廣闊天空", s1af: "二度降臨",
      s1b1: "星辰精通", s1b2: "璀璨之星", s1b3: "星辰烙印", s1b4: "穩定天空", s1bf: "帝王之星",
      s2a1: "廣域牽引", s2a2: "強力力場", s2a3: "耗竭重力", s2a4: "核心暴露", s2af: "黑洞",
      s2b1: "沉重牽引", s2b2: "重力井", s2b3: "重力疾走", s2b4: "緻密力場", s2bf: "重力湧動",
    },
    {
      p0: "獵星者", p1: "踢擊鋒刃", p2: "星辰感知", p3: "新星之軀", p4: "疾速彗星", p5: "閃光步", p6: "貫穿之星", p7: "雙子星", p8: "星辰外皮",
      s1a1: "第二顆星", s1a2: "迅捷閃光", s1a3: "星之傷痕", s1a4: "震懾之星", s1af: "星之連鎖",
      s1b1: "閃光精通", s1b2: "要害閃光", s1b3: "獵物之星", s1b4: "穩定閃光", s1bf: "流星踵",
      s2a1: "廣域新星", s2a2: "迅捷新星", s2a3: "新星餘暉", s2a4: "燃燒新星", s2af: "新星吸取",
      s2b1: "新星精通", s2b2: "緻密核心", s2b3: "新星烙印", s2b4: "沉著新星", s2bf: "最終坍縮",
    },
  ],
};
