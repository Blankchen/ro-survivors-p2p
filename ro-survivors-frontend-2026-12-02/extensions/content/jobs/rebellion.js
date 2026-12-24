// 叛亂者（神槍手）：環射、標記追獵與爆破。
// 子彈、飛彈與地雷直接用角色身上既有的圖形類別畫，不需要新圖檔。
const BRASS = 0xffd27a, CRIMSON = 0xff3f5e, FIRE = 0xff7a32, HOLY = 0xbfe4ff;
const move = (from, angle, length) => ({ x: from.x + Math.cos(angle) * length, y: from.y + Math.sin(angle) * length });
const mix = (a, b, p) => ({ x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p });
/** 不論誰、用哪一招標記的都算：緋紅標記、天賦標記、隊友的標記。 */
const marked = (game, enemy) => enemy.markUntil > game.time;

/** 一個會動的向量圖：path(0～1) 回傳世界座標與離地高度，draw 畫在原點。隊友的畫面也會播放。 */
function flyer(game, { draw, path, ms, wait = 0, spin = 0, aim = false, lift = 26, fade = 0.15 }) {
  if (!game.fxRoom()) return;
  const start = path(0), view = new game.player.shadow.constructor(), anchor = { x: start.x, y: start.y };
  const effect = { view, anchor, lift: start.lift ?? lift, upright: true, update(dt) {
    t += dt;
    if (t < 0) return false;
    const p = Math.min(1, t / ms), at = path(p);
    if (aim) turn(at, path(Math.min(1, p + 0.03)), p);
    anchor.x = at.x; anchor.y = at.y; effect.lift = at.lift ?? lift;
    view.rotation += spin * dt / 1000;
    view.alpha = Math.min(1, (1 - p) / fade);
    return p >= 1;
  } };
  // 朝著飛行方向轉；最後一格沒有下一點，維持原角度。
  const turn = (from, to, p) => {
    if (p >= 0.97) return;
    const a = game.screenPos(from.x, from.y, from.lift ?? lift), b = game.screenPos(to.x, to.y, to.lift ?? lift);
    view.rotation = Math.atan2(b.y - a.y, b.x - a.x);
  };
  let t = -wait;
  draw(view);
  view.alpha = 0;
  game.addFx(effect);
}
const drawBullet = (color, size = 1) => g => {
  g.moveTo(-26 * size, 0).lineTo(0, 0).stroke({ width: 5 * size, color, alpha: 0.45, cap: "round" });
  g.moveTo(-14 * size, 0).lineTo(4 * size, 0).stroke({ width: 2.6 * size, color: 0xffffff, cap: "round" });
};
const drawMissile = g => {
  g.poly([-12, 0, -30, -5, -24, 0, -30, 5]).fill({ color: 0xffb347, alpha: 0.9 });
  g.poly([15, 0, 7, -6, -12, -5, -12, 5, 7, 6]).fill({ color: 0xb3162f }).stroke({ width: 1.2, color: 0xffd9d9 });
  g.poly([-12, -5, -19, -10, -7, -5]).fill({ color: 0x5f0d1b }).poly([-12, 5, -19, 10, -7, 5]).fill({ color: 0x5f0d1b });
};
const drawMine = g => {
  for (let k = 0; k < 8; k++) g.moveTo(0, 0).lineTo(Math.cos(k * 0.785) * 14, Math.sin(k * 0.785) * 14);
  g.stroke({ width: 3, color: 0x8a8f9c });
  g.circle(0, 0, 9).fill({ color: 0x343844 }).stroke({ width: 1.5, color: 0xc2c8d6 }).circle(0, 0, 3.6).fill({ color: 0xff3a2a });
};
const drawScope = g => {
  g.circle(0, 0, 25).stroke({ width: 3, color: CRIMSON }).circle(0, 0, 13).stroke({ width: 1.5, color: 0xffb3c0 });
  for (let k = 0; k < 4; k++) g.moveTo(Math.cos(k * 1.571) * 17, Math.sin(k * 1.571) * 17).lineTo(Math.cos(k * 1.571) * 34, Math.sin(k * 1.571) * 34);
  g.stroke({ width: 3, color: CRIMSON });
};

