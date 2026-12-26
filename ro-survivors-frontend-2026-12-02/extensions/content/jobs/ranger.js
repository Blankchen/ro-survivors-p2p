// 遊俠（獵人）：追著敵群移動的箭雨、會散開的炸彈、電網陷阱，以及座狼。
import { hasThirdKit } from "./state.js";
const shocked = (game, e) => e.stunUntil > game.time || e.freezeUntil > game.time;
const slowed = (game, e) => e.slowUntil > game.time;

/** 範圍技的傷害分配：落點最近的敵人承受全部，其餘只吃 side，避免敵人一多就過強。 */
const focus = ({ around }, at, size, power, side) => {
  let main = null, best = Infinity;
  for (const e of around(at, size)) { const d = Math.hypot(e.x - at.x, e.y - at.y); if (d < best) { best = d; main = e; } }
  return e => e === main ? power : power * side;
};

/** 從天空斜落的箭。 */
function arrowRain({ beam, random }, at, radius, n, color) {
  for (let i = 0; i < n; i++) {
    const a = random() * Math.PI * 2, r = Math.sqrt(random()) * radius * 0.9;
    const tip = { x: at.x + Math.cos(a) * r, y: at.y + Math.sin(a) * r };
    beam({ x: tip.x - 45, y: tip.y - 210 }, tip, color, 6, 420 + random() * 260);
  }
}

// 恐懼之風的追加箭與座狼的默契都看「物理攻擊命中」，追加傷害帶有 part，不會再觸發自己。
function hit(game, enemy, dealt, info) {
  if (!hasThirdKit(game, "ranger") || info.part || !(dealt > 0)) return;
  if (info.src === game.basicAttack) {
    const warg = game.weapons.find(w => w.id === "third_warg_strike");
    if (warg && warg.timer > 0.3) warg.timer = Math.max(0.3, warg.timer - 0.15);
  }
  const wind = game.buffs.get("third_fear_breeze.crit");
  if (!(wind?.until > game.time) || enemy.hp <= 0 || Math.random() >= 0.3) return;
  const source = game.weapons.find(w => w.id === info.src);
  if (!source?.tags?.includes("physical") || source.tags.includes("melee")) return;
  game.schedule(0.1, () => {
    if (!enemy.dead && !enemy.removed) game.damageEnemy(enemy, dealt * 0.45, { src: "third_fear_breeze", part: "Eco", final: true });
  });
}

