// 基因學者（鍊金術士）：改造手推車、食人植物與強酸。
const near = (at, angle, distance) => ({ x: at.x + Math.cos(angle) * distance, y: at.y + Math.sin(angle) * distance });

export default {
  outfit: { hue: 128, saturation: 0.9, light: 0.98 },
  skills: {
    cart_cannon: {
      type: "aoe", tags: ["physical", "ranged", "area", "neutral"], pick: "strongest", range: 330, radius: 115, count: 1,
      power: 2.4, color: 0xffb35c, sound: "hammerfall",
      text: ["The cart fires a heavy ball. It lands on the toughest enemy, bursts for 40% around it and ploughs through everything on the way for 25%.",
        "從手推車轟出重砲彈，命中最強的敵人並炸開，旁邊的敵人受到 40% 傷害，沿路輾過的敵人受到 25%。"],
      cast({ game, enemy, point, origin, radius, count, repeat, area, around, hit, beam, ring, sheet, str, impact, shake, sound, visualOnly }) {
        repeat(count, 0.3, i => {
          const from = visualOnly ? origin : { x: game.player.x, y: game.player.y };
          const at = enemy && !enemy.dead ? { x: enemy.x, y: enemy.y } : point;
          const angle = Math.atan2(at.y - from.y, at.x - from.x), length = Math.hypot(at.x - from.x, at.y - from.y);
          beam(from, at, 0xffc987, 20, 280);
          if (i) sound("hammerfall");
          ring(at, radius, 0xffb35c, 360);
          sheet("fx_blast", at, { scale: radius / 95 });
          str("str_dust", at, 1);
          impact(at, 22, 1.2);
          shake(0.13, 4);
          const blast = visualOnly ? new Set() : new Set(around(at));
          if (!visualOnly) for (const e of around(from, length)) {
            const x = e.x - from.x, y = e.y - from.y;
            if (!blast.has(e) && x * Math.cos(angle) + y * Math.sin(angle) > 0 && Math.abs(y * Math.cos(angle) - x * Math.sin(angle)) < 42) hit(e, 0.25, { knock: 60 });
          }
          area(at, e => e === enemy ? 1 : 0.4, { knock: 110 });
        });
      },
    },
    cart_tornado: {
      type: "aoe", tags: ["physical", "melee", "area", "neutral"], self: true, range: 165, radius: 175, count: 3, swing: true,
      power: 0.8, color: 0xe0c08a, sound: "bowling_bash",
      text: ["Whirls the cart around three times. The first spins drag enemies in, the last one smashes them away for double damage.",
        "甩動手推車連轉三圈，前幾圈把敵人捲進來，最後一圈以雙倍傷害把他們撞飛。"],
      cast({ game, origin, radius, count, repeat, area, slash, str, sparks, shake, sound, visualOnly }) {
        repeat(count, 0.24, i => {
          const at = visualOnly ? origin : { x: game.player.x, y: game.player.y }, last = i === count - 1;
          slash(at, radius * (last ? 1 : 0.85), i * 2.1, last ? 0xffd890 : 0xe0c08a, Math.PI * 2.2, 340);
          slash(at, radius * 0.55, i * 2.1 + Math.PI, 0xfff2d0, Math.PI * 2, 280);
          sparks(at, "tex_stone", { n: 8, tint: 0xd8c0a0, size: 0.8, ms: 500 });
          if (last) { str("str_cartrevolution", at, 1); shake(0.14, 4); sound("ef_magnumbreak"); }
          area(at, last ? 2 : 1, { knock: last ? 190 : -35 });
        });
      },
    },
    hells_plant: {
      type: "zone", tags: ["physical", "ranged", "area", "neutral"], ground: true, pick: "cluster", range: 320, radius: 115, count: 1, duration: 9,
      damage: 21, power: 1.5, color: 0x8fe05a, sound: "monster_plant",
      text: ["Plants a man-eating flower for 9 s. Every 0.75 s it bites the closest enemy and up to 3 others for half, causing bleeding.",
        "種下食人花 9 秒，每 0.75 秒啃咬最近的敵人，並咬傷另外最多 3 名敵人（一半傷害），造成流血。攻擊次數增加時會多種幾株。"],
      cast({ point, radius, count, duration, mod, targets, repeat, around, hit, decal, sheet, sparks, visualOnly }) {
        const spots = [point, ...targets(count + 3, "random").map(e => ({ x: e.x, y: e.y })).filter(p => Math.hypot(p.x - point.x, p.y - point.y) > 40)];
        for (let k = 0; k < count; k++) {
          const at = spots[k] ?? near(point, k * 2.1, radius * 0.7);
          decal({ kind: "circle", ...at, r: radius }, duration, 0x74c447);
          sheet("flora", at, { ms: duration * 1000, loops: 99, scale: 1.15, add: false, action: "idle" });
          sparks(at, "tex_pok3", { n: 10, tint: 0xa8f070, size: 0.4, ms: 800 });
          repeat(Math.max(1, Math.floor(duration / 0.75)), 0.75, i => {
            if (i % 2 === 0) sheet("fx_mandragora_atk", at, { scale: radius / 110, ms: 600 });
            if (visualOnly) return;
            const near4 = around(at).sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y)).slice(0, 4);
            for (const [n, e] of near4.entries()) hit(e, n ? 0.5 : 1, { bleed: 0.1 + (mod.hit.bleed ?? 0) }, at);
          }, 0.3 + k * 0.1);
        }
      },
    },
    mandragora_howl: {
      type: "control", tags: ["physical", "melee", "area", "neutral"], self: true, range: 215, radius: 235, duration: 4,
      damage: 38, power: 1, color: 0xd58bff, sound: "mandragora_attack",
      text: ["Pulls up a screaming mandragora: regular enemies are stunned for 1 s, and everyone is slowed and deals 18% less damage for 4 s.",
        "拔起尖叫的曼陀羅：一般敵人暈眩 1 秒，所有敵人 4 秒內緩速，造成的傷害 −18%。"],
      cast({ origin, radius, duration, mod, area, sheet, ring, str, sparks }) {
        sheet("summon_mandragora", origin, { ms: 1300, loops: 9, scale: 1, add: false, action: "idle" });
        for (const [k, color] of [0xb060e0, 0x7a35b0].entries()) ring(origin, radius * (0.6 + k * 0.4), color, 360 + k * 130);
        str("str_loud", origin, 1.1);
        sparks(origin, "tex_silence_mark", { n: 9, tint: 0xe7b3ff, size: 0.9, ms: 1000 });
        area(origin, 1, { stun: 1, stunChance: 1, slow: duration, weaken: 0.18 + (mod.hit.weaken ?? 0), weakenTime: duration });
      },
    },
    spore_explosion: {
      type: "aoe", tags: ["physical", "ranged", "area", "neutral"], pick: "cluster", range: 330, radius: 145, count: 1,
      power: 0.42, color: 0xb6e36a, sound: "nj_throw",
      text: ["Sticks a spore to an enemy. It swells and bursts 0.7 s later wherever that enemy is, hitting everyone around. The host itself takes triple damage.",
        "把孢子黏在敵人身上，0.7 秒後膨脹爆開，無論對方跑到哪裡，都會波及周圍所有敵人；宿主自己受到三倍傷害。"],
      cast({ origin, enemy, point, radius, count, targets, repeat, after, area, beam, sheet, ring, sparks, decal, sound, shake, visualOnly }) {
        const hosts = [enemy, ...targets(count + 1, "random").filter(e => e !== enemy)];
        repeat(count, 0.12, i => {
          const host = hosts[i] ?? enemy, start = host ? { x: host.x, y: host.y } : point;
          beam(origin, start, 0xc8f080, 5, 240);
          decal({ kind: "circle", ...start, r: 36 }, 0.7, 0xb6e36a);
          const burst = () => {
            const at = visualOnly || !host ? start : { x: host.x, y: host.y };
            ring(at, radius, 0xb6e36a, 420);
            sheet("fx_poison", at, { scale: radius / 60 });
            sheet("fx_smoke", at, { scale: radius / 90, tint: 0xc4e07a });
            sparks(at, "tex_pok3", { n: 16, tint: 0xd8ff8a, size: 0.55, ms: 900 });
            sound("ef_venomsplasher");
            shake(0.12, 3);
            area(at, e => e === host ? 3 : 1, { knock: 70 });
          };
          if (visualOnly) burst(); else after(0.7, burst);
        });
      },
    },
    acid_demonstration: {
      type: "single", tags: ["physical", "ranged", "single", "neutral"], pick: "strongest", range: 330, count: 2,
      power: 2.1, color: 0xf2e04a, sound: "nj_throw",
      text: ["Hurls acid and fire bottles at the toughest enemy. Acid eats through armor: +30% against elites and bosses, and nearby enemies are splashed for 40%.",
        "對最強的敵人連丟強酸與火焰瓶。強酸會蝕穿護甲，對菁英與首領傷害 +30%，並濺到旁邊的敵人造成 40% 傷害。"],
      cast({ enemy, point, origin, count, repeat, hit, around, beam, sheet, str, sparks, sound }) {
        repeat(count, 0.2, i => {
          const at = enemy && !enemy.dead ? { x: enemy.x, y: enemy.y } : point;
          beam(origin, at, i % 2 ? 0xff8a3c : 0xe8f060, 7, 240);
          sheet("fx_poisonhit", at, { scale: 1.3 });
          str(`str_firehit${1 + i % 3}`, at, 1);
          sparks(at, "tex_poisonbottle", { n: 5, tint: 0xf6f08a, size: 0.8, ms: 600 });
          sound("ef_firehit");
          for (const e of around(at, 75)) if (e !== enemy) hit(e, 0.4, {}, at);
          hit(enemy, enemy && (enemy.def.boss || enemy.elite) ? 1.3 : 1);
        });
      },
    },
  },
  talents: [
    {
      p0: "手推車改造", p1: "推車加速裝置", p2: "投擲道具", p3: "炸彈製作", p4: "綜合料理", p5: "劍術修練", p6: "材料變換", p7: "特殊製藥", p8: "推車車輪",
      s1a1: "雙管推車", s1a2: "砲彈裝填手", s1a3: "砲擊震盪", s1a4: "廣域砲彈", s1af: "雙子砲",
      s1b1: "紮實砲彈", s1b2: "火藥調配", s1b3: "砲彈標記", s1b4: "砲管降溫", s1bf: "推車毀滅砲",
      s2a1: "大迴旋", s2a2: "車輪上油", s2a3: "暈眩迴旋", s2a4: "加長握把", s2af: "反射龍捲風",
      s2b1: "鐵製車輪", s2b2: "尖刺推車", s2b3: "沉重迴旋", s2b4: "推車緩衝墊", s2bf: "活力龍捲風",
    },
    {
      p0: "荊棘之牆", p1: "荊棘陷阱", p2: "吸血植物", p3: "瘋狂野草", p4: "植物栽培", p5: "生命倫理研究", p6: "生物工程", p7: "幻覺藥劑", p8: "曼陀羅之根",
      s1a1: "第二株幼苗", s1a2: "肥料", s1a3: "帶刺藤蔓", s1a4: "深根", s1af: "狂野花園",
      s1b1: "銳利尖牙", s1b2: "飢餓之花", s1b3: "花粉標記", s1b4: "速生種子", s1bf: "地獄盛開",
      s2a1: "響亮之根", s2a2: "根系循環", s2a3: "凋零哭喊", s2a4: "恐懼破綻", s2af: "無盡尖叫",
      s2b1: "持久恐懼", s2b2: "痛苦嚎叫", s2b3: "根之力量", s2b4: "蔓延之根", s2bf: "恐懼奔流",
    },
    {
      p0: "惡魔之火", p1: "火焰擴張", p2: "強酸製藥", p3: "全面防護", p4: "濃縮藥水", p5: "鍊金實驗室", p6: "藥水合成", p7: "狂暴藥劑", p8: "學習藥水",
      s1a1: "孢子囊", s1a2: "快速萌芽", s1a3: "劇毒孢子", s1a4: "孢子迸發", s1af: "感染之地",
      s1b1: "飽滿孢子", s1b2: "揮發孢子", s1b3: "孢子標記", s1b4: "短引信孢子", s1bf: "巨型孢子",
      s2a1: "備用藥瓶", s2a2: "快速潑灑", s2a3: "灼燒強酸", s2a4: "酸性煙霧", s2af: "強酸連鎖飛濺",
      s2b1: "高濃度強酸", s2b2: "熔點", s2b3: "強酸標記", s2b4: "穩定傾倒", s2bf: "溶解",
    },
  ],
};
