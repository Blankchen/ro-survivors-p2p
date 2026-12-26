// 十字斬首者（刺客）：迴旋計數、對中毒目標的連斬，以及跟著自己移動的毒霧。
const SPIN = "gxSpin", SPIN_MAX = 5;
const polar = (at, angle, r) => ({ x: at.x + Math.cos(angle) * r, y: at.y + Math.sin(angle) * r });
const poisoned = (game, e) => e.poisonUntil > game.time;

export default {
  outfit: { hue: 282, saturation: 0.95, light: 0.92 },
  skills: {
    rolling_cutter: {
      type: "aoe", tags: ["physical", "melee", "area", "neutral"], self: true, range: 150, radius: 158, count: 1, swing: true,
      power: 0.26, color: 0xd8c2ff, sound: "sonicblow",
      text: ["Spin with both katars, cutting everyone around you. Each full turn stores a rotation (up to 5) that powers up Cross Ripper Slasher.",
        "雙拳刃貼身迴旋一圈，砍中身邊所有敵人。每轉一圈累積 1 層迴旋（最多 5 層），用來強化十字撕裂斬。"],
      cast({ game, id, origin, radius, count, area, repeat, slash, sparks, sound, random, visualOnly }) {
        const start = random() * Math.PI * 2;
        repeat(count, 0.2, i => {
          const at = visualOnly ? origin : { x: game.player.x, y: game.player.y }, angle = start + i * 1.3;
          // 兩把拳刃各畫半圈，互相追逐。
          slash(at, radius, angle, 0xd8c2ff, Math.PI * 2, 300);
          slash(at, radius, angle + Math.PI, 0xa86bff, Math.PI * 2, 300);
          slash(at, radius * 0.55, angle + 1.2, 0xffffff, Math.PI * 2, 220);
          sparks(at, "tex_pok1", { n: 6, tint: 0xc9a2ff, size: 0.35 });
          if (i) sound("ef_dancingknife");
          area(at, i ? 0.7 : 1);
          if (visualOnly) return;
          const turns = Math.min(SPIN_MAX, (game.buffs.get(SPIN)?.value ?? 0) + 1);
          game.addChargeBuff(SPIN, turns, id, SPIN_MAX, turns);
        });
      },
    },
    cross_ripper_slasher: {
      type: "aoe", tags: ["physical", "melee", "ranged_strike", "area", "neutral"], range: 330, radius: 78, count: 4, swing: true,
      power: 0.25, color: 0xff7ab0, sound: "ef_dancingknife",
      text: ["Throws four crossing blades at four enemies; each also cuts those beside its target for 40%. Uses all stored rotations: +12% damage each. Spare blades strike again for 40%.",
        "向 4 名敵人各擲出一道十字刃，並波及目標身旁的敵人，造成 40% 傷害。會用掉所有迴旋層數，每層傷害 +12%。敵人不足時，多出的刀刃會再砍一次，威力 40%。"],
      cast({ game, point, origin, radius, count, area, targets, repeat, beam, slash, impact, visualOnly }) {
        const turns = visualOnly ? SPIN_MAX : game.buffs.get(SPIN)?.value ?? 0, list = targets(count, "nearest");
        if (!visualOnly) game.buffs.delete(SPIN);
        if (visualOnly) { beam(origin, point, 0xff7ab0, 10, 260); slash(point, radius, 0.8, 0xff7ab0, 2.2, 320); slash(point, radius, 2.4, 0xffd0e4, 2.2, 320); }
        if (list.length) repeat(count, 0.07, i => {
          const prey = list[i % list.length], at = { x: prey.x, y: prey.y }, again = i >= list.length;
          beam(origin, at, i % 2 ? 0xffd0e4 : 0xff5a9c, 10, 240);
          slash(at, radius, 0.8 + i, 0xff7ab0, 2.2, 320);
          slash(at, radius, 0.8 + i + Math.PI / 2, 0xffd0e4, 2.2, 320);
          impact(at, 30, 0.8);
          area(at, e => (e === prey ? 1 : 0.4) * (again ? 0.4 : 1) * (1 + 0.12 * turns), { knock: 30 });
        });
      },
    },
    cross_impact: {
      type: "single", tags: ["physical", "melee", "single", "burst", "neutral"], pick: "strongest", range: 210, count: 7, swing: true,
      power: 0.15, color: 0xff4a5e, sound: "sonicblow",
      text: ["Seven cross slashes on the strongest enemy nearby. Poisoned enemies take 25% more and the final slash hits twice as hard.",
        "對身邊最強的敵人瞬間劃出七道十字斬。目標中毒時每一斬傷害 +25%，最後一斬威力加倍。"],
      cast({ game, enemy, point, count, hit, targets, repeat, beam, ring, impact, sparks, shake, sound, visualOnly }) {
        repeat(count, 0.08, i => {
          // 目標中途倒下就換下一個，不浪費剩下的斬擊。
          const target = visualOnly ? enemy : enemy && !enemy.dead ? enemy : targets(1, "strongest")[0], last = i === count - 1;
          const at = target && !visualOnly ? { x: target.x, y: target.y } : point, size = last ? 74 : 44, tilt = i * 0.35;
          for (const a of [tilt + Math.PI / 4, tilt + Math.PI * 3 / 4]) beam(polar(at, a, size), polar(at, a + Math.PI, size), last ? 0xffffff : 0xff4a5e, last ? 15 : 8, last ? 420 : 220);
          impact(at, 32, last ? 1.6 : 0.7);
          if (last) { ring(at, 90, 0xff4a5e, 420); sparks(at, "tex_pok1", { n: 12, tint: 0xff3048, size: 0.5 }); shake(0.16, 5); }
          if (i) sound(last ? "ef_hit4" : "hit_sword");
          if (target) hit(target, (last ? 2 : 1) * (poisoned(game, target) ? 1.25 : 1));
        });
      },
    },
    dark_claw: {
      type: "control", tags: ["physical", "melee", "single", "neutral"], pick: "strongest", range: 230, count: 2, swing: true,
      power: 0.22, color: 0x8a5cff, sound: "ef_hit2",
      text: ["Rends the two strongest enemies with three dark claws: they take 15% more damage from everything for 6 s. A spare claw rends the same enemy for 40%.",
        "以暗黑之爪連撕最強的 2 名敵人各三下，6 秒內他們受到的所有傷害 +15%。敵人不足時，多出的爪擊會落在同一目標，威力 40%。"],
      cast({ point, count, hit, targets, repeat, beam, sparks, sound, visualOnly }) {
        const list = targets(count, "strongest");
        const claw = (at, i) => {
          const flip = i % 2 ? -1 : 1;
          for (let k = -1; k <= 1; k++) beam({ x: at.x + (k * 17 - 34) * flip, y: at.y - 52 }, { x: at.x + (k * 17 + 26) * flip, y: at.y + 34 }, k ? 0x7a3cff : 0xd2b8ff, 9, 340);
          sparks(at, "tex_magic_violet", { n: 4, tint: 0x9a6cff, size: 0.3 });
        };
        if (visualOnly) claw(point, 0);
        if (list.length) repeat(3, 0.13, i => {
          if (i) sound("ef_hit2");
          for (let n = 0; n < count; n++) {
            const target = list[n % list.length], again = n >= list.length;
            if (target.dead) continue;
            if (!again) claw(target, i);
            hit(target, again ? 0.4 : 1, { mark: 0.15, markTime: 6 });
          }
        });
      },
    },
    poison_smoke: {
      type: "zone", tags: ["physical", "melee", "area", "persistent", "poison"], self: true, range: 175, radius: 165, duration: 6,
      damage: 13, power: 0.35, color: 0x9ad24a, sound: "ef_poisonattack",
      text: ["A poison cloud follows you, hurting everyone inside twice a second and poisoning them.",
        "身邊湧出一團跟著你移動的毒霧，每 0.5 秒傷害裡面的所有敵人並使其中毒。"],
      cast({ game, weapon, level, mod, origin, radius, duration, area, repeat, ring, sheet, sparks, visualOnly }) {
        const venom = weapon.cfg.dmg(level) * (1 + mod.dmg) * 0.12;
        ring(origin, radius, 0x9ad24a, 520);
        repeat(Math.round(duration / 0.5), 0.5, i => {
          const at = visualOnly ? origin : { x: game.player.x, y: game.player.y };
          for (let k = 0; k < 5; k++) sheet("fx_smoke", polar(at, i * 0.7 + k * 1.257, radius * (k % 2 ? 0.8 : 0.45)), { add: false, tint: k % 2 ? 0x8fcf3a : 0x6b4a9c, scale: 1.5, ms: 900 });
          sparks(at, "tex_alpha_center", { n: 6, tint: 0xa6e04a, ms: 800, size: 0.35 });
          area(at, 1, { poison: venom });
        });
      },
    },
    hallucination_walk: {
      type: "buff", tags: ["buff", "physical", "neutral"], self: true, range: 320, duration: 8,
      color: 0xb98cff, sound: "cloaking",
      text: ["Dissolve into afterimages: untouchable for 0.6 s, then +20% flee, +15% movement speed and +8% critical chance for 8 s.",
        "身形化為殘影：先有 0.6 秒完全打不到，接著 8 秒內閃避 +20%、移動速度 +15%、暴擊率 +8%。"],
      cast({ game, id, origin, duration, buff, repeat, ring, sheet, sparks, beam, visualOnly }) {
        ring(origin, 90, 0xb98cff, 520);
        for (let k = 0; k < 6; k++) beam(polar(origin, k * 1.047, 80), origin, 0xb98cff, 7, 420);
        sparks(origin, "tex_alpha_center", { n: 14, tint: 0xc9a2ff, ms: 900 });
        buff({ flee: 0.2, speed: 0.15, crit: 0.08 });
        if (!visualOnly) game.addBuff("immune", 1, 0.6, id);
        // 走過的地方留下殘影煙霧。
        repeat(Math.floor(duration / 0.35), 0.35, () => sheet("fx_smoke", visualOnly ? origin : { x: game.player.x, y: game.player.y }, { tint: 0x8a5cff, scale: 0.9, ms: 700 }));
      },
    },
  },
  talents: [
    {
      p0: "拳刃迴旋", p1: "刺客反射", p2: "迴旋步法", p3: "拳刃鋒芒", p4: "寬刃", p5: "雙持拳刃", p6: "暗影立足", p7: "處刑者之眼", p8: "十字活力",
      s1a1: "二度迴旋", s1a2: "急速迴旋", s1a3: "撕裂迴旋", s1a4: "寬廣迴旋", s1af: "雙重旋風",
      s1b1: "剃刀鋒刃", s1b2: "迴旋爆擊", s1b3: "迴旋印記", s1b4: "從容迴旋", s1bf: "旋風之鋒",
      s2a1: "追加飛刃", s2a2: "迅捷撕裂", s2a3: "震懾飛刃", s2a4: "癱瘓飛刃", s2af: "彈跳刀刃",
      s2b1: "撕裂精通", s2b2: "撕裂爆擊", s2b3: "撕裂印記", s2b4: "沉著撕裂", s2bf: "大十字撕裂",
    },
    {
      p0: "劊子手", p1: "冷血", p2: "致命精準", p3: "刺客精通", p4: "斷頭之鋒", p5: "魅影閃避", p6: "速殺", p7: "血腥氣息", p8: "十字護甲",
      s1a1: "雙重衝擊", s1a2: "迅捷衝擊", s1a3: "斷頭傷口", s1a4: "十字震懾", s1af: "無盡處刑",
      s1b1: "衝擊精通", s1b2: "要害斷頭", s1b3: "死亡印記", s1b4: "沉著十字", s1bf: "斬首十字",
      s2a1: "雙重之爪", s2a2: "急速之爪", s2a3: "癱瘓之爪", s2a4: "暗影羅網", s2af: "狂爪亂舞",
      s2b1: "銳利之爪", s2b2: "放血之爪", s2b3: "群鴉盛宴", s2b4: "敏銳之爪", s2bf: "黑暗飢渴",
    },
    {
      p0: "新毒研究", p1: "解毒之血", p2: "毒壓", p3: "淬毒之鋒", p4: "麻痺毒素", p5: "極致隱匿", p6: "毒沼步伐", p7: "獵毒者", p8: "幻覺之膚",
      s1a1: "瀰漫毒霧", s1a2: "滯留毒霧", s1a3: "窒息毒霧", s1a4: "快速調毒", s1af: "永恆毒霧",
      s1b1: "毒素精通", s1b2: "虛弱毒氣", s1b3: "腐蝕毒氣", s1b4: "穩定調毒", s1bf: "劇毒雲霧",
      s2a1: "漫長幻步", s2a2: "迅速隱沒", s2a3: "幽靈步伐", s2a4: "幻影之鋒", s2af: "無盡幻象",
      s2b1: "殺意奔襲", s2b2: "殺意之眼", s2b3: "不息幻步", s2b4: "疾速幻影", s2bf: "急速幻象",
    },
  ],
};
