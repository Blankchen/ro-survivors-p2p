// 咒術士（巫師）：彗星、環繞並釋放的元素法球、四重漩渦、冰凍後加倍的霜凍。
const here = game => ({ x: game.player.x, y: game.player.y });
/** 播放一個圖集特效並讓它跟著 spot() 移動。 */
function follow(game, draw, spot, lift = 0) {
  const before = game.fx.length;
  draw();
  const fx = game.fx.length > before ? game.fx.at(-1) : null;
  if (!fx) return;
  fx.lift = lift;
  fx.anchor = { get x() { return spot().x; }, get y() { return spot().y; } };
}
// 天賦給的狀態與技能自帶的狀態取較強的一方。
const atLeast = (mod, status) => Object.fromEntries(Object.entries(status).map(([key, value]) => [key, Math.max(value, mod.hit[key] ?? 0)]));
const ELEMENTS = [
  { color: 0xff6a3a, str: "str_firehit1", status: { bleed: 0.2 } },
  { color: 0x6fc4ff, str: "str_waterhit", status: { slow: 1.2 } },
  { color: 0xb6ff7a, str: "str_windhit1", status: { stun: 0.8, stunChance: 0.15 } },
  { color: 0xd9a86a, str: "str_dust", status: { weaken: 0.12, weakenTime: 5 } },
];
const frozen = (game, e) => e.freezeUntil > game.time || e.chillUntil > game.time;

