// 修羅（武道家）：氣彈、連擊與霸體拳法。氣彈每 3 秒自然凝聚一顆，三條分支各有一招會把它們全部打出去。
import { hasThirdKit } from "./state.js";
const JOB = "sura", KI = "suraKi", KI_MAX = 5, KI_SECONDS = 3;
const SPENDERS = ["third_skynet_blow", "third_rampage_blaster", "third_tiger_cannon"];
const nextKi = new WeakMap();
const ki = game => game.buffs.get(KI)?.value ?? 0;

function gainKi(game, amount) {
  const holder = SPENDERS.find(id => game.weapons.some(w => w.id === id));
  const total = Math.min(KI_MAX, ki(game) + amount);
  if (holder && total > 0) game.addChargeBuff(KI, total, holder, KI_MAX, total);
}
/** 打出所有氣彈並回傳顆數；播放隊友畫面時一律當成滿氣彈，不動自己的氣彈。 */
function spendKi({ game, visualOnly }) {
  if (visualOnly) return KI_MAX;
  const spent = ki(game);
  game.buffs.delete(KI);
  return spent;
}
const polar = (at, angle, r) => ({ x: at.x + Math.cos(angle) * r, y: at.y + Math.sin(angle) * r });

export default {
  outfit: { hue: 24, saturation: 1.05, light: 0.98 },
  hooks: {
    tick(game) {
      if (!hasThirdKit(game, JOB)) return;
      const next = nextKi.get(game) ?? 0;
      // 時間可能因為接續遠征而倒退，所以也要檢查間隔是否合理。
      if (game.time < next && next - game.time <= KI_SECONDS) return;
      nextKi.set(game, game.time + KI_SECONDS);
      if (ki(game) < KI_MAX) gainKi(game, 1);
    },
  },
  skills: {
    skynet_blow: {
      type: "aoe", tags: ["physical", "melee", "area", "neutral"], self: true, range: 165, radius: 170, count: 3, swing: true,
      power: 0.27, color: 0xffc46b, sound: "hit_fist3",
      text: ["Three waves of blows hit everyone around you. The last wave releases your spirit spheres: +20% damage each.",
        "朝四面八方連打三波，每一波都打中身邊所有敵人。最後一波放出所有氣彈，每顆讓該波傷害 +20%。氣彈每 3 秒凝聚一顆，最多 5 顆。"],
      cast(ctx) {
        const { game, origin, radius, count, area, repeat, impact, slash, ring, sparks, shake, sound, visualOnly } = ctx;
        repeat(count, 0.2, i => {
          const at = visualOnly ? origin : { x: game.player.x, y: game.player.y }, last = i === count - 1;
          const fists = 6 + i * 2, turn = i * 0.45;
          for (let k = 0; k < fists; k++) impact(polar(at, turn + k * Math.PI * 2 / fists, radius * (0.45 + 0.4 * (k % 2))), 34, 0.85);
          slash(at, radius * (0.7 + 0.1 * Math.min(3, i)), turn * 2, 0xffc46b, Math.PI * 1.8, 260);
          if (i) sound(last ? "hit_fist4" : "hit_fist2");
          const spheres = last ? spendKi(ctx) : 0;
          if (spheres) {
            ring(at, radius, 0xffe9a8, 420);
            sparks(at, "tex_fury_current", { n: spheres * 2, tint: 0xffd27a, size: 0.4 });
            shake(0.12, 3);
          }
          area(at, (i < 3 ? 1 : 0.7) * (1 + 0.2 * spheres), last ? { knock: 90 } : {});
        });
      },
    },
    raising_dragon: {
      type: "buff", tags: ["buff", "physical", "neutral"], self: true, range: 320, duration: 12,
      color: 0xff9d3c, sound: "monk_fury",
      text: ["A dragon of ki coils around you: spheres filled to 5, Sky Net Blow ready at once, +8 haste and +6% damage for 12 s.",
        "龍形鬥氣纏身升空：氣彈立刻補滿 5 顆、天羅地網立刻冷卻完成，12 秒內冷卻加速 +8、傷害 +6%。"],
      cast({ game, origin, buff, ring, beam, sparks, sheet, visualOnly }) {
        ring(origin, 110, 0xff9d3c, 560);
        for (let k = 0; k < 10; k++) {
          const a = k * 0.75, r = 78 - k * 5;
          beam(polar(origin, a, r), polar(origin, a + 0.75, r - 5), k % 2 ? 0xffd27a : 0xff7a26, 12, 420 + k * 60);
        }
        sheet("fx_particle6", origin, { scale: 1.3, tint: 0xffb25a });
        sparks(origin, "tex_fury_super1", { n: 5, tint: 0xffd27a, ms: 1100, rise: 150, size: 0.5 });
        sparks(origin, "tex_alpha_center", { n: 14, tint: 0xff9d3c, ms: 900 });
        buff({ haste: 8, damage: 0.06 });
        if (visualOnly) return;
        gainKi(game, KI_MAX);
        const net = game.weapons.find(w => w.id === "third_skynet_blow");
        if (net) net.timer = Math.min(net.timer, 0.3);
      },
    },
    rampage_blaster: {
      type: "aoe", tags: ["physical", "melee", "area", "neutral"], ground: true, pick: "cluster", range: 300, radius: 165, count: 1,
      power: 0.42, color: 0x7fd4ff, sound: "ef_rageburst",
      text: ["Hurls every spirit sphere into the largest group and blows it apart. +12% damage per sphere. Extra blasts hit other groups for 60%.",
        "把所有氣彈丟進敵人最密集的地方引爆並炸飛四周，每顆氣彈傷害 +12%。追加的爆破會炸向其他敵群，威力 60%。氣彈每 3 秒凝聚一顆，最多 5 顆。"],
      cast(ctx) {
        const { game, point, origin, radius, count, area, targets, repeat, beam, ring, impact, sparks, str, shake, sound } = ctx;
        const power = 1 + 0.12 * spendKi(ctx), spots = targets(count, "cluster");
        repeat(count, 0.22, i => {
          const mob = spots[i] ?? spots[0], at = i && mob ? { x: mob.x, y: mob.y } : point;
          const from = i ? { x: game.player.x, y: game.player.y } : origin;
          for (let k = -2; k <= 2; k++) beam({ x: from.x + k * 9, y: from.y - Math.abs(k) * 8 }, { x: at.x + k * radius * 0.22, y: at.y + (k % 2) * 18 }, k % 2 ? 0xc9f0ff : 0x59b8ff, 11, 300);
          ring(at, radius, 0x7fd4ff, 420); ring(at, radius * 0.6, 0xffffff, 300);
          for (let k = 0; k < 7; k++) impact(polar(at, k * 0.9, radius * 0.55), 28, 1);
          str("str_dkhit", at, 1.4);
          sparks(at, "tex_fury_current", { n: 10, tint: 0x9fdcff, size: 0.45 });
          if (i) sound("ef_rageburst");
          shake(0.2, 5);
          area(at, power * (i ? 0.6 : 1), { knock: 210 });
        });
      },
    },
    howling_of_lion: {
      type: "control", tags: ["physical", "melee", "area", "neutral"], self: true, range: 215, radius: 235,
      damage: 38, power: 1, color: 0xffd76a, sound: "baphomet_breath",
      text: ["A lion's roar stuns regular enemies around you for 1.4 s and slows bosses. Every enemy hit condenses a spirit sphere.",
        "一聲獅子吼震懾身邊所有敵人：一般敵人暈眩 1.4 秒，首領緩速 3 秒。每震懾一名敵人就凝聚一顆氣彈。"],
      cast({ game, origin, radius, area, around, ring, str, beam, shake, visualOnly }) {
        [1, 0.8, 0.58, 0.36].forEach((k, i) => ring(origin, radius * k, i % 2 ? 0xfff2c4 : 0xffb93c, 620 - i * 110));
        for (let k = 0; k < 12; k++) beam(polar(origin, k * Math.PI / 6, 40), polar(origin, k * Math.PI / 6, radius), 0xffd76a, 5, 340);
        str("str_loud", origin, 1.4);
        shake(0.28, 6);
        if (!visualOnly) gainKi(game, around(origin).length);
        area(origin, 1, e => e.def.boss ? { slow: 6 } : { stun: 1.4, stunChance: 1, knock: 110 });
      },
    },
    tiger_cannon: {
      type: "single", tags: ["physical", "melee", "single", "burst", "neutral"], pick: "strongest", range: 190, radius: 95, count: 1, swing: true,
      power: 0.23, color: 0xff6a4a, sound: "hit_fist4",
      text: ["Burns 4% of your HP and every spirit sphere for one crushing blow to the strongest enemy. Up to +50% damage the more HP you miss, +6% per sphere; 35% splash.",
        "燃燒目前 HP 的 4% 與所有氣彈，對身邊最強的敵人轟出一擊。失去的 HP 越多傷害越高（最多 +50%），每顆氣彈再 +6%，並波及旁邊敵人 35%。追加的虎砲威力 50%。氣彈每 3 秒凝聚一顆，最多 5 顆。"],
      cast(ctx) {
        const { game, enemy, point, origin, radius, count, area, targets, repeat, beam, ring, impact, str, sparks, shake, sound, visualOnly } = ctx;
        const rage = 1 + 0.5 * Math.min(1, Math.max(0, 1 - game.hp / game.stats.maxHp)), power = rage * (1 + 0.06 * spendKi(ctx));
        if (!visualOnly && !game.god) game.hp = Math.max(1, game.hp * 0.96);
        repeat(count, 0.3, i => {
          const target = !visualOnly && (!enemy || enemy.dead) ? targets(1, "strongest")[0] : enemy;
          const at = target && !visualOnly ? { x: target.x, y: target.y } : point;
          const from = i ? { x: game.player.x, y: game.player.y } : origin;
          // 三道爪痕加上一記正拳，和其他職業的刺擊、斬擊區分。
          for (let k = -1; k <= 1; k++) beam({ x: at.x - 52 + k * 24, y: at.y - 58 }, { x: at.x + 34 + k * 24, y: at.y + 46 }, 0xff5a36, 13, 420);
          beam(from, at, 0xffc27a, 26, 300);
          ring(at, radius, 0xff6a4a, 460);
          impact(at, 34, 1.9);
          str("str_dkhit", at, 1.7);
          sparks(at, "tex_pok1", { n: 14, tint: 0xff8a5a, size: 0.55 });
          if (i) sound("hit_fist4");
          shake(0.24, 7);
          area(at, e => (e === target ? 1 : 0.35) * power * (i ? 0.5 : 1), { knock: 120 });
        });
      },
    },
    knuckle_arrow: {
      type: "projectile", tags: ["physical", "melee", "projectile", "pierce", "neutral"], range: 340, length: 430, width: 70, count: 1, swing: true,
      power: 0.7, color: 0xffe28a, sound: "hit_fist1",
      text: ["A fist of ki flies through 3 enemies and hurls them far back; your pierce chance may carry it further. Bosses cannot be thrown and take 30% more.",
        "打出一記飛行氣拳，貫穿 3 名敵人並把他們遠遠擊退；投射物貫穿率越高，越有機會繼續穿過後面的敵人。擊退不了的首領改為多受 30% 傷害。"],
      cast(ctx) {
        const { game, point, origin, count, scale, skill, hit, around, targets, repeat, beam, impact, ring, sparks, sound, random } = ctx;
        const aims = targets(count, "nearest");
        repeat(count, 0.14, i => {
          const mob = aims[i] ?? aims[0], at = i && mob ? mob : point;
          const angle = Math.atan2(at.y - origin.y, at.x - origin.x), tip = polar(origin, angle, skill.length);
          beam(origin, tip, 0xffd05a, 24, 340); beam(origin, tip, 0xffffff, 9, 300);
          for (const r of [0.3, 0.6, 0.9]) ring(polar(origin, angle, skill.length * r), 26 + r * 16, 0xffe28a, 300);
          sparks(at, "tex_fury_current", { n: 6, tint: 0xffd98a, size: 0.35 });
          if (i) sound("hit_fist2");
          const row = around(origin, skill.length).map(e => {
            const x = e.x - origin.x, y = e.y - origin.y;
            return { e, along: x * Math.cos(angle) + y * Math.sin(angle), side: Math.abs(y * Math.cos(angle) - x * Math.sin(angle)) };
          }).filter(m => m.along >= -20 && m.side <= skill.width * scale / 2 + m.e.def.radius * 0.5).sort((a, b) => a.along - b.along);
          for (const [n, { e }] of row.entries()) {
            if (n >= 3 && random() >= game.stats.pierceChance) break;
            impact(e, 32, 1.1);
            hit(e, e.def.boss ? 1.3 : 1, { knock: 300 });
          }
        });
      },
    },
  },
  talents: [
    {
      p0: "修羅專注", p1: "鐵拳", p2: "修羅節奏", p3: "修羅怒氣", p4: "開闊架式", p5: "連環雙拳", p6: "閃電迴避", p7: "阿修羅意志", p8: "修羅之軀",
      s1a1: "追加拳波", s1a2: "迅捷連掌", s1a3: "震懾掌", s1a4: "天網恢恢", s1af: "旋風腿",
      s1b1: "羅網精通", s1b2: "點穴", s1b3: "破綻連打", s1b4: "沉穩架式", s1bf: "天崩地裂",
      s2a1: "綿長吐納", s2a2: "蟠龍", s2a3: "雷光步", s2a4: "龍魂", s2af: "無盡升龍",
      s2b1: "龍爪", s2b2: "龍瞳", s2b3: "龍脈", s2b4: "龍翼", s2bf: "雷光閃",
    },
    {
      p0: "柔和之觸", p1: "鋼鐵體格", p2: "修羅殘影", p3: "遠播獅吼", p4: "心如止水", p5: "大地架式", p6: "雄獅凝視", p7: "獅子之心", p8: "雄獅皮毛",
      s1a1: "二次爆破", s1a2: "急速聚氣", s1a3: "灼燒真氣", s1a4: "氣勁震波", s1af: "震地餘波",
      s1b1: "凝實真氣", s1b2: "震盪真氣", s1b3: "真氣烙印", s1b4: "短促呼吸", s1bf: "狂暴超載",
      s2a1: "宏亮獅吼", s2a2: "急促獅吼", s2a3: "奪氣獅吼", s2a4: "駭人獅吼", s2af: "咒縛圓陣",
      s2b1: "雷鳴獅吼", s2b2: "沉重獅吼", s2b3: "戰意獅吼", s2b4: "迴盪獅吼", s2bf: "雄獅衝鋒",
    },
    {
      p0: "猛虎之魂", p1: "全力加速", p2: "虎爪", p3: "飛拳", p4: "猛虎直覺", p5: "虎步", p6: "穿透真氣", p7: "瞬連擊", p8: "虎皮",
      s1a1: "連環虎砲", s1a2: "速發虎砲", s1a3: "震懾虎砲", s1a4: "擴散虎砲", s1af: "羅剎再臨",
      s1b1: "重裝虎砲", s1b2: "猛虎要害", s1b3: "猛虎標記", s1b4: "伏虎", s1bf: "天下無敵",
      s2a1: "雙重氣拳", s2a2: "迅捷氣拳", s2a3: "震懾氣拳", s2a4: "癱瘓氣拳", s2af: "雙龍連打",
      s2b1: "沉重氣拳", s2b2: "要害氣拳", s2b3: "獵手之拳", s2b4: "蓄勢之拳", s2bf: "破碎之肘",
    },
  ],
};
