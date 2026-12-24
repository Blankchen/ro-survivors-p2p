// 宮廷樂師（男）／浪姬舞者（女）：同一套技能與數值，男性撥弦、女性揮鞭起舞，畫面與音效不同。
const SONG = [0xffd76a, 0x8fd8ff, 0xb8f59a], DANCE = [0xff8fc8, 0xd9a0ff, 0xffd0a0];
/** 戰鬥中的角色沒有性別欄位，改看身體圖集第一格的錨點：女性（詩人與舞孃系）60～61，男性 63～64。隊友也適用。 */
export const isDancer = player => (player?.sprite?.sheets?.body?.frames?.[0]?.oy ?? 64) < 62;
const palette = game => isDancer(game.player) ? DANCE : SONG;

/** 演出動作：樂師的弦波，或舞者的鞭花。 */
function perform({ game, origin, slash, beam, ring }, size, color) {
  if (isDancer(game.player)) {
    slash(origin, size, 0, color, Math.PI * 2.3, 460);
    slash(origin, size * 0.6, Math.PI, 0xffffff, Math.PI * 2, 380);
  } else {
    ring(origin, size, color, 420);
    for (let k = -2; k <= 2; k++) beam({ x: origin.x - size * 0.7, y: origin.y + k * 11 }, { x: origin.x + size * 0.7, y: origin.y + k * 11 }, k % 2 ? 0xffffff : color, 3, 360);
  }
}
/** 範圍技的傷害分配：離中心最近的敵人承受全部，其餘只吃 side，避免敵人一多就過強。 */
const nearest = (list, at) => list.reduce((best, e) => !best || Math.hypot(e.x - at.x, e.y - at.y) < Math.hypot(best.x - at.x, best.y - at.y) ? e : best, null);
const focus = ({ around }, at, size, power, side) => { const main = nearest(around(at, size), at); return e => e === main ? power : power * side; };

/** 隊伍增益不覆蓋身上更強的同種增益。 */
function shareBuff({ game, buff, visualOnly }, effects, options) {
  if (visualOnly) return;
  const before = Object.keys(effects).map(key => [key, game.buffs.get(key)]).filter(([, b]) => b?.until > game.time);
  buff(effects, { ...options, party: true });
  for (const [key, old] of before) if (old.value > game.buffs.get(key).value) game.buffs.set(key, old);
}