export default {
  requires: { hp: 0.25 }, // 法師底子只有騎士一半的 HP，後段關卡補到撐得住
  outfit: { hue: 278, saturation: 0.95, light: 0.95 },
  skills: {
    comet: {
      type: "aoe", tags: ["magic", "area", "ground", "neutral"], pick: "cluster", ground: true, range: 470, radius: 240, count: 1, castTime: 1,
      power: 0.26, color: 0xb58cff, sound: "meteor",
      text: ["Calls down a comet on the largest group: full damage at the core, 65% at the rim, and survivors take 10% more damage for 5 s. Extra hits bring smaller comets.",
        "召喚彗星砸向最密集的敵群：中心受到全額傷害、邊緣 65%，存活的敵人 5 秒內受到的傷害 +10%。攻擊次數增加時會追加較小的彗星。"],
      cast({ game, form, point, radius: wide, count: times, mod, area: hurt, targets, repeat, decal, beam, ring, str, sheet, sparks, shake, random, visualOnly, sound }) {
        const mark = { mark: 0.1 + (mod.hit.mark ?? 0), markTime: 5, knock: 120 };
        if (form === "b") {
          // 彗星雨：很多小顆，各自找敵人砸。
          const size = wide * 0.45;
          return repeat(9 + times * 2, 0.16, i => {
            const [prey] = targets(1, "random"), a = random() * Math.PI * 2, at = prey ? { x: prey.x, y: prey.y } : { x: point.x + Math.cos(a) * wide * 0.6, y: point.y + Math.sin(a) * wide * 0.6 };
            beam({ x: at.x - 150, y: at.y - 330 }, at, 0xb58cff, 20, 300);
            ring(at, size, 0xd9c2ff, 360); str(`str_meteor${1 + i % 4}`, at, 1.1); sparks(at, "tex_stone", { n: 6, tint: 0xd9c2ff, ms: 560, size: 0.9 });
            if (i % 2) sound("meteor");
            shake(0.1, 3);
            hurt(at, 0.32, { ...mark, knock: 40 }, size);
          }, 0.2);
        }
        // 蓄力巨彗：站了多久就有多大，5 秒到頂；整顆砸在同一處。
        const grow = form === "a" ? Math.min(1, game.stillTime / 5) : 0, radius = wide * (1 + 0.6 * grow), count = form === "a" ? 1 : times;
        const area = (at, ratio, extra, size) => hurt(at, form === "a" ? e => ratio(e) * (1 + 2 * grow) * (1 + 0.4 * (times - 1)) : ratio, extra, size);
        if (form === "a") shake(0.2 + 0.4 * grow, 4 + 8 * grow);
        decal({ kind: "circle", ...point, r: radius }, 0.7);
        sheet("fx_fireball", { x: point.x, y: point.y - 60 }, { ms: 600, loops: 9, scale: 3, tint: 0xc9a8ff });
        const land = i => {
          const a = random() * Math.PI * 2, off = i ? radius * 0.55 : 0, at = { x: point.x + Math.cos(a) * off, y: point.y + Math.sin(a) * off };
          const size = i ? radius * 0.7 : radius;
          beam({ x: at.x - 260, y: at.y - 460 }, at, 0xb58cff, i ? 28 : 52, 420);
          ring(at, size, 0xd9c2ff, 520);
          ring(at, size * 0.55, 0xffffff, 340);
          str(`str_meteor${1 + i % 4}`, at, i ? 1.3 : 2.2);
          sparks(at, "tex_stone", { n: 14, tint: 0xd9c2ff, ms: 800, size: 1.3 });
          sparks(at, "tex_pok1", { n: 14, tint: 0xb58cff, size: 0.8 });
          shake(0.35, 7);
          if (i) sound("meteor");
          area(at, e => (i ? 0.4 : 1) * (Math.hypot(e.x - at.x, e.y - at.y) < size * 0.45 ? 1 : 0.65), mark, size);
        };
        repeat(count, 0.35, land, 0.55);
      },
    },
    crimson_rock: {
      type: "aoe", tags: ["magic", "area", "fire"], pick: "strongest", range: 420, radius: 125, count: 1,
      power: 0.25, color: 0xff4a3a, sound: "ef_fireball",
      text: ["Drops a red-hot rock on the strongest enemy; the burst throws others away and has a 35% chance to stun. Each extra hit drops a rock on another enemy.",
        "讓赤熱岩石砸在最強的敵人頭上，爆炸震開周圍敵人，35% 機率暈眩 1 秒。每多一次攻擊就多砸一名敵人。"],
      cast({ form, enemy, point, origin, radius, count, mod, skill, targets, area, repeat, after, decal, beam, ring, str, sparks, shake, sound, visualOnly }) {
        const prey = visualOnly ? [] : [enemy, ...targets(count + 1, "random", skill.range + 60).filter(e => e !== enemy)];
        const stun = { stun: 1, stunChance: 0.35 + (mod.hit.stunChance ?? 0), knock: 130 };
        repeat(count, 0.16, i => {
          const foe = prey[i % (prey.length || 1)], at = foe ? { x: foe.x, y: foe.y } : point;
          beam({ x: at.x + 90, y: at.y - 330 }, at, 0xff4a3a, 26, 320);
          ring(at, radius, 0xff7a4a, 360);
          str(`str_firehit${1 + i % 3}`, at, 1.6);
          str("str_meteor2", at, 1);
          sparks(at, "tex_stone", { n: 8, tint: 0xff8a6a, ms: 560, size: 1 });
          shake(0.14, 4);
          if (i) sound("ef_fireball");
          area(at, e => (i ? 0.6 : 1) * (e === foe ? 1 : 0.75), stun);
          if (form === "a") {
            // 熔岩滾石：順著丟出去的方向繼續滾。
            const angle = Math.atan2(at.y - origin.y, at.x - origin.x) + (i ? (i % 2 ? 0.5 : -0.5) : 0);
            for (let k = 1; k <= 7; k++) after(k * 0.12, () => {
              const spot = { x: at.x + Math.cos(angle) * k * 55, y: at.y + Math.sin(angle) * k * 55 };
              str("str_meteor2", spot, 0.8); ring(spot, radius * 0.6, 0xff7a4a, 220); sparks(spot, "tex_stone", { n: 4, tint: 0xff8a6a, ms: 420, size: 0.8 });
              area(spot, i ? 0.3 : 0.5, { knock: 60 }, radius * 0.7);
            });
          }
          if (form === "b") {
            decal({ kind: "circle", ...at, r: radius }, 4.2, 0xff4a1a);
            for (let k = 1; k <= 8; k++) after(k * 0.5, () => { str("str_firehit1", { x: at.x + Math.cos(k * 2.4) * radius * 0.5, y: at.y + Math.sin(k * 2.4) * radius * 0.5 }, 0.9); area(at, i ? 0.18 : 0.3, { slow: 0.6 }); });
          }
        });
      },
    },
    summon_spheres: {
      type: "zone", tags: ["magic", "area", "neutral"], self: true, range: 260, radius: 105, count: 4, duration: 7,
      power: 0.5, color: 0xc9b6ff, sound: "ef_beginspell",
      text: ["Fire, ice, lightning and earth spheres circle you for 7 s, burning, slowing, stunning or weakening whatever they touch for 6% damage. When time runs out they fly at nearby enemies and burst for full damage.",
        "火、冰、雷、地法球環繞自己 7 秒，碰到的敵人受到 6% 傷害，並分別燃燒、緩速、暈眩或虛弱。時間到時法球射向附近的敵人，造成全額傷害。"],
      cast({ game, form, origin, radius: wide, scale, count, duration, mod, buff, around, hit, targets, after, repeat, beam, impact, sheet, str, ring, sound, visualOnly }) {
        // 砲台：法球停在身後慢慢飄；護盾：貼身快轉。
        const start = game.time, spin = form === "a" ? 0.5 : form === "b" ? 5.5 : 3.1, reach = (form === "b" ? 62 : 46) * scale, radius = form === "a" ? 62 : form === "b" ? wide * 0.8 : wide, touched = new Map();
        const spot = (k, from = game.player) => {
          const a = k * Math.PI * 2 / count + (game.time - start) * spin;
          return { x: from.x + Math.cos(a) * radius, y: from.y + Math.sin(a) * radius };
        };
        ring(origin, radius, 0xc9b6ff, 500);
        for (let k = 0; k < count; k++) {
          const { color } = ELEMENTS[k % 4];
          follow(game, () => sheet("fx_particle1", spot(k), { ms: duration * 1000, loops: 999, scale: 1.5, tint: color }), () => spot(k), 34);
          follow(game, () => sheet("fx_sight", spot(k), { ms: duration * 1000, loops: 999, scale: 1, tint: color }), () => spot(k), 26);
        }
        if (visualOnly) return;
        if (form === "a") {
          let shot = 0;
          return repeat(Math.floor(duration / 0.16), 0.16, () => {
            const herd = targets(5, "nearest", 440), k = shot++ % count, prey = herd[shot % 3 ? 0 : shot % (herd.length || 1)];
            if (!prey) return;
            const { color, str: burst, status } = ELEMENTS[k % 4];
            beam(spot(k), prey, color, 8, 200); str(burst, prey, 0.7);
            if (shot % 4 === 0) sound("ef_soulstrike");
            hit(prey, 0.12 * Math.sqrt(count), atLeast(mod, status), here(game));
          }, 0.3);
        }
        if (form === "b") buff({ reduction: 0.25 });
        repeat(Math.floor(duration / 0.1), 0.1, () => {
          for (let k = 0; k < count; k++) for (const e of around(spot(k), reach)) {
            const key = touched.get(e) ?? touched.set(e, []).get(e);
            // 同一顆法球對同一名敵人每 0.9 秒最多命中一次。
            if (game.time - (key[k] ?? -9) < 0.9) continue;
            key[k] = game.time;
            hit(e, form === "b" ? 0.2 : 0.06, atLeast(mod, ELEMENTS[k % 4].status), here(game));
            impact(e, 30, 0.45);
          }
        }, 0.1);
        if (form !== "b") after(duration, () => {
          const prey = targets(count, "nearest", 380);
          if (prey.length) sound("ef_soulstrike");
          for (let k = 0; k < count && prey.length; k++) {
            const e = prey[k % prey.length], { color, str: burst, status } = ELEMENTS[k % 4];
            beam(spot(k), e, color, 11, 320);
            str(burst, e, 1);
            hit(e, 1, atLeast(mod, status), here(game));
          }
        });
      },
    },
    tetra_vortex: {
      type: "single", tags: ["magic", "single", "burst", "neutral"], pick: "strongest", range: 430, count: 4,
      power: 0.4, color: 0xe3b0ff, sound: "ef_soulstrike",
      text: ["Four vortices of fire, water, wind and earth strike the strongest enemy one after another, each with its own ailment. The fourth deals 60% more damage.",
        "火、水、風、地四道漩渦依序轟擊最強的敵人，各自附帶不同的異常狀態。每輪第四道傷害 +60%。"],
      cast({ game, form, enemy: aim, point, scale, count, mod, hit: strike, area, targets, repeat, beam, slash, impact, str, ring, shake, sound, visualOnly }) {
        const herd = form === "a" ? targets(Math.max(4, count), "strongest") : [];
        // 匯聚：先把周圍的敵人捲過來，每一下都打到整團。
        if (form === "b") { game.vortexPull(point.x, point.y, 300 * scale, 1); ring(point, 230 * scale, 0xe3b0ff, 520); }
        const hit = (target, ratio, extra) => form ? target && area({ x: target.x, y: target.y }, e => ratio * (e === target ? 1 : 0.5), extra, (form === "b" ? 130 : 95) * scale) : strike(target, ratio, extra);
        repeat(count, 0.14, i => {
          const enemy = herd.length ? herd[i % herd.length] : aim, at = visualOnly || !enemy ? point : { x: enemy.x, y: enemy.y }, { color, str: burst, status } = ELEMENTS[i % 4];
          const a = i * Math.PI / 2 + 0.6, last = i % 4 === 3;
          beam({ x: at.x + Math.cos(a) * 190, y: at.y + Math.sin(a) * 190 }, at, color, last ? 22 : 13, 300);
          slash(at, last ? 78 : 56, a, color, Math.PI * 2.3, 380);
          str(burst, at, last ? 1.5 : 1);
          impact(at, 32, last ? 1.4 : 0.9);
          if (i) sound("ef_soulstrike");
          if (last) shake(0.14, 4);
          hit(enemy, last ? 1.6 : 1, atLeast(mod, status));
        });
      },
    },
    jack_frost: {
      type: "aoe", tags: ["magic", "area", "ground", "water"], self: true, range: 225, radius: 240, count: 3, castTime: 0.5,
      power: 0.36, color: 0x9fe4ff, sound: "ef_frostdiver",
      text: ["Three rings of ice shards burst from the ground around you, each with a 20% chance to freeze. Enemies already chilled or frozen take 50% more damage.",
        "腳下的冰晶分三圈往外爆開，每圈有 20% 機率凍結敵人。已經受寒或凍結的敵人受到的傷害 +50%。"],
      cast({ game, form, origin: feet, radius, count, area, around, hit, buff, repeat, beam, ring, str, sheet, sparks, shake, sound }) {
        if (form === "b") {
          // 冰甲：跟著自己走，每秒往外爆一圈。
          buff({ reduction: 0.25 }, { seconds: 6 });
          return repeat(6, 1, i => {
            const at = here(game), size = radius * 0.75;
            ring(at, size, 0x9fe4ff, 480); ring(at, 54, 0xffffff, 700);
            for (let k = 0; k < 6; k++) str("str_freeze", { x: at.x + Math.cos(k * 1.05 + i) * size * 0.7, y: at.y + Math.sin(k * 1.05 + i) * size * 0.7 }, 0.7);
            if (i) sound("ef_frostdiver2");
            area(at, e => count * 0.22 * (frozen(game, e) ? 1.5 : 1), { freeze: 1.2, freezeChance: 0.25, slow: 1 }, size);
          });
        }
        const origin = feet;
        repeat(count, 0.3, i => {
          if (form === "a") for (const e of around(origin, radius).filter(e => frozen(game, e)).slice(0, 6)) {
            // 碎冰：受寒的敵人裂開，冰片打到旁邊的人；自己也算一下。
            str("str_freeze", e, 1); sparks(e, "tex_icearrow", { n: 8, tint: 0xe6f8ff, ms: 420, size: 0.6 });
            for (const o of around(e, 130).slice(0, 5)) { if (o !== e) beam(e, o, 0xcdf1ff, 6, 200); hit(o, 0.22, { slow: 1 }, e); }
          }
          const out = radius * (0.35 + 0.6 * (i + 1) / count);
          ring(origin, radius, i % 2 ? 0xffffff : 0x9fe4ff, 420);
          for (let k = 0; k < 7; k++) {
            const a = k * 0.898 + i * 0.45, at = { x: origin.x + Math.cos(a) * out, y: origin.y + Math.sin(a) * out };
            if (k % 2) str("str_freeze", at, 0.8); else sheet("fx_freeze", at, { ms: 520, scale: 0.8, tint: 0xbfeaff });
          }
          sparks(origin, "tex_icearrow", { n: 6, tint: 0xcdf1ff, ms: 520, size: 0.4 });
          shake(0.1, 3);
          if (i) sound("ef_frostdiver2");
          area(origin, e => frozen(game, e) ? 1.5 : 1, { freeze: 1.2, freezeChance: form === "a" ? 0.35 : 0.2, ...form === "a" ? { slow: 1.5 } : {} });
        });
      },
    },
    frost_misty: {
      type: "control", tags: ["magic", "area", "ground", "water"], pick: "cluster", ground: true, range: 380, radius: 185, duration: 5,
      damage: 9, power: 0.8, color: 0xbfeaff, sound: "water_spray",
      text: ["Fills an area with freezing mist for 5 s. Enemies inside are slowed, deal 10% less damage and may freeze; chilled enemies take more damage from Jack Frost.",
        "讓寒霧籠罩一片區域 5 秒。霧中的敵人會緩速、造成的傷害 −10%，並可能凍結；受寒的敵人被「傑克冰霜」擊中會更痛。"],
      cast({ game, form, point: spot, radius, duration, mod, area, after, str, shake, sound, repeat, decal, sparks, ring, random }) {
        const ticks = Math.max(1, Math.round(duration / 0.8));
        // 隨身寒霧：中心一直是自己。
        const point = form === "a" ? { get x() { return game.player.x; }, get y() { return game.player.y; } } : spot;
        if (form !== "a") decal({ kind: "circle", ...spot, r: radius }, duration + 0.3);
        if (form === "b") after(duration, () => {
          ring(spot, radius * 1.1, 0xffffff, 600); ring(spot, radius * 0.6, 0x9fe4ff, 420); shake(0.25, 6); sound("ef_frostdiver2");
          for (let k = 0; k < 9; k++) str("str_freeze", { x: spot.x + Math.cos(k * 2.4) * radius * Math.sqrt(k / 9), y: spot.y + Math.sin(k * 2.4) * radius * Math.sqrt(k / 9) }, 1.1);
          area(spot, 5, { freeze: 2, freezeChance: 1 }, radius * 1.1);
        });
        ring(point, radius, 0xe6f8ff, 700);
        const cloud = n => {
          for (let k = 0; k < n; k++) {
            const a = random() * Math.PI * 2, r = Math.sqrt(random()) * radius * 0.85;
            sparks({ x: point.x + Math.cos(a) * r, y: point.y + Math.sin(a) * r }, "tex_pok2", { n: 2, tint: 0x8fc4dd, ms: 1700, rise: 14, size: 0.9 });
          }
        };
        cloud(6);
        const status = { slow: 1.2 + (mod.hit.slow ?? 0), freeze: 1, freezeChance: 0.12, weaken: 0.1 + (mod.hit.weaken ?? 0), weakenTime: 5 };
        repeat(ticks, 0.8, i => {
          cloud(3);
          if (form === "a") ring(here(game), radius, 0xbfeaff, 500);
          if (i % 2) sparks(point, "tex_pok1", { n: 8, tint: 0xd8f4ff, ms: 900, size: 0.5 });
          area(point, 1, status);
        }, 0.2);
      },
    },
  },
  talents: [
    {
      p0: "星辰之心", p1: "奧術加速", p2: "末日學識", p3: "毀滅專注", p4: "天際延伸", p5: "回聲咒文", p6: "星光長袍", p7: "巨人殺手學識", p8: "咒術士活力",
      s1a1: "雙子彗星", s1a2: "彗星加速", s1a3: "衝擊震盪", s1a4: "寬廣隕坑", s1af: "彗星迴響",
      s1b1: "緻密彗核", s1b2: "熾熱彗尾", s1b3: "末日印記", s1b4: "冷靜凝視", s1bf: "彗星毀滅",
      s2a1: "岩石齊射", s2a2: "快速召喚", s2a3: "震暈岩石", s2a4: "岩石擴散", s2af: "焦灼隕坑",
      s2b1: "岩漿之心", s2b2: "灼傷岩石", s2b3: "烙印岩石", s2b4: "熾熱雙手", s2bf: "火山岩",
    },
    {
      p0: "法球精通", p1: "咒文閱讀", p2: "法球洞察", p3: "魔力流動", p4: "大型獵物學識", p5: "魔法書精通", p6: "奧術屏障", p7: "法球共鳴", p8: "法球守護",
      s1a1: "追加法球", s1a2: "急速召喚", s1a3: "長久環繞", s1a4: "寬廣軌道", s1af: "永恆法球",
      s1b1: "充能法球", s1b2: "法球爆擊", s1b3: "法球印記", s1b4: "穩定法球", s1bf: "法球爆發",
      s2a1: "分裂漩渦", s2a2: "急速漩渦", s2a3: "震暈漩渦", s2a4: "束縛漩渦", s2af: "漩渦連鎖",
      s2b1: "四大元素", s2b2: "漩渦爆擊", s2b3: "元素烙印", s2b4: "耐心漩渦", s2bf: "宏偉漩渦",
    },
    {
      p0: "冰冷之心", p1: "霜之鎧甲", p2: "寒冰心智", p3: "戰慄", p4: "冰封面紗", p5: "冬日疾行", p6: "霜之學識", p7: "踏雪步", p8: "冰河外皮",
      s1a1: "追加霜凍", s1a2: "急凍", s1a3: "刺骨霜凍", s1a4: "寬廣霜凍", s1af: "絕對霜凍",
      s1b1: "嚴酷霜凍", s1b2: "霜凍爆擊", s1b3: "霜凍烙印", s1b4: "穩定霜凍", s1bf: "冰河碎裂",
      s2a1: "寬廣寒霧", s2a2: "濃厚寒霧", s2a3: "麻痺寒霧", s2a4: "顯露寒霧", s2af: "無盡寒冬",
      s2b1: "刺骨寒霧", s2b2: "冰冷專注", s2b3: "霜之契約", s2b4: "寒霧擴散", s2bf: "寒冬之力",
    },
  ],
};
