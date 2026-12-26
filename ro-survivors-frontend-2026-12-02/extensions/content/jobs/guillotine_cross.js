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
      cast({ game, id, weapon, form, origin, radius, scale, count, area, repeat, targets, slash, sparks, sound, random, visualOnly }) {
        const start = random() * Math.PI * 2, me = () => ({ x: game.player.x, y: game.player.y });
        const store = () => { const turns = Math.min(SPIN_MAX, (game.buffs.get(SPIN)?.value ?? 0) + 1); game.addChargeBuff(SPIN, turns, id, SPIN_MAX, turns); };
        if (form === "a") {
          // 無盡迴旋：一直轉到下一次施放，中間不停。
          const turns = Math.min(14, Math.max(2, Math.ceil(weapon.finalCooldown(game) / 0.3)));
          return repeat(turns, 0.3, i => {
            const at = me(), angle = start + i * 1.3;
            slash(at, radius, angle, 0xd8c2ff, Math.PI * 1.7, 300);
            slash(at, radius, angle + Math.PI, 0xa86bff, Math.PI * 1.7, 300);
            if (i % 3 === 0) { sound("ef_dancingknife"); store(); }
            area(at, 0.45);
          });
        }
        if (form === "b") {
          // 迴旋飛刃：每把刀各追一名敵人，飛出去再飛回自己手上。
          const prey = targets(count + 1, "nearest", 420), size = radius * 0.62, reach = 300 * scale;
          store();
          for (let k = 0; k < count + 1; k++) {
            const aim = prey[k % (prey.length || 1)], base = aim && k < prey.length ? Math.atan2(aim.y - origin.y, aim.x - origin.x) : start + k * 2.1;
            repeat(10, 0.09, i => {
              const out = Math.sin((i + 0.5) / 10 * Math.PI) * reach, home = me(), at = { x: home.x + Math.cos(base) * out, y: home.y + Math.sin(base) * out };
              slash(at, size, start + i * 2, k % 2 ? 0xa86bff : 0xd8c2ff, Math.PI * 1.8, 170);
              if (i % 2 === 0) area(at, 0.5, {}, size);
            });
          }
          return;
        }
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
      cast({ game, form, point, origin, radius, scale, count, area, after, line, targets, repeat, beam, slash, impact, shake, visualOnly }) {
        const turns = visualOnly ? SPIN_MAX : game.buffs.get(SPIN)?.value ?? 0, list = targets(count, "nearest");
        if (!visualOnly) game.buffs.delete(SPIN);
        const boost = 1 + 0.12 * turns;
        if (form === "a") {
          // 十字彈跳：每道刀刃從不同的敵人開始，連彈三下。
          const herd = targets(count + 4, "nearest", 460);
          return herd.length ? repeat(count, 0.08, i => {
            for (let k = 0; k < 3; k++) after(k * 0.16, () => {
              const from = k ? herd[(i + k - 1) % herd.length] : origin, prey = herd[(i + k) % herd.length], at = { x: prey.x, y: prey.y };
              beam(from, at, k ? 0xffd0e4 : 0xff5a9c, 9, 260);
              slash(at, radius, 0.8 + i + k, 0xff7ab0, 2.2, 300); slash(at, radius, 0.8 + i + k + Math.PI / 2, 0xffd0e4, 2.2, 300);
              area(at, e => (e === prey ? 1 : 0.4) * (k ? 0.6 : 1) * boost, { knock: 20 });
            });
          }) : undefined;
        }
        if (form === "b") {
          // 大十字：從自己腳下往四個方向劈開。
          const base = Math.atan2(point.y - origin.y, point.x - origin.x);
          shake(0.16, 5);
          for (let k = 0; k < 4; k++) {
            const a = base + k * Math.PI / 2, far = polar(origin, a, 460);
            beam(origin, far, 0xff5a9c, 30, 420); beam(origin, far, 0xffe6f0, 12, 420);
            line(far, 460, 130 * scale, count * 0.5 * boost, { knock: 60 });
          }
          return;
        }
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
      cast({ game, id, form, enemy, point, scale, count, hit, area, leap, targets, repeat, slash, beam, ring, impact, sparks, shake, sound, visualOnly }) {
        const cross = (at, i, last, size) => {
          for (const a of [i * 0.35 + Math.PI / 4, i * 0.35 + Math.PI * 3 / 4]) beam(polar(at, a, size), polar(at, a + Math.PI, size), last ? 0xffffff : 0xff4a5e, last ? 15 : 8, last ? 420 : 240);
          if (last) { ring(at, 90, 0xff4a5e, 420); shake(0.16, 5); }
          sound(last ? "ef_hit4" : "hit_sword");
        };
        if (form === "a") {
          // 瞬移追殺：每一斬換一名敵人，人也跟著過去；只剩一名就繞著他砍。
          let before = null;
          game.addBuff("immune", 1, count * 0.13 + 0.2, id);
          return repeat(count, 0.13, i => {
            const herd = targets(6, "strongest", 400), target = herd.find(e => e !== before && e !== herd[0]) && i % 2 ? herd.filter(e => e !== before)[Math.min(i, herd.length - 1) % Math.max(1, herd.length - 1)] : herd[0], last = i === count - 1;
            if (!target) return;
            before = target;
            leap(target, 46);
            const at = { x: target.x, y: target.y };
            cross(at, i, last, last ? 78 : 52); impact(at, 32, last ? 1.6 : 0.8);
            area(at, e => (e === target ? 1 : 0.35) * (last ? 2 : 1) * (poisoned(game, e) ? 1.25 : 1), {}, 80 * scale);
          });
        }
        if (form === "b") {
          // 原地連砍：以自己為中心，刀刀都砍到身邊所有人。
          const total = count + 4, size = 170 * scale;
          return repeat(total, 0.09, i => {
            const at = { x: game.player.x, y: game.player.y }, last = i === total - 1;
            cross(at, i, last, size); slash(at, size, i * 1.9, last ? 0xffffff : 0xff4a5e, Math.PI * 1.2, 240);
            area(at, e => 0.5 * (last ? 2 : 1) * (poisoned(game, e) ? 1.25 : 1), {}, size);
          });
        }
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
      cast({ form, point, origin, scale, count, hit, area, cone, after, ring, slash, shake, targets, repeat, beam, sparks, sound, visualOnly }) {
        const list = targets(count, "strongest");
        if (form === "b") {
          // 狂爪橫掃：扇形三連，近的遠的都掃到。
          const angle = Math.atan2(point.y - origin.y, point.x - origin.x);
          return repeat(3, 0.16, i => {
            for (let k = 0; k < 3; k++) slash(origin, (150 + k * 45) * scale, angle, k === 1 ? 0xd2b8ff : 0x7a3cff, Math.PI * 0.75, 280);
            if (i) sound("ef_hit2");
            cone(point, 250 * scale, 130, 0.6 + 0.2 * count, { mark: 0.15, markTime: 6, knock: 30 });
          });
        }
        if (form === "a") for (const prey of list) after(1.2, () => {
          const at = { x: prey.x, y: prey.y }, size = 125 * scale;
          ring(at, size, 0xb98cff, 420); ring(at, size * 0.5, 0xffffff, 300); sparks(at, "tex_magic_violet", { n: 14, tint: 0x9a6cff, size: 0.7 }); shake(0.12, 4); sound("ef_hit4");
          area(at, 3, { knock: 80 }, size);
        });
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
      cast({ game, weapon, level, mod, form, origin, radius, duration, area, after, around, hit, repeat, ring, decal, shake, sound, sheet, sparks, visualOnly }) {
        // 兩種星盤打法以毒霧本身的傷害為主，中毒少一點。
        const venom = weapon.cfg.dmg(level) * (1 + mod.dmg) * (form ? 0.03 : 0.12);
        if (form === "a") {
          // 毒沼足跡：每走一段就在腳下留一灘，重疊的地方每次只算一下。
          const pools = [], size = radius * 0.62;
          return repeat(Math.round((duration + 3) / 0.5), 0.5, i => {
            const at = { x: game.player.x, y: game.player.y };
            if (i * 0.5 <= duration && !pools.some(p => p.until > game.time + 0.6 && Math.hypot(p.x - at.x, p.y - at.y) < size * 0.5)) { pools.push({ ...at, until: game.time + 3.4 }); decal({ kind: "circle", ...at, r: size }, 3.4, 0x8fcf3a); }
            const live = pools.filter(p => p.until > game.time), prey = new Set();
            for (const p of live) { sheet("fx_smoke", polar(p, i * 1.7, size * 0.4), { add: false, tint: 0x8fcf3a, scale: 1.2, ms: 700 }); for (const e of around(p, size)) prey.add(e); }
            for (const e of prey) hit(e, 1.25, { poison: venom }, { x: game.player.x, y: game.player.y });
          });
        }
        if (form === "b") {
          repeat(Math.max(1, Math.floor(duration)), 1, () => { game.vortexPull(game.player.x, game.player.y, radius * 1.5, 0.6); ring({ x: game.player.x, y: game.player.y }, radius * 1.4, 0x6b4a9c, 520); });
          after(duration, () => {
            const at = { x: game.player.x, y: game.player.y };
            ring(at, radius * 1.3, 0xc4f06a, 560); ring(at, radius * 0.7, 0xffffff, 360); shake(0.25, 7); sound("ef_poisonattack");
            for (let k = 0; k < 9; k++) sheet("fx_smoke", polar(at, k * 0.7, radius * 0.7), { add: false, tint: 0x8fcf3a, scale: 2, ms: 900 });
            area(at, 6, { poison: venom * 2, knock: 140 }, radius * 1.3);
          });
        }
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