export default {
  names: { m: { en: "Minstrel", zh: "宮廷樂師" }, f: { en: "Wanderer", zh: "浪姬舞者" } },
  outfit: { hue: 292, saturation: 0.85, light: 1.04 },
  skills: {
    severe_rainstorm: {
      type: "aoe", tags: ["physical", "ranged", "area", "neutral"], pick: "cluster", ground: true, range: 340, radius: 115, count: 10, swing: true,
      power: 0.21, color: 0xffd76a, sound: "arrowstorm",
      text: ["Ten quick waves of arrows pour from a storm cloud that drifts after the nearest enemies. The enemy at its center takes full damage, others 20%.",
        "召來一團箭雨雲，連續降下十波箭矢；雨雲會慢慢飄向最近的敵人。雲心下的敵人承受全額傷害，其餘 20%。"],
      cast(ctx) {
        const { game, point, radius, count, area, repeat, ring, beam, sound, random, visualOnly } = ctx, colors = palette(game), at = { ...point };
        const pour = i => {
          for (let k = 0; k < 3; k++) {
            const a = random() * Math.PI * 2, r = Math.sqrt(random()) * radius * 0.9, tip = { x: at.x + Math.cos(a) * r, y: at.y + Math.sin(a) * r };
            beam({ x: tip.x + 30, y: tip.y - 230 }, tip, colors[(i + k) % 3], 4, 230 + random() * 120);
          }
        };
        if (visualOnly) for (let i = 1; i < 4; i++) pour(i);
        repeat(count, 0.17, i => {
          if (i) {
            const near = game.enemiesInRadius(at.x, at.y, radius * 2.2).filter(e => !e.dead && !e.removed).sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y))[0];
            const d = near ? Math.hypot(near.x - at.x, near.y - at.y) : 0;
            if (d > 1) { const step = Math.min(d, 14); at.x += (near.x - at.x) / d * step; at.y += (near.y - at.y) / d * step; }
          }
          pour(i);
          if (i % 2 === 0) ring(at, radius, colors[i / 2 % 3], 300);
          if (i % 4 === 3) sound("hit_arrow");
          if (!visualOnly) area(at, focus(ctx, at, radius, 1, 0.2));
        });
      },
    },
    windmill_rush: {
      type: "buff", tags: ["buff", "physical", "neutral"], self: true, range: 420, duration: 14,
      color: 0xffc85a, sound: "ef_blessing",
      text: ["A marching song: the whole party deals +12% damage for 14 s. You also gain +3% damage and +8% movement speed.",
        "奏起進行曲，全隊 14 秒內傷害 +12%；自己另外獲得傷害 +3%、移動速度 +8%。"],
      cast(ctx) {
        const { game, origin, buff, str, slash, sparks } = ctx, colors = palette(game);
        perform(ctx, 120, colors[0]);
        // 風車：三片轉動的葉片。
        for (let k = 0; k < 3; k++) slash(origin, 88, k * Math.PI * 2 / 3, colors[k], Math.PI * 0.55, 700);
        str("str_loud", origin, 0.9);
        sparks(origin, "tex_alpha_center", { n: 10, tint: colors[0], ms: 1000 });
        shareBuff(ctx, { blessing: 0.12 });
        buff({ damage: 0.03, speed: 0.08 });
      },
    },
    great_echo: {
      type: "aoe", tags: ["physical", "ranged", "area", "neutral"], self: true, range: 190, radius: 230, count: 3,
      power: 3, color: 0x8fd8ff, sound: "mc_loud",
      text: ["Three sound waves roll outward, each reaching farther. An enemy hit again by the same echo takes +30% per earlier wave, and takes +10% damage from everyone for 4 s. The nearest enemy takes full damage, others 30%.",
        "連續放出三道聲波，一道比一道遠。同一次施放中重複被打中的敵人，每道多受 30% 傷害；4 秒內受到的所有傷害 +10%。最近的敵人承受全額傷害，其餘 30%。"],
      cast(ctx) {
        const { game, origin, radius, count, mod, area, around, hit, repeat, ring, str, shake, visualOnly } = ctx, colors = palette(game), heard = new Map();
        perform(ctx, 80, colors[1]);
        str("str_loud", origin, 1.2);
        repeat(count, 0.3, i => {
          const at = visualOnly ? origin : { x: game.player.x, y: game.player.y }, reach = radius * Math.min(1, 0.6 + 0.2 * i);
          ring(at, reach, colors[i % 3], 520);
          ring(at, reach * 0.7, 0xffffff, 420);
          shake(0.08, 2);
          if (visualOnly) return;
          const listeners = around(at, reach), main = nearest(listeners, at);
          for (const e of listeners) {
            const times = heard.get(e) ?? 0;
            heard.set(e, times + 1);
            hit(e, (e === main ? 1 : 0.3) * (1 + 0.3 * Math.min(3, times)), { mark: 0.1 + (mod.hit.mark ?? 0), markTime: 4, knock: 40 }, at);
          }
        });
      },
    },
    frigg_song: {
      type: "buff", tags: ["buff", "physical", "neutral"], self: true, allowWithoutEnemy: true, range: 420, duration: 14, radius: 320,
      color: 0xffb8dc, sound: "heal",
      text: ["A gentle song heals you and nearby allies for 8% max HP and keeps restoring health for 14 s. You also take 8% less damage.",
        "溫柔的歌聲替自己與附近隊友回復 8% 最大 HP，並在 14 秒內持續恢復；自己受到的傷害 −8%。"],
      cast(ctx) {
        const { game, origin, buff, heal, ring, sheet, sparks, visualOnly } = ctx, colors = palette(game);
        perform(ctx, 110, colors[2]);
        ring(origin, 240, 0xffd9ec, 900);
        sheet("fx_blessing", origin, { ms: 1000, scale: 1 });
        sparks(origin, "tex_alpha_center", { n: 14, tint: 0xffc4e2, ms: 1200 });
        if (visualOnly) return;
        heal(0.08);
        shareBuff(ctx, { regen: game.stats.maxHp * 0.008 });
        buff({ reduction: 0.08 });
      },
    },
    reverberation: {
      type: "aoe", tags: ["physical", "ranged", "area", "neutral"], pick: "cluster", ground: true, range: 340, radius: 140, count: 2,
      damage: 60, power: 0.85, color: 0xc8a0ff, sound: "bell_ding",
      text: ["Plants a humming instrument in the largest group. Its first burst drags enemies in and may stun them (20%); the last one deals +40% and blows them away. The enemy beside it takes full damage, others 35%.",
        "在最密集的敵群中放下共鳴樂器。前面的音爆把敵人拉進中心，20% 機率暈眩；最後一次傷害 +40% 並把敵人炸開。離樂器最近的敵人承受全額傷害，其餘 35%。"],
      cast(ctx) {
        const { game, point, radius, count, mod, area, repeat, ring, decal, str, beam, sound, shake, visualOnly } = ctx, colors = palette(game);
        const gap = 0.5, stunChance = 0.2 + (mod.hit.stunChance ?? 0);
        decal({ kind: "circle", x: point.x, y: point.y, r: radius }, count * gap + 0.2, colors[0]);
        for (const k of [-10, 0, 10]) beam({ x: point.x + k, y: point.y + 24 }, { x: point.x + k, y: point.y - 70 }, colors[1], 4, 420);
        if (visualOnly) str("str_loud", point, 1.2);
        repeat(count, gap, i => {
          const last = i === count - 1;
          ring(point, last ? radius : radius * 0.9, colors[i % 3], last ? 480 : 300);
          ring(point, radius * 0.5, 0xffffff, 300);
          str(last ? "str_loud" : "str_bubble1", point, last ? 1.5 : 1.1);
          sound(last ? "bell_toll" : "bell_ding");
          if (last) shake(0.18, 4);
          if (!visualOnly) area(point, focus(ctx, point, radius, last ? 1.4 : 0.9, 0.35), { stun: 1, stunChance: i ? mod.hit.stunChance ?? 0 : stunChance, knock: last ? 170 : -90 });
        }, 0.35);
      },
    },
    metallic_sound: {
      type: "single", tags: ["physical", "ranged", "single", "neutral"], pick: "strongest", range: 380, count: 2,
      power: 0.27, color: 0xe6e6ff, sound: "ef_lightbolt",
      text: ["Two piercing metal notes at the strongest enemy, each louder than the last. Stunned enemies take +50%, and the target deals 10% less damage for 5 s.",
        "對最強的敵人彈出兩個刺耳的金屬音，後一個比前一個更響。目標暈眩時傷害 +50%；5 秒內目標造成的傷害 −10%。"],
      cast(ctx) {
        const { game, enemy, point, origin, count, hit, repeat, ring, beam, impact, slash, sound, visualOnly } = ctx, colors = palette(game), dancer = isDancer(game.player);
        repeat(count, 0.2, i => {
          const at = visualOnly || !enemy || enemy.dead ? point : { x: enemy.x, y: enemy.y };
          if (dancer) {
            beam(origin, at, colors[i % 3], 9, 260);
            slash(at, 62, i * 2, colors[i % 3], Math.PI * 1.5, 300);
          } else for (const k of [-12, 0, 12]) beam({ x: origin.x, y: origin.y + k }, { x: at.x, y: at.y - k }, k ? colors[i % 3] : 0xffffff, 5, 260);
          for (const r of [70, 45]) ring(at, r, r > 50 ? colors[i % 3] : 0xffffff, 280);
          impact(at, 30, 1);
          if (i) sound("ef_lightbolt");
          hit(enemy, (1 + 0.15 * Math.min(i, 3)) * (enemy?.stunUntil > game.time ? 1.5 : 1), { weaken: 0.1, weakenTime: 5 });
        });
      },
    },
  },
  talents: [
    {
      p0: "舞台魅力", p1: "精準調音", p2: "絕對音感", p3: "演奏名家", p4: "寬廣舞台", p5: "雙重詩節", p6: "輕羽舞步", p7: "全場焦點", p8: "巡演體力",
      s1a1: "追加暴雨", s1a2: "疾雲", s1a3: "濕透的雨", s1a4: "遼闊暴雨", s1af: "雙重暴雨",
      s1b1: "暴雨精通", s1b2: "銳利雨滴", s1b3: "標記雨歌", s1b4: "穩定暴雨", s1bf: "傾盆豪雨",
      s2a1: "悠長詩節", s2a2: "急板", s2a3: "舞動雙足", s2a4: "振奮合唱", s2af: "無盡安可",
      s2b1: "戰鬥詩節", s2b2: "尖銳旋律", s2b3: "輕快節奏", s2b4: "快速圓舞", s2bf: "極強音",
    },
    {
      p0: "合唱禮袍", p1: "平穩嗓音", p2: "共鳴音色", p3: "輕柔步伐", p4: "甜美休憩", p5: "歌之護盾", p6: "合唱精神", p7: "廳堂音響", p8: "舞台護甲",
      s1a1: "追加聲波", s1a2: "短促換氣", s1a3: "重低音", s1a4: "寬廣廳堂", s1af: "宏偉回聲",
      s1b1: "響亮回聲", s1b2: "震耳回聲", s1b3: "回聲印記", s1b4: "急促回聲", s1bf: "震波廳堂",
      s2a1: "長久祝福", s2a2: "溫柔嗓音", s2a3: "平靜詩節", s2a4: "綿長聖歌", s2af: "永恆恩典",
      s2b1: "迅捷聖歌", s2b2: "活力聖歌", s2b3: "疾行詩節", s2b4: "優雅休止", s2bf: "安可詩節",
    },
    {
      p0: "弦樂精通", p1: "鋼弦", p2: "節奏感", p3: "長琴頸", p4: "金屬撥片", p5: "怯場", p6: "謝幕", p7: "主唱", p8: "巡演助手",
      s1a1: "追加鼓點", s1a2: "快速架設", s1a3: "顫動之鼓", s1a4: "寬廣之鼓", s1af: "大地震顫",
      s1b1: "響亮之鼓", s1b2: "震懾節拍", s1b3: "節拍印記", s1b4: "快節拍", s1bf: "華麗終章",
      s2a1: "雙弦", s2a2: "靈活手指", s2a3: "尖嘯音符", s2a4: "鋒利琴弦", s2af: "共鳴彈射",
      s2b1: "沉重琴弦", s2b2: "致命音符", s2b3: "音符印記", s2b4: "耐心曲調", s2bf: "最終音符",
    },
  ],
};
