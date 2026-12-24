// 影狼（男）／朧（女）（忍者）：風魔手裏劍、苦無與分身。
// 飛行物與分身直接用角色身上既有的圖形類別畫，不需要新圖檔。
const PINK = 0xffb3d9, STEEL = 0xd8e4ff, FIRE = 0xff7a32, SHADE = 0x9a7bff, MOON = 0xffe9a8;
const female = game => game.look?.look?.gender === "f";
const move = (from, angle, length) => ({ x: from.x + Math.cos(angle) * length, y: from.y + Math.sin(angle) * length });

/** 一個會動的向量圖：path(0～1) 回傳世界座標，draw 畫在原點。隊友的畫面也會播放。 */
function flyer(game, { draw, path, ms, wait = 0, spin = 0, face, lift = 26, fade = 0.15, live }) {
  if (!game.fxRoom()) return;
  const start = path(0), view = new game.player.shadow.constructor(), anchor = { x: start.x, y: start.y };
  draw(view);
  view.alpha = 0;
  if (face) {
    const a = game.screenPos(start.x, start.y), b = game.screenPos(face.x, face.y);
    view.rotation = Math.atan2(b.y - a.y, b.x - a.x);
  }
  let t = -wait;
  game.addFx({ view, anchor, lift, upright: true, update(dt) {
    t += dt;
    if (t < 0) return false;
    if (live && !live()) return true;
    const p = Math.min(1, t / ms), at = path(p);
    anchor.x = at.x; anchor.y = at.y;
    view.rotation += spin * dt / 1000;
    view.alpha = Math.min(1, (1 - p) / fade);
    return p >= 1;
  } });
}
const drawHuuma = size => g => {
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2, at = (turn, r) => [Math.cos(a + turn) * r, Math.sin(a + turn) * r];
    g.poly([...at(-0.5, size * 0.26), ...at(0.06, size), ...at(0.5, size * 0.3)]).fill({ color: 0x7f8ba6 }).stroke({ width: 1.5, color: 0xf4f8ff });
  }
  g.circle(0, 0, size * 0.24).stroke({ width: size * 0.09, color: 0x4a546c });
};
const drawKunai = (blade, scale = 1) => g => {
  g.poly([16, 0, 3, -5, -3, 0, 3, 5].map(v => v * scale)).fill({ color: blade }).stroke({ width: 1, color: 0xffffff });
  g.moveTo(-3 * scale, 0).lineTo(-13 * scale, 0).stroke({ width: 3 * scale, color: 0x6b3a2a });
  g.circle(-15 * scale, 0, 2.6 * scale).stroke({ width: 1.4, color: blade });
};
const drawCharm = color => g => {
  g.roundRect(-7, -13, 14, 26, 2).fill({ color: 0xfff3d6 }).stroke({ width: 1.5, color });
  g.moveTo(0, -9).lineTo(0, 9).moveTo(-4, -5).lineTo(4, -5).moveTo(-4, 1).lineTo(4, 1).stroke({ width: 1.6, color });
};

/** 自己的分身站在 spot 揮刀；pose 秒後消失。follow 傳入函式時會跟著移動。 */
function shade(game, spot, target, ms, tint) {
  const player = game.player;
  if (!game.fxRoom() || !player.sprite?.sheets) return null;
  const twin = new player.constructor(player.def, player.sprite.sheets);
  twin.x = spot.x; twin.y = spot.y;
  twin.facingX = target.x - spot.x; twin.facingY = target.y - spot.y || 0.01;
  twin.sprite.tint = tint;
  twin.sprite.alpha = 0.7;
  game.entityLayer.addChild(twin.view);
  twin.attack();
  twin.update(0, 0, 0);
  let t = 0;
  const effect = { twin, view: new game.fxLayer.constructor(), update(dt) {
    t += dt;
    twin.sprite.alpha = 0.7 * Math.min(1, Math.max(0, ms - t) / 250);
    twin.update(dt / 1000, 0, 0);
    if (t < ms) return false;
    twin.view.destroy({ children: true });
    return true;
  } };
  game.addFx(effect);
  return effect;
}

const wounds = new WeakMap(); // 帶有十字傷的敵人 → 到期時間
const charms = new WeakMap(); // 角色 → 目前這一輪符咒