export default {
  outfit: { hue: 128, saturation: 0.8, light: 0.98 },
  hooks: { hit },
  skills: {
    arrow_storm: {
      type: "aoe", tags: ["physical", "ranged", "area", "neutral"], pick: "cluster", ground: true, range: 340, radius: 140, count: 3, swing: true,
      power: 2.5, color: 0xbdf07a, sound: "arrowstorm",
      text: ["Three volleys of arrows. Each volley re-aims at the largest group, and the last one throws enemies back. The enemy at the center takes full damage, others 12%.",
        "連射三波箭雨。每一波都會重新瞄準當下最密集的敵群，最後一波把敵人震退。落點中央的敵人承受全額傷害，其餘 12%。"],
      cast(ctx) {
        const { game, point, radius, count, form, area, repeat, ring, targets, visualOnly, shake } = ctx;
        if (form === "a") {
          repeat(6 + (count - 3) * 2, 0.5, i => {
            const at = { x: game.player.x, y: game.player.y }, size = radius * 1.25;
            ring(at, size, i % 2 ? 0xf2ffd0 : 0xa9e05c, 320);
            arrowRain(ctx, at, size, 9, 0xc8f58a);
            area(at, focus(ctx, at, size, 0.55, 0.45), {}, size);
          });
          return;
        }
        if (form === "b") {
          let target = targets(1, "strongest")[0];
          repeat(count + 2, 0.24, i => {
            if (!target || target.dead) target = targets(1, "strongest")[0];
            if (!target) return;
            const at = { x: target.x, y: target.y };
            ring(at, 70, 0xf2ffd0, 260);
            arrowRain(ctx, at, 60, 8 + i * 2, i % 2 ? 0xffffff : 0xc8f58a);
            area(at, focus(ctx, at, 70, 0.6 + i * 0.2, 0.3), {}, 70);
            if (i > 2) shake(0.08, 3);
          });
          return;
        }
        repeat(count, 0.32, i => {
          const next = i && !visualOnly ? targets(1, "cluster")[0] : null, at = next ? { x: next.x, y: next.y } : point, last = i === count - 1;
          ring(at, radius, last ? 0xf2ffd0 : 0xa9e05c, 320);
          arrowRain(ctx, at, radius, last ? 12 : 8, 0xc8f58a);
          if (last) shake(0.12, 3);
          // 天賦與升級卡追加的波次威力較低。
          if (!visualOnly) area(at, focus(ctx, at, radius, i < 3 ? 1 : 0.6, 0.12), last ? { knock: 110 } : {});
        });
      },
    },
    fear_breeze: {
      type: "buff", tags: ["buff", "physical", "neutral"], self: true, range: 380, duration: 12,
      color: 0x9dffb0, sound: "wx_wind1",
      text: ["Wind guides your arrows for 12 s: +5% damage, +6% critical chance, and ranged physical hits have a 30% chance to loose an extra arrow for 45% damage.",
        "風替你引導箭矢 12 秒：傷害 +5%、暴擊率 +6%，遠距物理攻擊命中時有 30% 機率再補一箭，造成 45% 傷害。"],
      cast({ origin, buff, ring, slash, str, sparks }) {
        ring(origin, 110, 0x9dffb0, 600);
        for (let k = 0; k < 3; k++) slash(origin, 60 + k * 24, k * 2.1, k % 2 ? 0xe6ffe0 : 0x7fe39a, Math.PI * 2, 480 + k * 120);
        str("str_windhit2", origin, 1.1);
        sparks(origin, "tex_agi_up", { n: 6, tint: 0xb9ffca, ms: 900, size: 0.4 });
        buff({ damage: 0.05, crit: 0.06 });
      },
    },
    cluster_bomb: {
      type: "aoe", tags: ["physical", "ranged", "area", "fire"], pick: "cluster", range: 330, radius: 135, count: 1, swing: true,
      power: 2.4, color: 0xff9440, sound: "ef_trapon",
      text: ["Throws a bomb at the largest group. The enemy at the center takes full damage, others 12%. Then four bomblets scatter, each dealing 8%. Extra bombs seek other groups.",
        "把炸彈丟進最密集的敵群，中央的敵人承受全額傷害，其餘 12% 並被炸飛；接著散出四顆子炸彈，各造成 8% 傷害。追加的炸彈會找別的敵群。"],
      cast(ctx) {
        const { point, origin, radius, count, form, around, decal, area, repeat, after, targets, ring, str, beam, sparks, shake, sound, visualOnly, random } = ctx;
        if (form) {
          const boom = (at, size, power, side) => {
            sound("ef_magnumbreak");
            ring(at, size, 0xffa24a, 420);
            str("str_meteor1", at, 1);
            sparks(at, "tex_pok1", { n: 12, tint: 0xffb060, size: 0.6 });
            shake(0.12, 3);
            area(at, focus(ctx, at, size, power, side), { knock: 40 }, size);
          };
          if (form === "a") {
            // 每次都彈向附近還沒炸過的敵人，沒有新的就回頭再炸。
            const seen = new Set();
            let from = origin, at = point;
            repeat(count + 3, 0.36, i => {
              if (i) {
                const near = around(at, 360).sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y)), next = near.find(e => !seen.has(e) && Math.hypot(e.x - at.x, e.y - at.y) > radius * 0.6) ?? near[0];
                if (next) { from = at; at = { x: next.x, y: next.y }; }
              }
              for (const e of around(at, radius * 0.6)) seen.add(e);
              beam(from, at, 0xffd08a, 8, 300);
              boom(at, radius, 0.35, 0.2);
            });
          }
          if (form === "b") {
            const n = count + 5, turn = random() * Math.PI, mines = Array.from({ length: n }, (_, k) => ({ x: origin.x + Math.cos(turn + k * Math.PI * 2 / n) * 105, y: origin.y + Math.sin(turn + k * Math.PI * 2 / n) * 105 }));
            for (const at of mines) { decal({ kind: "circle", x: at.x, y: at.y, r: 26 }, 8, 0xffb060); ring(at, 34, 0xffe0a0, 400); }
            repeat(32, 0.25, () => {
              const live = mines.findIndex(at => around(at, 70).length);
              if (live >= 0) boom(mines.splice(live, 1)[0], radius * 0.9, 0.5, 0.3);
            }, 0.4);
            // 時間到了還沒人踩的，自己爆掉。
            after(8.4, () => { for (const at of mines.splice(0)) boom(at, radius * 0.9, 0.5, 0.3); });
          }
          return;
        }
        const prey = targets(count, "cluster");
        const land = (at, power) => {
          sound("ef_magnumbreak");
          ring(at, radius, 0xffa24a, 420);
          str("str_meteor1", at, 1.1);
          sparks(at, "tex_pok1", { n: 14, tint: 0xffb060, size: 0.6 });
          shake(0.16, 4);
          if (!visualOnly) area(at, focus(ctx, at, radius, power, 0.12), { knock: 150 });
          const turn = random() * Math.PI;
          after(0.32, () => {
            for (let k = 0; k < 4; k++) {
              const a = turn + k * Math.PI / 2, spot = { x: at.x + Math.cos(a) * radius * 0.7, y: at.y + Math.sin(a) * radius * 0.7 };
              beam(at, spot, 0xffc070, 5, 200);
              ring(spot, radius * 0.5, 0xffc36b, 300);
              str(`str_firehit${1 + k % 3}`, spot, 0.9);
              area(spot, power * 0.08, {}, radius * 0.5);
            }
          });
        };
        repeat(count, 0.35, i => {
          const target = prey[i % Math.max(1, prey.length)], at = i && target && !target.dead ? { x: target.x, y: target.y } : point;
          beam(origin, at, 0xffd08a, 9, 380);
          after(0.22, () => land(at, i ? 0.6 : 1));
        });
      },
    },
    electric_shocker: {
      type: "control", tags: ["physical", "ranged", "area", "wind"], pick: "cluster", ground: true, range: 320, radius: 150, duration: 4,
      damage: 14, power: 2.4, color: 0xffe75a, sound: "ef_trapon",
      text: ["Plants an electric trap under the largest group. It holds regular enemies for 1.5 s, then shocks and slows everyone inside every half second for 4 s. The enemy nearest the coil takes full damage, others 12%.",
        "在最密集的敵群腳下埋設電網：先定住一般敵人 1.5 秒，之後 4 秒內每半秒電擊並緩速網內所有敵人。離線圈最近的敵人承受全額傷害，其餘 12%。"],
      cast(ctx) {
        const { game, point, radius, duration, mod, form, targets, hit, area, around, repeat, ring, decal, beam, str, sound, visualOnly } = ctx;
        const times = Math.max(1, Math.round(duration / 0.5)), numb = { slow: Math.max(1, mod.hit.slow ?? 0) };
        if (form === "a") {
          repeat(times, 0.5, i => {
            const at = { x: game.player.x, y: game.player.y };
            ring(at, radius, i % 2 ? 0xfff6b8 : 0xffe75a, 420);
            for (const e of around(at).slice(0, 5)) beam(at, e, i % 2 ? 0xfff6b8 : 0xffd936, 6, 300);
            if (i % 2 === 0) sound("ef_lightbolt");
            area(at, focus(ctx, at, radius, 0.8, 0.4), numb);
          });
          return;
        }
        if (form === "b") {
          repeat(times, 0.5, i => {
            let from = { x: game.player.x, y: game.player.y };
            for (const e of targets(4, "random", 460)) {
              beam(from, e, i % 2 ? 0xffffff : 0xffd936, 8, 260);
              str("str_lightning", e, 0.7);
              hit(e, 0.6, i ? numb : { stun: 1, stunChance: 1 });
              from = { x: e.x, y: e.y };
            }
            if (i % 2 === 0) sound("ef_lightbolt");
          });
          return;
        }
        decal({ kind: "circle", x: point.x, y: point.y, r: radius }, duration + 0.3);
        ring(point, radius, 0xfff2a0, 360);
        str("str_lightning", point, 1);
        repeat(Math.max(1, Math.round(duration / 0.5)), 0.5, i => {
          if (!visualOnly) for (const e of around(point).slice(0, 5)) beam(point, e, i % 2 ? 0xfff6b8 : 0xffd936, 6, 420);
          if (i % 2) ring(point, radius * 0.6, 0xffe75a, 260); else sound("ef_lightbolt");
          if (!visualOnly) area(point, focus(ctx, point, radius, 1, 0.12), i ? { slow: Math.max(1, mod.hit.slow ?? 0) } : { stun: 1.5, stunChance: 1 });
        });
      },
    },
    warg_strike: {
      type: "single", tags: ["physical", "ranged", "single", "neutral"], pick: "strongest", range: 420, radius: 90, count: 2,
      damage: 90, power: 0.85, color: 0xd9c8a4, sound: "wolf_attack",
      text: ["Your warg pounces on the strongest enemy and bites twice. Bites have a 20% chance to stun and deal 75% beside the prey. Basic hits shorten its cooldown by 0.15 s.",
        "座狼撲向最強的敵人連咬兩口，20% 機率暈眩，並波及旁邊的敵人造成 75% 傷害。普通攻擊命中會讓冷卻縮短 0.15 秒。"],
      cast({ game, enemy, point, origin, radius, count, mod, form, leap, area, repeat, targets, beam, sheet, slash, impact, sound, visualOnly }) {
        const prey = targets(form === "a" ? count + 4 : Math.ceil(count / 2), "strongest"), stunChance = 0.2 + (mod.hit.stunChance ?? 0);
        const bite = (at, side) => { for (const k of [-0.35, 0, 0.35]) slash(at, 46, side * 0.8 + k, 0xfff0d0, Math.PI * 0.8, 240); impact(at, 26, 0.8); };
        if (form === "a") {
          repeat(count + 4, 0.12, i => {
            let target = prey[i % Math.max(1, prey.length)];
            if (!target || target.dead) target = targets(1, "nearest")[0];
            if (!target) return;
            const at = { x: target.x, y: target.y }, side = i % 2 ? 1 : -1;
            if (i < 6) { beam(origin, at, 0xcbb58a, 12, 220); sheet("vagabond_wolf", { x: at.x + side * 34, y: at.y + 10 }, { action: "attack", add: false, ms: 460, scale: 1.05 }); }
            if (i % 2 === 0) sound("wolf_attack");
            bite(at, side);
            area(at, e => e === target ? 0.35 : 0.15, { stun: 1, stunChance });
          });
          return;
        }
        if (form === "b") {
          leap(enemy, 50);
          sheet("vagabond_wolf", { x: game.player.x, y: game.player.y + 14 }, { action: "attack", add: false, ms: 900, scale: 1.5 });
          repeat(count + 2, 0.2, i => {
            const at = { x: game.player.x, y: game.player.y }, angle = i * 1.6;
            bite({ x: at.x + Math.cos(angle) * 60, y: at.y + Math.sin(angle) * 60 }, i % 2 ? 1 : -1);
            if (i % 2 === 0) sound("wolf_attack");
            area(at, 0.2, { stun: 1, stunChance }, radius * 1.9);
          });
          return;
        }
        repeat(count, 0.2, i => {
          // 每隻座狼咬兩口；目標倒下就換最近的下一隻。
          let target = visualOnly ? null : prey[Math.floor(i / 2) % Math.max(1, prey.length)] ?? enemy;
          if (target?.dead) target = targets(1, "nearest")[0] ?? target;
          const at = target ? { x: target.x, y: target.y } : point, side = i % 2 ? 1 : -1;
          if (i % 2 === 0) {
            beam(origin, at, 0xcbb58a, 12, 220);
            sheet("vagabond_wolf", { x: at.x + side * 34, y: at.y + 10 }, { action: "attack", add: false, ms: 460, scale: 1.05 });
            if (i) sound("wolf_attack");
          }
          for (const k of [-0.35, 0, 0.35]) slash(at, 46, side * 0.8 + k, 0xfff0d0, Math.PI * 0.8, 240);
          impact(at, 26, 0.8);
          area(at, e => e === target ? 1 : 0.75, { stun: 1, stunChance });
        });
      },
    },
    aimed_bolt: {
      type: "projectile", tags: ["physical", "ranged", "pierce", "neutral"], pick: "strongest", range: 440, castTime: 0.4, count: 1, swing: true,
      power: 1.1, color: 0xfff1b0, sound: "hit_arrow",
      text: ["A heavy bolt through up to 3 enemies in line. Deals double damage to stunned or frozen enemies and +30% to slowed ones.",
        "瞄準後射出重箭，貫穿直線上最多 3 名敵人。目標暈眩或凍結時傷害加倍，緩速時 +30%。"],
      cast({ game, enemy, point, origin, scale, count, form, repeat, around, hit, line, beam, impact, ring, shake }) {
        const bonus = e => shocked(game, e) ? 2 : slowed(game, e) ? 1.3 : 1;
        if (form === "a") {
          // 每一跳找最近的其他敵人；只剩一隻時彈回同一隻，威力較低。
          let from = origin, target = enemy;
          repeat(6 + (count - 1) * 2, 0.11, i => {
            if (i && target) { const at = { x: target.x, y: target.y }, last = target; target = around(at, 340).filter(e => e !== last).sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y) + (Math.random() - 0.5) * 80)[0] ?? (last.dead ? null : last); }
            if (!target || target.dead) return;
            beam(from, target, i % 2 ? 0xffe08a : 0xfff7d0, 9, 260);
            impact(target, 30, 0.8);
            hit(target, bonus(target) * (i ? 0.2 : 0.6));
            from = { x: target.x, y: target.y };
          });
          return;
        }
        if (form === "b") {
          const length = 640, wide = 100 * scale, angle = Math.atan2(point.y - origin.y, point.x - origin.x);
          repeat(count, 0.22, () => {
            for (const side of [-0.3, 0, 0.3]) beam({ x: origin.x - Math.sin(angle) * wide * side, y: origin.y + Math.cos(angle) * wide * side }, { x: origin.x + Math.cos(angle) * length, y: origin.y + Math.sin(angle) * length }, side ? 0xffe08a : 0xffffff, side ? 12 : 24, 380);
            ring(origin, 70, 0xfff1b0, 300);
            shake(0.14, 5);
            line(point, length, wide, e => bonus(e) * 0.45, { knock: 120 });
          });
          return;
        }
        const reach = 520, angle = Math.atan2(point.y - origin.y, point.x - origin.x), cos = Math.cos(angle), sin = Math.sin(angle);
        const tip = { x: origin.x + cos * reach, y: origin.y + sin * reach };
        repeat(count, 0.16, i => {
          const side = i ? (i % 2 ? 16 : -16) : 0, start = { x: origin.x - sin * side, y: origin.y + cos * side };
          beam(start, { x: tip.x - sin * side, y: tip.y + cos * side }, i ? 0xffe08a : 0xfff7d0, i ? 9 : 14, 300);
          ring(origin, 46, 0xfff1b0, 240);
          shake(0.08, 3);
          const along = e => (e.x - origin.x) * cos + (e.y - origin.y) * sin;
          const line = around(origin, reach).filter(e => along(e) > -10 && Math.abs((e.y - origin.y) * cos - (e.x - origin.x) * sin) < 34 + e.def.radius * 0.5)
            .sort((a, b) => along(a) - along(b)).slice(0, 3);
          for (const e of line) {
            impact(e, 30, 1);
            hit(e, (shocked(game, e) ? 2 : slowed(game, e) ? 1.3 : 1) * (i ? 0.6 : 1), { knock: 60 });
          }
        });
      },
    },
  },
  talents: [
    {
      p0: "遊俠之眼", p1: "羽飾箭桿", p2: "獵鷹反應", p3: "精準瞄準", p4: "開闊視野", p5: "雙箭上弦", p6: "乘風步", p7: "獵物直覺", p8: "遊俠活力",
      s1a1: "追加箭雨", s1a2: "迅捷上弦", s1a3: "釘地箭雨", s1a4: "遼闊箭雨", s1af: "雙重箭雨",
      s1b1: "箭雨精通", s1b2: "穿心箭雨", s1b3: "標記箭雨", s1b4: "穩定連射", s1bf: "箭矢風暴",
      s2a1: "風息不止", s2a2: "清新微風", s2a3: "微風步伐", s2a4: "獵場戰吼", s2af: "永恆之風",
      s2b1: "掠食之風", s2b2: "銳利之風", s2b3: "風之節奏", s2b4: "疾行之風", s2bf: "陣風填裝",
    },
    {
      p0: "陷阱工具組", p1: "堅硬外殼", p2: "遊俠偽裝", p3: "絆索", p4: "野外急救", p5: "爆破範圍", p6: "陷阱師反應", p7: "陷阱師求生", p8: "厚實皮革",
      s1a1: "炸彈背袋", s1a2: "快速引信", s1a3: "燃燒彈", s1a4: "炸彈碎片", s1af: "燃燒地帶",
      s1b1: "高密度裝藥", s1b2: "震盪爆破", s1b3: "爆破印記", s1b4: "短引信", s1bf: "百萬噸炸彈",
      s2a1: "寬廣線圈", s2a2: "電容器", s2a3: "耗力電擊", s2a4: "暴露獵物", s2af: "過載湧流",
      s2b1: "充能電壓", s2b2: "靜電緩速", s2b3: "充電完畢", s2b4: "特斯拉線圈", s2bf: "靜電衝勁",
    },
    {
      p0: "座狼羈絆", p1: "大型獵物", p2: "利牙", p3: "遠射", p4: "座狼直覺", p5: "座狼疾行", p6: "穿透之眼", p7: "雙重狩獵", p8: "座狼毛皮",
      s1a1: "第二隻座狼", s1a2: "迅捷狼群", s1a3: "撕裂之牙", s1a4: "咬斷腳筋", s1af: "無盡狩獵",
      s1b1: "狼王之牙", s1b2: "兇殘撕咬", s1b3: "氣味標記", s1b4: "狼群首領", s1bf: "狼王突襲",
      s2a1: "分裂重箭", s2a2: "快速瞄準", s2a3: "釘身重箭", s2a4: "致殘重箭", s2af: "跳彈",
      s2b1: "沉重箭矢", s2b2: "要害瞄準", s2b3: "獵人印記", s2b4: "耐心瞄準", s2bf: "終結一箭",
    },
  ],
};
