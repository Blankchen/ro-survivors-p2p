// 獵靈士（悟靈士）：艾斯法術、詛咒與收割來的靈魂。
import { hasThirdKit } from "./state.js";
const near = (at, angle, distance) => ({ x: at.x + Math.cos(angle) * distance, y: at.y + Math.sin(angle) * distance });
const JOB = "soul_reaper", MAX_SOULS = 10;
// 每場戰鬥收集到的靈魂數；被詛咒的敵人 → 到期時間。兩者都不存檔。
const souls = new WeakMap(), curses = new WeakMap();
const gather = (game, n) => souls.set(game, Math.min(MAX_SOULS, (souls.get(game) ?? 0) + n));
const cursed = (game, enemy) => (curses.get(enemy) ?? 0) > game.time;

export default {
  outfit: { hue: 286, saturation: 0.9, light: 0.9 },
  hooks: {
    kill(game, enemy) {
      if (!hasThirdKit(game, JOB)) return;
      if (game.weapons.some(w => w.id === "third_soul_explosion")) gather(game, 1);
      if (!cursed(game, enemy)) return;
      // 詛咒會在宿主死後傳給最近的一名敵人，剩餘時間照舊。
      const until = curses.get(enemy), next = game.enemiesInRadius(enemy.x, enemy.y, 170).find(e => e !== enemy && !e.dead && !cursed(game, e));
      curses.delete(enemy);
      if (!next) return;
      curses.set(next, until);
      game.applyStatus(next, { src: "third_soul_curse", slow: until - game.time, weaken: 0.15, weakenTime: until - game.time });
    },
  },
  skills: {
    espa: {
      type: "single", tags: ["magic", "single", "ghost"], pick: "strongest", range: 350, count: 1,
      power: 0.62, color: 0xa9b8ff, sound: "ef_soulstrike",
      text: ["Drives a spirit into the toughest enemy. It passes through and comes back 0.3 s later for another 35%.",
        "把靈體打進最強的敵人體內，0.3 秒後靈體折返，再造成 35% 傷害。"],
      cast({ origin, enemy, point, count, targets, repeat, after, hit, beam, impact, str, sparks, sound, visualOnly }) {
        repeat(count, 0.16, i => {
          const target = visualOnly ? null : enemy && !enemy.dead ? enemy : targets(1, "strongest")[0];
          const at = target ? { x: target.x, y: target.y } : point, angle = Math.atan2(at.y - origin.y, at.x - origin.x);
          const beyond = near(at, angle + (i % 2 ? 0.7 : -0.7), 110);
          beam(near(origin, angle + Math.PI / 2, i % 2 ? 20 : -20), at, 0xa9b8ff, 15, 300);
          beam(at, beyond, 0x7f8cff, 9, 340);
          impact(at, 34, 1.3);
          sparks(at, "tex_magic_blue", { n: 7, tint: 0xb8c4ff, size: 0.45, ms: 700 });
          if (i) sound("ef_soulstrike");
          hit(target);
          after(0.3, () => {
            if (!target || target.dead) return;
            beam(beyond, target, 0xd4dcff, 8, 240);
            str("str_dkhit", { x: target.x, y: target.y }, 0.8);
            hit(target, 0.35);
          });
        });
      },
    },
    eswhoo: {
      type: "aoe", tags: ["magic", "area", "ghost"], ground: true, pick: "cluster", range: 330, radius: 150, count: 5,
      power: 0.36, color: 0x8ea2ff, sound: "ef_napalmbeat",
      text: ["Spirits whirl around a point, striking everyone inside five times and pulling them toward the centre.",
        "靈體在一點周圍盤旋，連續打擊範圍內所有敵人五次，並把他們往中心捲。"],
      cast({ point, radius, count, repeat, area, slash, decal, ring, sparks, sound }) {
        decal({ kind: "circle", ...point, r: radius }, count * 0.18 + 0.3, 0x7284ff);
        repeat(count, 0.18, i => {
          slash(point, radius, i * 1.9, 0x8ea2ff, Math.PI * 1.7, 320);
          slash(point, radius * 0.6, i * 1.9 + Math.PI, 0xe0e6ff, Math.PI * 1.5, 280);
          sparks(near(point, i * 1.9, radius * 0.6), "tex_magic_violet", { n: 5, tint: 0xaab6ff, size: 0.45, ms: 600 });
          if (i === count - 1) ring(point, radius, 0xd0d8ff, 360);
          if (i % 2) sound("ef_napalmbeat");
          area(point, 1, { knock: -28 });
        });
      },
    },
    soul_curse: {
      type: "control", tags: ["magic", "area", "ghost"], ground: true, pick: "cluster", range: 330, radius: 165, duration: 6,
      damage: 17, power: 1, color: 0xa055e0, sound: "ef_stonecurse",
      text: ["Curses an area for 6 s: slowed, dealing 15% less damage and hurt every 1.5 s. When a cursed enemy dies the curse jumps to another.",
        "詛咒範圍內的敵人 6 秒：緩速、造成的傷害 −15%，每 1.5 秒受到傷害。宿主死亡時，詛咒會傳給附近另一名敵人。"],
      cast({ game, point, radius, duration, mod, around, hit, repeat, decal, ring, str, sheet, sparks, visualOnly }) {
        decal({ kind: "circle", ...point, r: radius }, 1.2, 0x7a2fc0);
        ring(point, radius, 0xa055e0, 480);
        str("str_devil", point, 1);
        sheet("fx_pyramid_blackbubble", point, { scale: 1.3, add: false });
        sparks(point, "tex_magic_violet", { n: 14, tint: 0xb060ff, size: 0.5, ms: 1000 });
        if (visualOnly) return;
        const victims = around(point);
        const extra = { slow: Math.max(duration, mod.hit.slow ?? 0), weaken: 0.15 + (mod.hit.weaken ?? 0), weakenTime: duration };
        for (const e of victims) { curses.set(e, game.time + duration); hit(e, 1, extra); }
        repeat(Math.max(1, Math.floor(duration / 1.5)), 1.5, () => {
          for (const e of victims) if (!e.dead && cursed(game, e)) {
            sparks({ x: e.x, y: e.y }, "tex_magic_violet", { n: 2, tint: 0xa055e0, size: 0.35, ms: 500 });
            hit(e, 0.6);
          }
        }, 1.5);
      },
    },
    curse_explosion: {
      type: "aoe", tags: ["magic", "area", "ghost"], ground: true, pick: "cluster", range: 340, radius: 145, count: 1,
      damage: 88, power: 2, color: 0xc23fff, sound: "ef_venomsplasher",
      text: ["Detonates dark energy under the largest group. The toughest one there takes full damage, the rest 20%. Cursed enemies take 40% more.",
        "在敵人最密集處引爆黑暗能量，其中最強的一名受到完整傷害，其餘 20%。被詛咒的敵人多受 40% 傷害。"],
      cast({ game, point, radius, count, targets, repeat, around, area, visualOnly, ring, sheet, str, sparks, sound, shake }) {
        const spots = targets(count, "cluster").map(e => ({ x: e.x, y: e.y }));
        repeat(count, 0.3, i => {
          const at = i && spots[i] || point;
          ring(at, radius, 0xc23fff, 400);
          ring(at, radius * 0.55, 0x3a0a5a, 300);
          sheet("fx_blast", at, { scale: radius / 85, tint: 0xd070ff });
          str("str_venomsplasher", at, 1.1);
          sparks(at, "tex_pok2", { n: 12, tint: 0xc868ff, size: 0.35, ms: 800 });
          if (i) sound("ef_venomsplasher");
          shake(0.14, 4);
          const chief = visualOnly ? null : around(at).sort((a, b) => b.maxHp - a.maxHp)[0];
          area(at, e => (e === chief ? 1 : 0.2) * (cursed(game, e) ? 1.4 : 1), { knock: 80 });
        });
      },
    },
    soul_collect: {
      type: "buff", tags: ["buff", "magic", "ghost"], self: true, range: 340, duration: 14,
      color: 0x7fd8ff, sound: "ef_hiding",
      text: ["Opens the harvest for 14 s: +12% damage and 8% haste, shared haste for allies. Gains 3 souls at once and 1 more every 2 s (10 at most) to feed Soul Explosion.",
        "展開收割 14 秒：傷害 +12%、冷卻加速 +8%，加速會分享給隊友。立刻獲得 3 個靈魂，之後每 2 秒再得 1 個（最多 10 個），供「靈魂爆炸」使用。"],
      cast({ game, origin, duration, buff, repeat, ring, str, sparks, beam, visualOnly }) {
        ring(origin, 120, 0x7fd8ff, 520);
        str("str_energycoat", origin, 1);
        for (let k = 0; k < 6; k++) beam(near(origin, k * 1.047, 150), origin, 0x9fe4ff, 6, 520);
        sparks(origin, "tex_magic_blue", { n: 12, tint: 0x9fe4ff, size: 0.45, ms: 1000 });
        buff({ damage: 0.12 });
        buff({ haste: 8 }, { party: true });
        if (visualOnly) return;
        gather(game, 3);
        repeat(Math.max(1, Math.floor(duration / 2)), 2, () => {
          gather(game, 1);
          const at = { x: game.player.x, y: game.player.y };
          beam(near(at, game.time * 2, 130), at, 0x9fe4ff, 5, 420);
        }, 2);
      },
    },
    soul_explosion: {
      type: "single", tags: ["magic", "single", "ghost"], pick: "strongest", range: 340, radius: 95,
      damage: 150, power: 1, color: 0x62c8ff, sound: "ef_soulstrike",
      text: ["Bursts the soul of the toughest enemy; enemies beside it take half. Spends up to 5 souls for +8% each. Kills while you carry this skill also yield a soul.",
        "引爆最強敵人的靈魂，旁邊的敵人受到一半傷害。最多消耗 5 個靈魂，每個使傷害 +8%。攜帶此技能時，擊倒敵人也會得到靈魂。"],
      cast({ game, enemy, point, origin, radius, area, beam, ring, sheet, str, impact, sparks, shake, visualOnly }) {
        const spent = visualOnly ? 0 : Math.min(5, souls.get(game) ?? 0);
        if (spent) souls.set(game, souls.get(game) - spent);
        for (let k = 0; k <= spent; k++) beam(near(origin, k * 1.05, 26), point, 0x9fe4ff, 7, 260 + k * 40);
        ring(point, radius, 0x62c8ff, 380);
        sheet("fx_blast", point, { scale: radius / 80, tint: 0x8fdcff });
        str("str_dkhit", point, 1.3);
        impact(point, 34, 1.4);
        sparks(point, "tex_magic_blue", { n: 8 + spent * 2, tint: 0x9fe4ff, size: 0.5, ms: 900 });
        shake(0.12, 4);
        area(point, e => (e === enemy ? 1 : 0.5) * (1 + 0.08 * spent));
      },
    },
  },
  talents: [
    {
      p0: "獵靈之眼", p1: "靈體疾速", p2: "靈體反射", p3: "獵靈專注", p4: "廣域靈體", p5: "雙重法術", p6: "靈體側步", p7: "靈魂獵物", p8: "靈體活力",
      s1a1: "雙重艾斯帕", s1a2: "迅捷艾斯帕", s1a3: "震懾艾斯帕", s1a4: "遲緩艾斯帕", s1af: "艾斯帕彈射",
      s1b1: "艾斯帕精通", s1b2: "要害艾斯帕", s1b3: "艾斯帕標記", s1b4: "沉著艾斯帕", s1bf: "終結艾斯帕",
      s2a1: "追加迴旋", s2a2: "迅捷迴旋", s2a3: "迴旋拖曳", s2a4: "廣域迴旋", s2af: "雙重艾斯乎",
      s2b1: "艾斯乎精通", s2b2: "銳利迴旋", s2b3: "迴旋標記", s2b4: "穩定迴旋", s2bf: "靈體風暴",
    },
    {
      p0: "詛咒守護", p1: "黑暗外殼", p2: "暗影步", p3: "咒術延伸", p4: "墓地安息", p5: "厄運範圍", p6: "詛咒反射", p7: "詛咒活力", p8: "骸骨護甲",
      s1a1: "廣域咒術", s1a2: "迅捷咒術", s1a3: "耗竭咒術", s1a4: "深層咒術", s1af: "咒術超載",
      s1b1: "痛苦咒術", s1b2: "沉重咒術", s1b3: "咒術之力", s1b4: "咒術領域", s1bf: "咒術奔流",
      s2a1: "追加爆破", s2a2: "靈魂引信", s2a3: "詛咒之焰", s2a4: "靈爆範圍", s2af: "詛咒之地",
      s2b1: "爆破精通", s2b2: "震懾爆破", s2b3: "爆破烙印", s2b4: "急促引信", s2bf: "末日爆破",
    },
    {
      p0: "獵靈羈絆", p1: "靈魂之刃", p2: "靈魂感知", p3: "靈魂外殼", p4: "獵靈疾行", p5: "幽魂步", p6: "靈魂貫穿", p7: "雙生靈魂", p8: "獵靈斗篷",
      s1a1: "漫長收割", s1a2: "迅捷收割", s1a3: "靈魂步伐", s1a4: "靈魂狂怒", s1af: "無盡收割",
      s1b1: "靈魂飢渴", s1b2: "靈魂專注", s1b3: "收割韻律", s1b4: "靈魂疾奔", s1bf: "獵靈重置",
      s2a1: "噬魂者", s2a2: "迅捷爆發", s2a3: "靈魂創傷", s2a4: "震懾靈魂", s2af: "靈魂更新",
      s2b1: "靈魂精通", s2b2: "靈魂暴擊", s2b3: "靈魂烙印", s2b4: "沉著靈魂", s2bf: "靈魂超新星",
    },
  ],
};