export default {
  names: { m: { en: "Kagerou", zh: "影狼" }, f: { en: "Oboro", zh: "朧" } },
  outfit: { hue: 268, saturation: 0.85, light: 0.92 },
  hp: 0.15,
  // 忍者的二轉招式本來就強，共用天賦全額套用會超過其他三轉（單隻與 12 隻的綜合傷害 1.45 倍）。
  passive: [0.4, 1, 0.5],
  skills: {
    swirling_petal: {
      type: "aoe", tags: ["physical", "ranged", "area", "neutral"], ground: true, pick: "cluster", range: 340, radius: 135, count: 5,
      power: 0.045, color: PINK, sound: "nj_throw",
      text: ["Throws a giant Huuma shuriken that circles five times over the largest group. The last lap cuts twice as deep.",
        "把巨大的風魔手裏劍擲向敵人最密集處，在上空迴旋五圈切割底下所有敵人，最後一圈傷害加倍。"],
      cast({ game, point, origin, radius, count, area, repeat, decal, sparks, slash, sound, random }) {
        const lap = 0.26, fly = 0.22, total = fly + lap * count, turn = random() * 6.28;
        decal({ kind: "circle", x: point.x, y: point.y, r: radius }, total + 0.1);
        flyer(game, { draw: drawHuuma(46), ms: total * 1000, spin: 26, lift: 38, path: p => {
          const t = p * total;
          if (t < fly) return { x: origin.x + (point.x - origin.x) * t / fly, y: origin.y + (point.y - origin.y) * t / fly };
          const wide = radius * 0.5 * Math.min(1, (t - fly) / lap);
          return move(point, turn + (t - fly) / lap * Math.PI * 2, wide);
        } });
        sparks(point, "tex_pok2", { n: 16, tint: PINK, ms: total * 1000, size: 0.3 });
        repeat(count, lap, i => {
          const last = i === count - 1;
          slash(point, radius * (last ? 1 : 0.8), turn + i, last ? 0xffffff : PINK, Math.PI * 2.1, 260);
          if (i % 2) sound("nj_throw");
          area(point, last ? 2 : 1, { knock: last ? 120 : 0 });
        }, fly);
      },
    },
    spirit_charm: {
      type: "buff", tags: ["buff", "physical", "hybrid", "area", "fire"], self: true, range: 300, radius: 145, duration: 12,
      damage: 1.8, power: 1, color: FIRE, sound: "ef_firewall",
      text: ["Fire charms burst around you and keep circling, burning nearby enemies every 2 s. +5% damage for you and +6% haste for the party while they last.",
        "火符在身邊炸開後持續環繞，每 2 秒灼燒靠近的敵人。期間自己傷害 +5%，自己與附近隊友冷卻加速 +6%。"],
      cast({ game, origin, radius, duration, area, repeat, buff, ring, str, visualOnly }) {
        const color = female(game) ? 0xff5f8f : FIRE, player = game.player, cast = {};
        // 重新施放會換掉舊的符咒，不會疊加。
        const current = () => charms.get(player) === cast;
        charms.set(player, cast);
        ring(origin, radius, color, 460);
        for (let k = 0; k < 5; k++) {
          str(`str_firehit${1 + k % 3}`, move(origin, k * 1.257, radius * 0.6), 0.9);
          flyer(game, { draw: drawCharm(color === FIRE ? 0xd23a12 : 0xd21f5c), ms: duration * 1000, lift: 34, fade: 0.04, live: current,
            path: p => move(player, k * 1.257 + p * duration * 2.1, 62) });
        }
        area(origin, 3, { knock: 90 });
        repeat(Math.floor(duration / 2), 2, i => {
          if (!current()) return;
          const at = visualOnly ? origin : { x: player.x, y: player.y };
          ring(at, radius, color, 300);
          str("str_firehit2", move(at, i * 2.4, radius * 0.55), 0.7);
          area(at, 1);
        }, 2);
        buff({ damage: 0.05 });
        buff({ haste: 6 }, { party: true });
      },
    },
    kunai_explosion: {
      type: "aoe", tags: ["physical", "ranged", "area", "fire"], pick: "cluster", range: 360, radius: 145, count: 1,
      power: 0.34, color: FIRE, sound: "nj_throw",
      text: ["Plants an explosive kunai in the largest group. After a short fuse it blows everyone away. Extra kunai look for other groups.",
        "把綁著火藥的苦無插進最大的一群敵人中間，引信燒完後爆炸並炸飛周圍敵人。追加的苦無會找其他目標。"],
      cast({ game, point, origin, radius, count, enemy, area, after, targets, str, ring, impact, sparks, shake, sound, visualOnly }) {
        const others = visualOnly ? [] : targets(count + 4, "cluster").filter(e => e !== enemy && Math.hypot(e.x - point.x, e.y - point.y) > radius * 0.6);
        for (let i = 0; i < count; i++) {
          const spot = i ? others[i - 1] ?? move(point, i * 2.1, 40) : point, at = { x: spot.x, y: spot.y }, wait = i * 0.12;
          flyer(game, { draw: drawKunai(0xff9a5a, 1.3), ms: 180, wait: wait * 1000, face: at, fade: 0.01,
            path: p => ({ x: origin.x + (at.x - origin.x) * p, y: origin.y + (at.y - origin.y) * p }) });
          // 插在地上冒火花，直到引爆。
          flyer(game, { draw: drawKunai(0xff7a4a, 1.3), ms: 450, wait: wait * 1000 + 180, face: { x: at.x, y: at.y + 40 }, lift: 12, fade: 0.05, path: () => at });
          after(wait + 0.2, () => sparks(at, "tex_pok1", { n: 6, tint: 0xffd27a, ms: 420, size: 0.25 }));
          after(wait + 0.62, () => {
            ring(at, radius, FIRE, 380);
            impact(at, 20, 1.6);
            for (let k = 0; k < 5; k++) str(`str_firehit${1 + k % 3}`, move(at, k * 1.257, radius * 0.5), 1.1);
            sound("ef_firehit");
            shake(0.14, 4);
            area(at, i ? 0.6 : 1, { knock: 230 });
          });
        }
      },
    },
    kunai_splash: {
      type: "projectile", tags: ["physical", "ranged", "projectile", "area", "neutral"], self: true, range: 270, radius: 290, count: 16, countCards: 4,
      power: 0.13, color: STEEL, sound: "nj_throw",
      text: ["Hurls 16 kunai in eight directions, two waves. Each kunai pierces its first target and stops in the second.",
        "朝八個方向分兩輪射出 16 把苦無，每把貫穿第一個敵人後停在第二個敵人身上。"],
      cast({ game, origin, radius, scale, count, around, hit, repeat, impact, targets, random, sound, visualOnly }) {
        const [near] = visualOnly ? [] : targets(1, "nearest");
        const base = near ? Math.atan2(near.y - origin.y, near.x - origin.x) : random() * Math.PI, half = 26 * scale;
        repeat(Math.ceil(count / 8), 0.13, wave => {
          const from = visualOnly ? origin : { x: game.player.x, y: game.player.y };
          if (wave) sound("nj_throw");
          const lanes = Math.min(8, count - wave * 8);
          for (let k = 0; k < lanes; k++) {
            // 每一輪稍微轉個角度，但第一把永遠瞄準最近的敵人。
            const angle = base + k * Math.PI / 4 + (k ? wave * 0.2 : 0), dx = Math.cos(angle), dy = Math.sin(angle), end = move(from, angle, radius);
            flyer(game, { draw: drawKunai(0xc9d6f5), ms: 260, face: end, fade: 0.2, path: p => move(from, angle, 20 + (radius - 20) * p) });
            around(from).map(e => ({ e, along: (e.x - from.x) * dx + (e.y - from.y) * dy, off: Math.abs((e.y - from.y) * dx - (e.x - from.x) * dy) }))
              .filter(h => h.along > -10 && h.off <= half + h.e.def.radius * 0.5).sort((a, b) => a.along - b.along).slice(0, 2)
              .forEach(({ e }, n) => { impact(e, 26, 0.6); hit(e, n ? 0.75 : 1, { knock: 40 }, from); });
          }
        });
      },
    },
    cross_slash: {
      type: "single", tags: ["physical", "melee", "single", "burst", "neutral"], pick: "strongest", range: 260, count: 1, swing: true,
      power: 0.16, color: 0xff5c7a, sound: "sonicblow",
      text: ["Two crossing cuts on the strongest enemy. The cross wound raises damage it takes by 8% for 5 s, and hitting a wounded enemy again deals 30% more.",
        "對最強的敵人斬出十字兩刀，留下 5 秒的十字傷，受到的傷害 +8%。再次斬中帶有十字傷的敵人時，本招傷害 +30%。"],
      cast({ game, enemy, point, count, hit, repeat, slash, str, impact, mod, sound, visualOnly }) {
        const deep = enemy && (wounds.get(enemy) ?? 0) > game.time ? 1.3 : 1;
        repeat(count * 2, 0.11, i => {
          const at = visualOnly || !enemy || enemy.dead ? point : { x: enemy.x, y: enemy.y }, side = i % 2 ? 1 : -1;
          // 兩道交叉的長刀光。
          flyer(game, { ms: 380, fade: 0.6, lift: 34, path: () => at, draw: g => {
            const x = 62 * side;
            g.poly([-x, -46, 7 * side, -9, x, 46, -7 * side, 9]).fill({ color: 0xff3d63, alpha: 0.9 });
            g.moveTo(-x, -46).lineTo(x, 46).stroke({ width: 4, color: 0xffffff, cap: "round" });
          } });
          if (i % 2) { str("str_setsudan", at, 0.7); impact(at, 34, 1.1); sound("hit_sword"); }
          hit(enemy, deep * (i > 1 ? 0.6 : 1), { mark: 0.08 + (mod.hit.mark ?? 0), markTime: 5 });
          if (enemy && !visualOnly) wounds.set(enemy, game.time + 5);
        });
      },
    },
    shadow_warrior: {
      type: "single", tags: ["physical", "melee", "single", "neutral"], pick: "strongest", range: 330, radius: 95, count: 1, duration: 8,
      damage: 6, power: 1, color: SHADE, sound: "cloaking",
      text: ["Your shadow slashes the strongest enemy three times, then strikes again every 2 s. Critical chance +5% while it lasts. Oboro's moonlit shadow cuts wide arcs instead: fewer cuts, but they hit everyone nearby.",
        "影分身出現在最強的敵人身旁連斬三刀，之後每 2 秒再次現身突襲，期間暴擊率 +5%。朧召喚的是月影，改斬兩道月弧，刀數較少但能波及周圍敵人。"],
      cast({ game, enemy, point, count, radius, duration, hit, area, after, repeat, buff, slash, sparks, targets, sound, visualOnly }) {
        const moon = female(game), tint = moon ? MOON : SHADE, cuts = moon ? 2 : 3;
        const strike = (target, spot, index, power) => {
          const at = target && !target.dead ? { x: target.x, y: target.y } : spot;
          const stand = move(at, index * 2.1 + 0.6, 44);
          shade(game, stand, at, 620, tint);
          sparks(stand, "tex_alpha_center", { n: 6, tint, ms: 500, size: 0.3 });
          repeat(cuts, 0.13, i => {
            const now = target && !target.dead ? { x: target.x, y: target.y } : at;
            if (i) sound("hit_sword");
            if (moon) {
              slash(now, radius, i * Math.PI + index, MOON, Math.PI * 1.5, 340);
              area(now, e => (e === target ? 1.35 : 0.7) * power, { knock: 30 });
            } else {
              slash(now, 52, i * 2.1 + index, SHADE, Math.PI * 1.1, 260);
              hit(target, power);
            }
          }, 0.08);
        };
        for (let k = 0; k < count; k++) strike(enemy, point, k, k ? 0.6 : 1);
        for (let t = 2; t <= duration + 0.01; t += 2) after(t, () => {
          const [next] = targets(1, "strongest");
          if (next) strike(next, next, t, 0.5);
        });
        if (!visualOnly) buff({ crit: 0.05 });
      },
    },
  },
  talents: [
    {
      p0: "忍者集中", p1: "風魔握法", p2: "忍者反射", p3: "忍者精準", p4: "廣域投擲", p5: "雙重投擲", p6: "忍者步法", p7: "獵物感知", p8: "忍者活力",
      s1a1: "追加迴旋", s1a2: "快速出手", s1a3: "束縛花瓣", s1a4: "寬廣迴旋", s1af: "雙重花亂",
      s1b1: "風魔之刃", s1b2: "花瓣爆擊", s1b3: "花瓣印記", s1b4: "穩定迴旋", s1bf: "風魔暴風",
      s2a1: "持久符咒", s2a2: "符咒墨水", s2a3: "符咒步伐", s2a4: "符咒狂怒", s2af: "無盡符咒",
      s2b1: "火之封印", s2b2: "擴散烈焰", s2b3: "燃燒意志", s2b4: "熾熱符筆", s2bf: "符咒重置",
    },
    {
      p0: "苦無袋", p1: "鐵網內襯", p2: "煙幕", p3: "爆破範圍術", p4: "忍者藥草", p5: "廣域爆破", p6: "苦無反射", p7: "忍者求生", p8: "厚實鎖甲",
      s1a1: "追加苦無", s1a2: "短引信", s1a3: "燃燒苦無", s1a4: "爆炸碎片", s1af: "火焰之地",
      s1b1: "填實火藥", s1b2: "爆震", s1b3: "爆破封印", s1b4: "速燃引信", s1bf: "大爆炸",
      s2a1: "成束苦無", s2a2: "快速拔取", s2a3: "絆足苦無", s2a4: "寬廣散射", s2af: "彈跳苦無",
      s2b1: "苦無鋒刃", s2b2: "要害苦無", s2b3: "放血苦無", s2b4: "穩定手法", s2bf: "苦無暴雨",
    },
    {
      p0: "影之羈絆", p1: "大型獵物", p2: "刀鋒", p3: "影之投擲", p4: "暗殺直覺", p5: "影之疾速", p6: "貫穿斬", p7: "雙重暗影", p8: "影之斗篷",
      s1a1: "第二道十字", s1a2: "迅捷斬擊", s1a3: "深刻傷口", s1a4: "震懾斬", s1af: "終結十字",
      s1b1: "十字鋒刃", s1b2: "要害十字", s1b3: "十字印記", s1b4: "沉靜之刃", s1bf: "完美十字",
      s2a1: "第二分身", s2a2: "迅影", s2a3: "踏影步", s2a4: "殘留暗影", s2af: "無盡之影",
      s2b1: "影刃", s2b2: "暗影爆擊", s2b3: "暗影印記", s2b4: "暗影耐心", s2bf: "暗影處決",
    },
  ],
};
