// 大主教（祭司）：聖光、祈禱與聖樹。治療與增益會分給隊友；沒有隊友時靠聖光自己打。
import { sharePartyHealingZone, skillHealing, hasInjuredPartyMate } from "../../../standalone-party-healing.js";

const UNDEAD = { undeadMult: 1.4 };
/** 範圍技的傷害分配：離中心最近的敵人承受全部，其餘只吃 side，避免敵人一多就過強。 */
const focus = ({ around }, at, size, power, side) => {
  const main = around(at, size).reduce((best, e) => !best || Math.hypot(e.x - at.x, e.y - at.y) < Math.hypot(best.x - at.x, best.y - at.y) ? e : best, null);
  return e => e === main ? power : power * side;
};
/** 隊伍增益不覆蓋身上更強的同種增益。 */
function shareBuff({ game, buff, visualOnly }, effects, options) {
  if (visualOnly) return;
  const before = Object.keys(effects).map(key => [key, game.buffs.get(key)]).filter(([, b]) => b?.until > game.time);
  buff(effects, { ...options, party: true });
  for (const [key, old] of before) if (old.value > game.buffs.get(key).value) game.buffs.set(key, old);
}
/** 天上落下的光柱。 */
function pillar({ beam, ring, impact }, at, width = 20, color = 0xfff3b0) {
  beam({ x: at.x, y: at.y - 330 }, at, color, width, 420);
  ring(at, 44, 0xffffff, 260);
  impact(at, 20, 0.9);
}

