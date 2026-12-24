// 元素使（賢者）：跟隨的四大精靈、雷矛、念力波、吸引敵人的真空、留在腳步後的火焰、鑽石星塵。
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
// 精靈的外形沿用外型相近的現有怪物圖集。
const SPIRITS = [
  { sprite: "horong", color: 0xff7a3a, tint: 0xff9a5a },      // 火：爆炸波及周圍
  { sprite: "marin", color: 0x6fc4ff },       // 水：緩速並替主人回復
  { sprite: "whisper", color: 0xa8ff8a },     // 風：電流跳到另外兩名敵人
  { sprite: "giearth", color: 0xd9a86a },     // 地：重擊並削弱
];

export default {
  requires: { hp: 0.25 }, // 法師底子只有騎士一半的 HP，後段關卡補到撐得住
  outfit: { hue: 168, saturation: 0.9, light: 1 },
  skills: {
    elemental_spirit: {
      type: "zone", tags: ["magic", "single", "neutral"], self: true, range: 420, count: 1, duration: 15,
      damage: 30, power: 0.42, color: 0x9fe8d0, sound: "ef_portal",
      text: ["A spirit follows you for 15 s and strikes every 0.9 s. Each summon calls the next one: fire explodes, water slows and heals you, wind arcs to two more enemies, earth hits hard and weakens. Extra hits call more spirits.",
        "召喚精靈跟隨 15 秒，每 0.9 秒攻擊一次，每次依序換一種：火會爆炸波及、水會緩速並回復 HP、風會跳到另外兩名敵人、地會重擊並削弱。攻擊次數增加時同時召喚多隻。"],
      cast({ game, weapon, origin, scale, count, duration, mod, skill, targets, hit, area, repeat, beam, ring, str, sheet, sparks, visualOnly }) {
        const start = game.time, first = weapon.nextSpirit ?? 0;
        if (!visualOnly) weapon.nextSpirit = (first + count) % 4;
        const spot = k => {
          const a = Math.PI + k * Math.PI * 2 / count + Math.sin((game.time - start) * 0.8) * 0.5;
          return { x: game.player.x + Math.cos(a) * 74, y: game.player.y + Math.sin(a) * 52 };
        };
        ring(origin, 90, 0x9fe8d0, 520);
        for (let k = 0; k < count; k++) {
          const kind = (first + k) % 4, { sprite, color, tint } = SPIRITS[kind];
          follow(game, () => sheet(sprite, spot(k), { action: "idle", ms: duration * 1000, loops: 999, add: false, tint }), () => spot(k), 10);
          sparks(spot(k), "tex_pok1", { n: 8, tint: color, size: 0.6 });
          // 多隻精靈時，第二隻起威力較低。
          const force = k ? 0.6 : 1;
          if (!visualOnly) repeat(Math.max(1, Math.floor(duration / 0.9)), 0.9, () => {
            const [enemy, ...others] = targets(3, "nearest", skill.range);
            if (!enemy) return;
            const at = { x: enemy.x, y: enemy.y };
            beam(spot(k), at, color, 9, 240);
            if (kind === 0) { str("str_firehit1", at, 1); area(at, e => force * (e === enemy ? 1 : 0.5), {}, 80 * scale); }
            if (kind === 1) {
              str("str_waterhit", at, 0.9);
              hit(enemy, force, { slow: Math.max(1.2, mod.hit.slow ?? 0) });
              if (game.hp < game.stats.maxHp) game.healPlayer(game.stats.maxHp * 0.012);
            }
            if (kind === 2) {
              str("str_windhit1", at, 0.8);
              hit(enemy, force);
              let from = at;
              for (const e of others) { beam(from, e, 0xe8ffc0, 6, 240); hit(e, force * 0.55); from = { x: e.x, y: e.y }; }
            }
            if (kind === 3) { str("str_dust", at, 1.1); hit(enemy, force * 1.3, { weaken: Math.max(0.12, mod.hit.weaken ?? 0), weakenTime: 4, knock: 50 }); }
          }, 0.4 + k * 0.2);
        }
      },
    },
    varetyr_spear: {
      type: "aoe", tags: ["magic", "area", "ground", "wind"], pick: "strongest", ground: true, range: 440, radius: 120, count: 1,
      power: 0.4, color: 0xd8ff7a, sound: "ef_thunderstorm",
      text: ["A lightning spear falls on the strongest enemy and shocks the area, then sparks jump to two enemies outside it for 50% damage. Extra spears strike other enemies.",
        "雷霆長矛刺向最強的敵人並電擊周圍，電流再跳到範圍外的兩名敵人，造成 50% 傷害。追加的長矛會刺向其他敵人。"],
      cast({ point, radius, count, skill, area, hit, around, targets, repeat, beam, ring, str, sheet, sparks, shake, sound, visualOnly }) {
        const others = targets(count + 1, "random", skill.range).filter(e => Math.hypot(e.x - point.x, e.y - point.y) > 30);
        repeat(count, 0.16, i => {
          const foe = i ? others[(i - 1) % (others.length || 1)] : null, at = foe ? { x: foe.x, y: foe.y } : point;
          beam({ x: at.x + 40, y: at.y - 430 }, at, 0xd8ff7a, 24, 340);
          beam({ x: at.x + 40, y: at.y - 430 }, at, 0xffffff, 9, 240);
          ring(at, radius, 0xd8ff7a, 340);
          str("str_lightning", at, 1.1);
          str(`str_windhit${1 + i % 3}`, at, 1);
          sheet("fx_spear", { x: at.x, y: at.y - 10 }, { ms: 420, scale: 1.4, tint: 0xf4ffc0 });
          sparks(at, "tex_fury_super4", { n: 5, tint: 0xe8ffb0, ms: 420, size: 0.4 });
          shake(0.12, 3);
          if (i) sound("ef_lightbolt");
          if (visualOnly) return;
          const inside = new Set(around(at)), ratio = i ? 0.3 : 1;
          area(at, ratio);
          for (const e of around(at, radius * 2.4).filter(e => !inside.has(e)).slice(0, 2)) { beam(at, e, 0xf4ffc0, 7, 280); hit(e, ratio * 0.5, {}, at); }
        });
      },
    },
    psychic_wave: {
      type: "zone", tags: ["magic", "area", "ground", "persistent", "ghost"], pick: "cluster", ground: true, range: 420, radius: 165, count: 7,
      power: 0.32, color: 0xd08cff, sound: "ef_napalmbeat",
      text: ["Seven waves of psychic force crush an area, each 8% stronger than the last.", "以念力反覆震盪一片區域共七次，每一次都比前一次強 8%。"],
      cast({ point, radius, count, area, repeat, decal, ring, slash, str, sparks, sound }) {
        decal({ kind: "circle", ...point, r: radius }, count * 0.35 + 0.3);
        repeat(count, 0.35, i => {
          ring(point, radius, i % 2 ? 0xffb8f4 : 0xd08cff, 420);
          slash(point, radius * 0.85, i * 1.1, 0xb070ff, Math.PI * 1.7, 340);
          slash(point, radius * 0.5, -i * 1.1, 0xff9cf0, -Math.PI * 1.7, 340);
          if (i % 3 === 0) { str("str_energycoat", point, 1.1); sound("ef_napalmbeat"); }
          sparks(point, "tex_pok1", { n: 5, tint: 0xe0a8ff, ms: 500, size: 0.7 });
          area(point, 1 + i * 0.08);
        }, 0.15);
      },
    },
    vacuum_extreme: {
      type: "control", tags: ["magic", "area", "ground", "wind"], pick: "cluster", ground: true, range: 420, radius: 200, duration: 3,
      damage: 8, power: 0.4, color: 0x9ab4d8, sound: "wx_wind2",
      text: ["Opens a vacuum for 3 s that drags regular enemies to its centre and holds them there, setting up your other area skills.",
        "張開真空 3 秒，把一般敵人拖向中心並困在裡面，方便其他範圍技能一網打盡。"],
      cast({ game, point, radius, duration, mod, area, around, status, repeat, decal, ring, slash, sparks, sheet, visualOnly }) {
        decal({ kind: "circle", ...point, r: radius }, duration + 0.2);
        sheet("fx_pyramid_blackbubble", point, { ms: duration * 1000, loops: 99, scale: 1.6, add: false });
        // 越靠近中心拉力越小，才不會把敵人甩到另一側。
        const pull = e => ({ knock: -Math.min(110, Math.hypot(e.x - point.x, e.y - point.y) * 0.75) });
        repeat(Math.max(1, Math.round(duration / 0.25)), 0.25, i => {
          if (i % 2 === 0) {
            slash(point, radius * (1 - i % 4 * 0.12), i * 0.9, 0x9ab4d8, Math.PI * 2, 460);
            slash(point, radius * 0.5, i * 0.9 + 2, 0xffffff, Math.PI * 1.8, 380);
            sparks(point, "tex_pok1", { n: 4, tint: 0xc4d6f4, ms: 460, size: 0.6 });
            area(point, 1, e => ({ slow: Math.max(1, mod.hit.slow ?? 0), ...pull(e) }));
          } else if (!visualOnly) for (const e of around(point)) if (!e.def.boss) game.applyStatus(e, { ...pull(e), fromX: point.x, fromY: point.y });
        });
        ring(point, radius, 0xdfe9ff, 600);
      },
    },
    fire_walk: {
      type: "zone", tags: ["magic", "area", "ground", "persistent", "fire"], self: true, range: 240, radius: 92, duration: 6,
      damage: 20, power: 0.12, color: 0xff7a2a, sound: "ef_firewall",
      text: ["For 6 s you move 12% faster and leave flames in your footsteps. Each patch burns for 3 s and hurts everyone standing in it.",
        "6 秒內移動速度 +12%，走過的地方留下火焰。每片火焰燃燒 3 秒，持續傷害站在上面的敵人。"],
      cast({ game, origin, radius, duration, buff, around, hit, repeat, decal, sheet, sparks, ring, visualOnly }) {
        const patches = [], LIFE = 3, STEP = 0.4;
        buff({ speed: 0.12 });
        ring(origin, radius, 0xff9a4a, 420);
        const light = at => {
          patches.push({ ...at, until: game.time + LIFE });
          decal({ kind: "circle", ...at, r: radius }, LIFE);
          for (let k = 0; k < 4; k++) sheet("fx_firepillar", { x: at.x + Math.cos(k * 1.571 + at.x) * radius * 0.5, y: at.y + Math.sin(k * 1.571 + at.x) * radius * 0.5 },
            { ms: LIFE * 1000, loops: 99, scale: 0.75 });
          sparks(at, "tex_pok1", { n: 6, tint: 0xffa04a, size: 0.5 });
        };
        if (visualOnly) return light(origin);
        repeat(Math.round(duration / STEP), STEP, () => {
          const at = here(game);
          for (let k = patches.length; k--;) if (patches[k].until <= game.time) patches.splice(k, 1);
          if (!patches.some(p => Math.hypot(p.x - at.x, p.y - at.y) < radius * 0.6)) light(at);
          // 站在多片火焰重疊處也只燒一次。
          const burnt = new Set();
          for (const p of patches) for (const e of around(p)) if (!burnt.has(e)) { burnt.add(e); hit(e, 1, {}, p); }
        });
      },
    },
    diamond_dust: {
      type: "aoe", tags: ["magic", "area", "ground", "water"], pick: "cluster", ground: true, range: 420, radius: 180, count: 5, castTime: 0.5,
      power: 0.44, color: 0xa8ecff, sound: "ef_icearrow",
      text: ["Ice crystals rain across an area, each with a 15% chance to freeze what it hits. The last one is a great diamond that covers the whole area for double damage.",
        "冰晶灑落在一片區域，每顆有 15% 機率凍結擊中的敵人。最後一顆是巨大的鑽石，籠罩整個範圍並造成兩倍傷害。"],
      cast({ point, radius, count, area, around, repeat, decal, beam, ring, str, sheet, sparks, shake, sound, random }) {
        decal({ kind: "circle", ...point, r: radius }, count * 0.18 + 0.4);
        repeat(count, 0.18, i => {
          const last = i === count - 1, a = random() * Math.PI * 2, r = Math.sqrt(random()) * radius * 0.6, near = around(point);
          const prey = near[Math.floor(random() * near.length)];
          const at = last ? point : prey ? { x: prey.x, y: prey.y } : { x: point.x + Math.cos(a) * r, y: point.y + Math.sin(a) * r };
          const size = last ? radius : radius * 0.6;
          beam({ x: at.x + 60, y: at.y - 300 }, at, 0xa8ecff, last ? 34 : 14, 300);
          ring(at, size, 0xdff8ff, 340);
          str("str_freeze", at, last ? 1.6 : 0.9);
          if (last) { sheet("fx_freeze", at, { ms: 700, scale: 1.8, tint: 0xd0f4ff }); shake(0.18, 4); }
          sparks(at, "tex_icearrow", { n: last ? 10 : 4, tint: 0xdff8ff, ms: 460, size: last ? 0.6 : 0.35 });
          sound(last ? "ef_frostdiver2" : "ef_icearrow1");
          area(at, last ? 2 : 1, { freeze: 1.2, freezeChance: 0.15 }, size);
        }, 0.05);
      },
    },
  },
  talents: [
    {
      p0: "元素學識", p1: "精靈加速", p2: "精靈之眼", p3: "精靈之怒", p4: "精靈延伸", p5: "雙生精靈", p6: "精靈護盾", p7: "精靈獵手", p8: "精靈之軀",
      s1a1: "第二精靈", s1a2: "快速呼喚", s1a3: "精靈之爪", s1a4: "長久羈絆", s1af: "精靈軍團",
      s1b1: "精靈之牙", s1b2: "精靈狂怒", s1b3: "精靈印記", s1b4: "平靜呼喚", s1bf: "精靈王",
      s2a1: "追加雷矛", s2a2: "急速雷矛", s2a3: "震撼雷矛", s2a4: "寬廣雷矛", s2af: "雷霆之雨",
      s2b1: "雷矛精通", s2b2: "雷矛爆擊", s2b3: "雷矛印記", s2b4: "穩定雷矛", s2bf: "神聖雷矛",
    },
    {
      p0: "念力學識", p1: "心靈加速", p2: "心靈之眼", p3: "心靈鋒芒", p4: "心靈延伸", p5: "心靈回聲", p6: "心靈守護", p7: "心靈獵手", p8: "心靈之軀",
      s1a1: "追加波動", s1a2: "急速波動", s1a3: "沉重心靈", s1a4: "寬廣波動", s1af: "雙重波動",
      s1b1: "心靈之力", s1b2: "心靈爆擊", s1b3: "心靈印記", s1b4: "穩定心靈", s1bf: "心靈粉碎",
      s2a1: "真空延伸", s2a2: "急速吸引", s2a3: "枯竭虛空", s2a4: "顯露虛空", s2af: "奇異點",
      s2b1: "虛空之力", s2b2: "虛空震暈", s2b3: "虛空契約", s2b4: "虛空擴散", s2bf: "虛空奔流",
    },
    {
      p0: "火焰學識", p1: "寒冰學識", p2: "火焰之眼", p3: "霜之鋒芒", p4: "餘燼延伸", p5: "雙重元素", p6: "餘燼守護", p7: "輕盈步伐", p8: "溫暖身軀",
      s1a1: "延長步道", s1a2: "快速步伐", s1a3: "灼燒步伐", s1a4: "寬廣步伐", s1af: "無盡步道",
      s1b1: "熾熱步伐", s1b2: "火焰爆擊", s1b3: "火焰印記", s1b4: "穩定步伐", s1bf: "煉獄步道",
      s2a1: "追加冰晶", s2a2: "急速冰晶", s2a3: "刺骨冰晶", s2a4: "寬廣冰晶", s2af: "冰晶牢籠",
      s2b1: "銳利冰晶", s2b2: "冰晶爆擊", s2b3: "冰晶印記", s2b4: "穩定冰晶", s2bf: "鑽石風暴",
    },
  ],
};