export default {
  outfit: { hue: 352, saturation: 0.95, light: 0.95 },
  hp: 0.15,
  skills: {
    fire_dance: {
      type: "aoe", tags: ["physical", "ranged", "area", "neutral"], self: true, range: 190, radius: 205, count: 2, countCards: 1,
      power: 0.21, color: BRASS, sound: "gs_desperado",
      text: ["Spins with both barrels blazing: two rounds of bullets in every direction. The inner half takes 40% more. With three or fewer enemies in reach the bullets concentrate, up to 3x on a single one.",
        "原地旋轉，雙槍朝四面八方連開兩輪。內圈敵人受到的傷害 +40%；範圍內不到四名敵人時子彈會集中，只剩一名時威力 3 倍。"],
      cast({ game, origin, radius, count, area, repeat, sheet, ring, impact, sound, random, around, visualOnly }) {
        repeat(count, 0.3, round => {
          const at = visualOnly ? origin : { x: game.player.x, y: game.player.y }, turn = random() * 6.28;
          if (round) sound("gs_desperado");
          sheet("fx_desperado", at, { scale: 1.1 });
          ring(at, radius, BRASS, 260);
          for (let k = 0; k < 14; k++) flyer(game, { draw: drawBullet(k % 2 ? BRASS : 0xff8a4a), ms: 190, wait: k * 13, aim: true, path: p => move(at, turn + k * 0.449, 18 + (radius - 18) * p) });
          const focus = Math.max(1, 3.5 - 0.5 * Math.max(1, visualOnly ? 9 : around(at).length));
          area(at, e => {
            const near = Math.hypot(e.x - at.x, e.y - at.y) < radius * 0.5;
            if (near) impact(e, 28, 0.6);
            return (near ? 1.4 : 1) * focus;
          }, { knock: 50 });
        });
      },
    },
    round_trip: {
      type: "projectile", tags: ["physical", "ranged", "projectile", "area", "neutral"], self: true, range: 270, radius: 285, count: 12, countCards: 4,
      power: 0.1, color: 0xffe9a8, sound: "gs_rapidshower",
      text: ["Fires 12 bullets all around; each pierces one enemy. At the end of their range they turn back, hit again for 60% and drag enemies toward you.",
        "朝四周射出 12 發子彈，每發貫穿一個敵人；飛到盡頭後折返再打一次，造成 60% 傷害並把敵人拖向自己。"],
      cast({ game, origin, radius, scale, count, around, hit, after, impact, targets, random, visualOnly }) {
        const [near] = visualOnly ? [] : targets(1, "nearest"), half = 24 * scale;
        const base = near ? Math.atan2(near.y - origin.y, near.x - origin.x) : random() * Math.PI;
        const lane = (angle, back) => {
          const dx = Math.cos(angle), dy = Math.sin(angle), far = move(origin, angle, radius);
          around(origin).map(e => ({ e, along: (e.x - origin.x) * dx + (e.y - origin.y) * dy, off: Math.abs((e.y - origin.y) * dx - (e.x - origin.x) * dy) }))
            .filter(h => h.along > -10 && h.off <= half + h.e.def.radius * 0.5).sort((a, b) => back ? b.along - a.along : a.along - b.along).slice(0, 2)
            .forEach(({ e }) => { impact(e, 26, 0.5); hit(e, back ? 0.6 : 1, { knock: back ? 70 : 40 }, back ? far : origin); });
        };
        for (let k = 0; k < count; k++) {
          const angle = base + k * Math.PI * 2 / count;
          flyer(game, { draw: drawBullet(BRASS, 0.9), ms: 620, aim: true, fade: 0.08, path: p => move(origin, angle, 16 + (radius - 16) * Math.sin(p * Math.PI)) });
          after(0.12, () => lane(angle, false));
          after(0.44, () => lane(angle, true));
        }
      },
    },
    crimson_marker: {
      type: "single", tags: ["physical", "ranged", "single", "neutral"], pick: "strongest", range: 430, count: 1, swing: true,
      power: 0.38, color: CRIMSON, sound: "gunfire",
      text: ["A precise shot at the strongest enemy marks it for 10 s: it takes 15% more damage from everyone and Dragontail homes in on it. Extra markers pick other targets first.",
        "精準射擊最強的敵人並標記 10 秒，受到任何人的傷害都 +15%，龍尾會追蹤它。追加的標記會優先打其他目標。"],
      cast({ game, enemy, point, origin, count, hit, targets, beam, impact, after, mod, sound, visualOnly }) {
        const list = visualOnly ? [] : targets(count, "strongest").filter(e => e !== enemy);
        for (let i = 0; i < count; i++) {
          const again = i > 0 && !list[i - 1], foe = i ? list[i - 1] ?? enemy : enemy, spot = foe ?? point;
          const shoot = () => {
            const at = foe && !foe.dead ? { x: foe.x, y: foe.y } : { x: spot.x, y: spot.y };
            beam(origin, at, CRIMSON, 7, 240);
            impact(at, 34, 1.3);
            // 準星跟著目標縮放鎖定。
            flyer(game, { draw: drawScope, ms: 1100, spin: 1.6, lift: 36, fade: 0.3, path: () => foe && !foe.dead ? foe : at });
            hit(foe, again ? 0.5 : 1, { mark: 0.15 + (mod.hit.mark ?? 0), markTime: 10 });
          };
          if (i) after(i * 0.14, () => { sound("gunfire"); shoot(); }); else shoot();
        }
      },
    },
    dragon_tail: {
      type: "single", tags: ["physical", "ranged", "single", "area", "fire"], pick: "strongest", range: 430, radius: 110,
      power: 0.26, color: 0xff5232, sound: "ef_fireball",
      text: ["Launches homing missiles at up to three marked enemies, each blast dealing 40% to everyone around it. Without a mark, one missile hits the strongest enemy for 60%.",
        "對最多三個被標記的敵人發射追蹤飛彈，爆炸波及周圍造成 40% 傷害。沒有標記時只朝最強的敵人發射一枚，威力 60%。"],
      cast({ game, enemy, point, origin, radius, area, after, targets, ring, str, sheet, impact, sound, shake, visualOnly }) {
        const locked = visualOnly ? [] : targets(60, "strongest").filter(e => marked(game, e)).slice(0, 3);
        const volley = locked.length ? locked : [enemy ?? point], power = locked.length ? 1 : 0.6;
        volley.forEach((foe, i) => {
          const last = { x: foe.x, y: foe.y }, side = (i % 2 ? -1 : 1) * (70 + i * 25), angle = Math.atan2(last.y - origin.y, last.x - origin.x) + Math.PI / 2;
          const where = () => { if (!foe.dead && !foe.removed) { last.x = foe.x; last.y = foe.y; } return last; };
          flyer(game, { draw: drawMissile, ms: 480, wait: i * 90, aim: true, fade: 0.02, path: p => {
            const at = move(mix(origin, where(), p * p), angle, Math.sin(p * Math.PI) * side);
            return { ...at, lift: 30 + Math.sin(p * Math.PI) * 60 };
          } });
          after(0.48 + i * 0.09, () => {
            const at = { ...where() };
            ring(at, radius, 0xff5232, 320);
            impact(at, 30, 1.6);
            sheet("fx_blast", at, { scale: 1.1 });
            for (let k = 0; k < 3; k++) str(`str_firehit${1 + k}`, move(at, k * 2.1, radius * 0.4), 0.9);
            sound("ef_firehit");
            shake(0.1, 3);
            area(at, e => e === foe ? power : power * 0.4, { knock: 80 });
          });
        });
      },
    },
    hammer_of_god: {
      type: "single", tags: ["physical", "ranged", "single", "area", "neutral"], pick: "strongest", range: 400, radius: 125,
      power: 0.14, color: HOLY, sound: "gs_tripleaction",
      text: ["Calls a pillar of thunder down on the strongest enemy: 40% to everyone around it and a 1 s stun for regular ones. Half again as strong against a marked enemy.",
        "召來巨大雷柱轟擊最強的敵人，周圍受到 40% 傷害，一般敵人暈眩 1 秒。目標身上有標記時威力變為 1.5 倍。"],
      cast({ game, enemy, point, radius, area, after, decal, ring, str, impact, sound, shake, random }) {
        const last = { ...point }, where = () => enemy && !enemy.dead ? { x: enemy.x, y: enemy.y } : last;
        decal({ kind: "circle", x: point.x, y: point.y, r: radius }, 0.4, HOLY);
        flyer(game, { ms: 420, wait: 330, lift: 0, fade: 0.8, path: where, draw: g => {
          g.poly([-34, -620, 34, -620, 15, 0, -15, 0]).fill({ color: HOLY, alpha: 0.5 }).poly([-14, -620, 14, -620, 6, 0, -6, 0]).fill({ color: 0xffffff, alpha: 0.95 });
          for (const side of [-1, 1]) {
            g.moveTo(side * 20, -600);
            for (let y = -520; y <= 0; y += 80) g.lineTo(side * (12 + random() * 26), y);
            g.stroke({ width: 3, color: 0x8fd0ff });
          }
          g.blendMode = "add";
        } });
        after(0.35, () => {
          const at = where(), power = enemy && marked(game, enemy) ? 1.5 : 1;
          ring(at, radius, HOLY, 420);
          ring(at, radius * 0.6, 0xffffff, 300);
          str("str_lightning", at, 1.3);
          impact(at, 20, 2);
          sound("hammerfall");
          shake(0.22, 6);
          area(at, e => (e === enemy ? 1 : 0.4) * power, { stun: 1, stunChance: 1, knock: 60 });
        });
      },
    },
    howling_mine: {
      type: "aoe", tags: ["physical", "ranged", "area", "fire"], pick: "random", range: 380, radius: 115, count: 3,
      power: 0.19, color: FIRE, sound: "ef_trapon",
      text: ["Shoots mines that stick to three random enemies and slow them. A moment later each howls and explodes, wherever its carrier has walked.",
        "把地雷射到三個隨機敵人身上並使其緩速；地雷跟著目標移動，片刻後發出尖嘯爆炸，炸傷周圍所有敵人。"],
      cast({ game, enemy, point, origin, radius, count, area, after, targets, status, ring, str, sheet, sparks, sound, shake, visualOnly }) {
        const foes = visualOnly ? [] : targets(count, "random"), list = [];
        for (let i = 0; i < count; i++) list.push(foes[i] ?? (foes.length ? foes[i % foes.length] : enemy ?? point));
        list.forEach((foe, i) => {
          // 目標不足時地雷會黏在同一隻身上，第二顆起威力減半。
          const again = list.indexOf(foe) < i, offset = move({ x: 0, y: 0 }, i * 2.1, again ? 16 : 0), last = { x: foe.x, y: foe.y };
          const where = () => { if (!foe.dead && !foe.removed) { last.x = foe.x; last.y = foe.y; } return { x: last.x + offset.x, y: last.y + offset.y }; };
          const wait = i * 0.08, fuse = 0.95 + wait;
          flyer(game, { draw: drawMine, ms: fuse * 1000 - wait * 1000, wait: wait * 1000, spin: 5, fade: 0.02,
            path: p => p < 0.2 ? { ...mix(origin, where(), p / 0.2), lift: 30 + Math.sin(p / 0.2 * Math.PI) * 40 } : { ...where(), lift: 44 } });
          if (foe.def) after(wait + 0.2, () => { if (!foe.dead) status(foe, { slow: 0.8 }); });
          after(fuse - 0.25, () => ring(where(), radius * 0.5, 0xff3a2a, 230));
          after(fuse, () => {
            const at = where();
            ring(at, radius, FIRE, 340);
            sheet("fx_blast", at, { scale: 1 });
            for (let k = 0; k < 4; k++) str(`str_firehit${1 + k % 3}`, move(at, k * 1.571, radius * 0.45), 0.95);
            sparks(at, "tex_pok1", { n: 8, tint: 0xffa04a, size: 0.4 });
            sound("ef_firehit");
            shake(0.1, 3);
            area(at, again ? 0.5 : 1, { knock: 110 });
          });
        });
      },
    },
  },
  talents: [
    {
      p0: "槍械專注", p1: "高速子彈", p2: "扳機反射", p3: "精密射擊", p4: "廣域散射", p5: "雙發連扣", p6: "敏捷步伐", p7: "賞金嗅覺", p8: "槍手活力",
      s1a1: "快步之舞", s1a2: "寬廣之舞", s1a3: "煙硝之舞", s1a4: "舞步", s1af: "雙重烈舞",
      s1b1: "槍管熱度", s1b2: "舞動爆擊", s1b3: "舞動印記", s1b4: "穩定槍管", s1bf: "烈火暴風",
      s2a1: "追加彈藥", s2a2: "瞬間裝填", s2a3: "絆足射擊", s2a4: "寬廣往返", s2af: "跳彈",
      s2b1: "重型彈頭", s2b2: "要害彈", s2b3: "衰弱彈", s2b4: "穩定往返", s2bf: "彈幕暴風",
    },
    {
      p0: "叛逆之眼", p1: "高額賞金", p2: "空尖彈", p3: "加長槍管", p4: "槍手直覺", p5: "叛逆疾速", p6: "穿甲彈", p7: "連擊擊錘", p8: "叛逆大衣",
      s1a1: "第二標記", s1a2: "迅速標記", s1a3: "釘足標記", s1a4: "衰弱標記", s1af: "標記裝填",
      s1b1: "緋紅鋒芒", s1b2: "要害標記", s1b3: "緋紅烙印", s1b4: "耐心標記", s1bf: "緋紅處決",
      s2a1: "寬廣龍尾", s2a2: "迅速龍尾", s2a3: "震懾龍尾", s2a4: "龍尾突進", s2af: "龍尾過載",
      s2b1: "龍牙火藥", s2b2: "龍牙爆擊", s2b3: "龍牙印記", s2b4: "穩定龍牙", s2bf: "巨龍爆破",
    },
    {
      p0: "彈藥帶", p1: "防彈背心", p2: "翻滾閃避", p3: "爆破區域", p4: "戰地繃帶", p5: "破片範圍", p6: "爆破反射", p7: "爆破求生", p8: "厚重大衣",
      s1a1: "寬廣雷鎚", s1a2: "迅速雷鎚", s1a3: "震懾雷鎚", s1a4: "雷鎚狂熱", s1af: "雙重雷鎚",
      s1b1: "雷鎚重量", s1b2: "雷鎚爆擊", s1b3: "雷鎚印記", s1b4: "沉著雷鎚", s1bf: "天怒雷鎚",
      s2a1: "追加地雷", s2a2: "速布地雷", s2a3: "燃燒地雷", s2a4: "地雷破片", s2af: "焦土",
      s2b1: "地雷火藥", s2b2: "震爆地雷", s2b3: "地雷印記", s2b4: "地雷引信", s2bf: "巨型地雷",
    },
  ],
};