export default {
  outfit: { hue: 46, saturation: 0.55, light: 1.12 },
  skills: {
    adoramus: {
      type: "aoe", tags: ["magic", "area", "holy"], pick: "cluster", ground: true, range: 340, radius: 135, count: 4,
      power: 0.2, color: 0xfff0a0, sound: "ef_signum",
      text: ["Four columns of holy light fall on the largest group, blinding and slowing it. The enemy at the center takes full damage, others 30%. Each column burns hotter than the last; undead take +40%.",
        "四道聖光接連降在最密集的敵群，使其致盲並緩速，後面的光柱威力逐道提高。中央的敵人承受全額傷害，其餘 30%。不死系受到的傷害 +40%。"],
      cast(ctx) {
        const { game, origin, point, radius, scale, count, mod, form, targets, line, area, repeat, ring, decal, sheet, random } = ctx;
        const holy = { ...UNDEAD, blind: 1 + (mod.hit.blind ?? 0), slow: 1 };
        if (form === "a") {
          const prey = targets(count + 2, "cluster"), used = [], spots = [];
          // 先挑彼此離得夠遠的敵群，不夠再重複。
          for (const e of prey.concat(targets(20, "random"))) if (used.every(o => Math.hypot(o.x - e.x, o.y - e.y) > radius * 0.8)) used.push(e);
          for (let i = 0; i < count + 2; i++) spots.push(used[i % Math.max(1, used.length)]);
          repeat(count + 2, 0.14, i => {
            const e = spots[i], at = e ? { x: e.x, y: e.y } : point;
            pillar(ctx, at, 34);
            ring(at, radius, i % 2 ? 0xffffff : 0xffe680, 340);
            area(at, focus(ctx, at, radius, 0.9, 0.45), holy);
          });
          return;
        }
        if (form === "b") {
          const length = 330 * scale, turn = random() * Math.PI / 2;
          repeat(count, 0.24, i => {
            const at = { x: game.player.x, y: game.player.y };
            pillar(ctx, at, 26);
            for (let k = 0; k < 4; k++) {
              const a = turn + i * Math.PI / 8 + k * Math.PI / 2;
              ctx.beam(at, { x: at.x + Math.cos(a) * length, y: at.y + Math.sin(a) * length }, k % 2 ? 0xffffff : 0xffe680, 22, 320);
              line({ x: origin.x + Math.cos(a) * 100, y: origin.y + Math.sin(a) * 100 }, length, 95 * scale, 0.7, holy);
            }
          });
          return;
        }
        decal({ kind: "circle", x: point.x, y: point.y, r: radius }, count * 0.28 + 0.3);
        sheet("fx_angelfeather", point, { ms: 900, scale: 1 });
        repeat(count, 0.28, i => {
          const a = random() * Math.PI * 2;
          pillar(ctx, { x: point.x + Math.cos(a) * radius * 0.35, y: point.y + Math.sin(a) * radius * 0.35 }, 30);
          ring(point, radius, i % 2 ? 0xffffff : 0xffe680, 340);
          if (!ctx.visualOnly) area(point, focus(ctx, point, radius, i < 4 ? 0.85 + i * 0.1 : 0.7, 0.3), { ...UNDEAD, blind: 1 + (mod.hit.blind ?? 0), slow: 1 });
        });
      },
    },
    lauda_ramus: {
      type: "buff", tags: ["buff", "magic", "holy"], self: true, range: 420, duration: 12,
      color: 0xffe9a8, sound: "ef_angelus",
      text: ["A hymn for the whole party: +13% damage and 25% faster casting for 12 s. You also take 6% less damage and shake off slows.",
        "為全隊獻唱 12 秒：傷害 +13%、詠唱加快 25%。自己受到的傷害 −6%，並解除緩速。"],
      cast(ctx) {
        const { game, origin, buff, ring, str, sheet, sparks, visualOnly } = ctx;
        ring(origin, 150, 0xffe9a8, 700);
        str("str_angelus", origin, 1);
        sheet("fx_angelwing", origin, { ms: 900, scale: 0.8 });
        sparks(origin, "tex_alpha_center", { n: 14, tint: 0xfff2c4, ms: 1000 });
        if (visualOnly) return;
        game.buffs.delete("slow");
        shareBuff(ctx, { blessing: 0.13, castHaste: 0.25 });
        buff({ reduction: 0.06 });
      },
    },
    judex: {
      type: "single", tags: ["magic", "single", "burst", "holy"], pick: "strongest", range: 380, radius: 100, count: 3,
      power: 0.17, color: 0xfff6c8, sound: "ef_signum",
      text: ["Three rays of judgement strike the strongest enemy and deal half damage around it. When the target falls, the next ray judges another. Undead take +40%.",
        "三道審判之光劈向最強的敵人，並對周圍造成一半傷害。目標倒下後，剩下的光會改審判下一個。不死系受到的傷害 +40%。"],
      cast(ctx) {
        const { enemy, point, radius, count, form, around, after, ring, shake, area, repeat, targets, str, sound, visualOnly } = ctx;
        if (form === "a") {
          const judged = new Set();
          let now = enemy, from = null;
          repeat(count + 3, 0.13, i => {
            if (i) { const at = from ?? point, near = around(at, 380).sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y)); now = near.find(e => !judged.has(e)) ?? near[0]; }
            if (!now || now.dead) return;
            judged.add(now);
            const at = { x: now.x, y: now.y }, main = now;
            if (from) ctx.beam(from, at, 0xfff0b0, 8, 260);
            pillar(ctx, at, 16, 0xfffbe0);
            str("str_holyhit", at, 1);
            if (i % 2) sound("ef_signum");
            area(at, e => e === main ? 0.8 : 0.4, UNDEAD, radius);
            from = at;
          });
          return;
        }
        if (form === "b") {
          ring(point, radius * 1.7, 0xfff0b0, 800);
          after(0.8, () => {
            const at = enemy && !enemy.dead ? { x: enemy.x, y: enemy.y } : point;
            pillar(ctx, at, 90, 0xfffbe0);
            for (const k of [1, 0.65, 0.35]) ring(at, radius * 1.7 * k, 0xffffff, 520);
            str("str_holyhit", at, 2.2);
            sound("ef_signum");
            shake(0.25, 6);
            area(at, e => count * (e === enemy ? 1.1 : 0.75), UNDEAD, radius * 1.7);
          });
          return;
        }
        let target = enemy, at = point;
        repeat(count, 0.17, i => {
          if (!visualOnly && (!target || target.dead)) target = targets(1, "strongest")[0] ?? target;
          if (!visualOnly && target) at = { x: target.x, y: target.y };
          pillar(ctx, at, 16, 0xfffbe0);
          str("str_holyhit", at, 1);
          if (i) sound("ef_signum");
          area(at, e => (e === target ? 1 : 0.5) * (i < 3 ? 1 : 0.7), UNDEAD, radius);
        });
      },
    },
    oratio: {
      type: "control", tags: ["magic", "area", "holy"], pick: "cluster", ground: true, range: 340, radius: 175,
      damage: 18, power: 1, color: 0xd9c8ff, sound: "ef_blessing",
      text: ["A prayer over the largest group: for 6 s they take 10% more damage from everyone, and they are slowed for 2 s.",
        "對最密集的敵群祈禱：6 秒內任何人對他們造成的傷害 +10%，並緩速 2 秒。"],
      cast({ point, radius, mod, area, ring, decal, str, beam, sparks }) {
        decal({ kind: "circle", x: point.x, y: point.y, r: radius }, 1.6);
        for (const k of [1, 0.7, 0.4]) ring(point, radius * k, k === 0.7 ? 0xffffff : 0xcbb4ff, 700 - k * 200);
        str("str_holyhit", point, 1.6);
        beam({ x: point.x, y: point.y - 90 }, { x: point.x, y: point.y + 70 }, 0xe8dcff, 14, 900);
        beam({ x: point.x - 55, y: point.y - 40 }, { x: point.x + 55, y: point.y - 40 }, 0xe8dcff, 14, 900);
        sparks(point, "tex_magic_violet", { n: 10, tint: 0xe2d4ff, ms: 1000, size: 0.45 });
        area(point, 1, { ...UNDEAD, mark: 0.1, markTime: 6, slow: 2 + (mod.hit.slow ?? 0) });
      },
    },
    epiclesis: {
      type: "zone", tags: ["magic", "area", "persistent", "holy"], self: true, range: 300, radius: 185, duration: 10,
      damage: 20, power: 1, color: 0x9ff0a0, sound: "ef_angelus",
      text: ["Calls down a sacred tree where you stand for 10 s. Every second it heals you and allies beneath it for 1.6% max HP and burns enemies with holy light; the closest takes full damage, others 40%.",
        "在原地降下聖樹 10 秒。每秒替樹下的自己與隊友回復 1.6% 最大 HP，並以聖光灼燒範圍內的敵人：離樹最近的承受全額傷害，其餘 40%。"],
      cast(ctx) {
        const { game, id, origin, radius, duration, mod, form, targets, hit, beam, area, repeat, ring, decal, sheet, str, sparks, visualOnly } = ctx;
        if (form === "a") {
          const life = skillHealing(game, game.stats.maxHp * 0.012 * Math.min(2, 1 + mod.dmg));
          repeat(Math.max(1, Math.round(duration * 2)), 0.5, i => {
            const at = { x: game.player.x, y: game.player.y };
            sheet("live_peach_tree", { x: at.x, y: at.y - 48 }, { action: "idle", loops: 99, ms: 540, scale: 1.5, tint: 0xb8ffc0 });
            ring(at, radius, i % 2 ? 0xffffff : 0x9ff0a0, 480);
            if (i % 2 === 0) { if (game.hp < game.stats.maxHp) game.healPlayer(life); sharePartyHealingZone(game, id, at.x, at.y, radius, life); }
            area(at, focus(ctx, at, radius, 0.5, 0.4), UNDEAD);
          }, 0);
          return;
        }
        if (form === "b") repeat(Math.max(1, Math.round(duration)) * 3, 1 / 3, i => {
          const list = game.enemiesInRadius(origin.x, origin.y, 420).filter(e => !e.dead && e.hiddenUntil <= game.time).sort((a, b) => Math.hypot(a.x - origin.x, a.y - origin.y) - Math.hypot(b.x - origin.x, b.y - origin.y));
          const target = list[i % Math.min(3, list.length)];
          if (!target) return;
          beam({ x: origin.x, y: origin.y - 90 }, target, i % 2 ? 0xffffff : 0xc9ffc0, 9, 240);
          str("str_holyhit", target, 0.7);
          hit(target, 0.8, UNDEAD);
        }, 0.3);
        decal({ kind: "circle", x: origin.x, y: origin.y, r: radius }, duration);
        // 發光的半透明樹影，站在角色後方，不擋住戰場。
        sheet("live_peach_tree", { x: origin.x, y: origin.y - 48 }, { action: "idle", loops: 99, ms: duration * 1000, scale: 1.7, tint: 0xb8ffc0 });
        sheet("fx_leaf", origin, { ms: 1400, scale: 1.4 });
        str("str_angelus", origin, 1);
        const amount = visualOnly ? 0 : skillHealing(game, game.stats.maxHp * 0.016 * Math.min(2, 1 + mod.dmg));
        repeat(Math.max(1, Math.round(duration)), 1, i => {
          ring(origin, radius, i % 2 ? 0xffffff : 0x9ff0a0, 620);
          if (i % 2 === 0) sparks(origin, "tex_alpha_center", { n: 8, tint: 0xc9ffc0, ms: 900 });
          if (visualOnly) return;
          if (Math.hypot(game.player.x - origin.x, game.player.y - origin.y) <= radius && game.hp < game.stats.maxHp) game.healPlayer(amount);
          sharePartyHealingZone(game, id, origin.x, origin.y, radius, amount);
          area(origin, focus(ctx, origin, radius, 1, 0.4), UNDEAD);
        }, 0);
      },
    },
    highness_heal: {
      type: "aoe", tags: ["magic", "area", "holy"], self: true, range: 200, radius: 210, duration: 8, noRepeat: true,
      damage: 62, power: 1, color: 0xb8ffc8, sound: "heal",
      text: ["Heals you and nearby allies for 14% max HP, then keeps regenerating for 8 s. The light also burns enemies around you; the closest takes full damage, others 60%. If nobody is hurt, only the light is spent and half the cooldown is refunded.",
        "替自己與附近隊友回復 14% 最大 HP，之後 8 秒持續恢復；聖光同時灼燒周圍的敵人，最近的承受全額傷害，其餘 60%。沒有人受傷時只放出聖光，並返還一半冷卻。"],
      cast(ctx) {
        const { game, weapon, origin, radius, form, buff, repeat, heal, area, after, ring, str, sheet, sparks, visualOnly } = ctx;
        ring(origin, radius, 0xb8ffc8, 520);
        ring(origin, radius * 0.6, 0xffffff, 420);
        str("str_angelus", origin, 1.1);
        sheet("fx_angelfeather", origin, { ms: 900 });
        sparks(origin, "tex_alpha_center", { n: 14, tint: 0xc9ffd6, ms: 1000 });
        if (visualOnly) return;
        if (game.hp < game.stats.maxHp * 0.8 || hasInjuredPartyMate(game, radius)) {
          heal(0.14);
          shareBuff(ctx, { regen: game.stats.maxHp * 0.006 });
        } else after(0.05, () => { weapon.timer *= 0.5; });
        if (form === "a") {
          repeat(3, 0.28, i => {
            const size = radius * (0.8 + i * 0.4);
            ring(origin, size, i % 2 ? 0xffffff : 0xb8ffc8, 520);
            area(origin, focus(ctx, origin, size, 0.7, 0.6), UNDEAD, size);
          });
          return;
        }
        if (form === "b") {
          buff({ reduction: 0.2 }, { seconds: 6 });
          repeat(6, 1, i => {
            const at = { x: game.player.x, y: game.player.y };
            ring(at, radius, i % 2 ? 0xffffff : 0xb8ffc8, 620);
            sparks(at, "tex_alpha_center", { n: 6, tint: 0xc9ffd6, ms: 700 });
            area(at, focus(ctx, at, radius, 0.6, 0.5), UNDEAD);
          });
          return;
        }
        area(origin, focus(ctx, origin, radius, 1, 0.6), UNDEAD);
      },
    },
  },
  talents: [
    {
      p0: "主教洞見", p1: "聖詠節奏", p2: "聖歌精通", p3: "聖光輝耀", p4: "寬廣詩班", p5: "迴響詩篇", p6: "聖潔步伐", p7: "惡魔剋星", p8: "主教活力",
      s1a1: "追加光柱", s1a2: "迅捷讚頌", s1a3: "眩目聖光", s1a4: "遼闊讚頌", s1af: "雙重讚頌",
      s1b1: "讚頌精通", s1b2: "穿透聖光", s1b3: "罪人烙印", s1b4: "沉穩詩篇", s1bf: "崇高讚頌",
      s2a1: "餘韻聖歌", s2a2: "嶄新詩節", s2a3: "輕盈光步", s2a4: "鼓舞聖歌", s2af: "無盡聖歌",
      s2b1: "勇氣聖歌", s2b2: "狂熱聖歌", s2b3: "急促詩節", s2b4: "疾行聖歌", s2bf: "安可聖歌",
    },
    {
      p0: "審判者之眼", p1: "法槌", p2: "判決節奏", p3: "嚴厲判決", p4: "寬廣法庭", p5: "雙重判決", p6: "法庭守護", p7: "諸王審判", p8: "法庭活力",
      s1a1: "追加判決", s1a2: "快速審理", s1a3: "震懾判決", s1a4: "擴大審判", s1af: "眾人審判",
      s1b1: "重刑", s1b2: "無情法官", s1b3: "罪之印記", s1b4: "耐心法官", s1bf: "最後審判",
      s2a1: "廣域祈禱", s2a2: "快速祈禱", s2a3: "削弱祈禱", s2a4: "沉重祈禱", s2af: "不息祈禱",
      s2b1: "熾熱祈禱", s2b2: "致盲祈禱", s2b3: "熱誠祈禱", s2b4: "擴散祈禱", s2bf: "狂信者",
    },
    {
      p0: "林地守護者", p1: "樹皮肌膚", p2: "溫柔之光", p3: "生命樹液", p4: "樹冠", p5: "樹根步伐", p6: "神聖樹皮", p7: "青翠心靈", p8: "林地活力",
      s1a1: "寬廣樹冠", s1a2: "迅速萌芽", s1a3: "神聖樹根", s1a4: "纏繞樹根", s1af: "長青之林",
      s1b1: "神聖荊棘", s1b2: "烙印樹根", s1b3: "尖銳荊棘", s1b4: "耐心成長", s1bf: "世界之樹",
      s2a1: "快速復甦", s2a2: "廣域復甦", s2a3: "持久恢復", s2a4: "優雅步伐", s2af: "急速復甦",
      s2b1: "灼熱治癒", s2b2: "震懾之光", s2b3: "治癒者之怒", s2b4: "遼闊之光", s2bf: "至高審判",
    },
  ],
};
