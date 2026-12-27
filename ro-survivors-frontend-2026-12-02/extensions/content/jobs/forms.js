// 職業星盤的「換一種打法」終點：三轉招式點到終點 a 或 b 時，改用這裡的施放方式。
// 十字斬首者、咒術士、盧恩騎士、遊俠、大主教的寫在各自的職業檔裡；其他職業用下面這幾種共用的出招形狀組成。
// 威力寫相對值就好，整體倍率由 tests/tree-balance.mjs 量出來放在 tree/power.js。
const TAU = Math.PI * 2;
const polar = (at, angle, r) => ({ x: at.x + Math.cos(angle) * r, y: at.y + Math.sin(angle) * r });
const me = c => ({ x: c.game.player.x, y: c.game.player.y });
/** 攻擊次數比原本多幾次：小星、天賦與升級卡都算。 */
const more = c => Math.max(0, c.count - (c.skill.count ?? 1));
const angleTo = (from, to) => Math.atan2(to.y - from.y, to.x - from.x);
/** 敵人最多的方向；附近沒有人就隨便挑一個。 */
function heading(c, range = 440) {
  const prey = c.targets(1, "cluster", range)[0] ?? c.enemy;
  return prey ? angleTo(c.origin, prey) : c.random() * TAU;
}
/** 一次爆炸：畫圈、特效、傷害。look 是 [特效名稱, 大小, 火花貼圖]。 */
function boom(c, at, size, ratio, extra = {}, look = []) {
  c.ring(at, size, c.skill.color, 360);
  const [name, big = 1, spark] = look;
  if (name?.startsWith("fx_")) c.sheet(name, at, { scale: big * size / 95 }); else if (name) c.str(name, at, big);
  if (spark) c.sparks(at, spark, { n: 8, tint: c.skill.color, size: .5 });
  c.area(at, ratio, extra, size);
}

/** 往前一路推進。 */
function march(c, { n = 4, step = 105, gap = .16, size, ratio = 1, extra, look, turn = 0 }) {
  const angle = heading(c) + turn;
  c.repeat(n, gap, i => { boom(c, polar(c.origin, angle, step * (i + .5) * c.scale), size, ratio, extra, look); if (i % 2) c.sound(c.skill.sound); });
}
/** 飛出去再捲回來。 */
function sweepBack(c, { n = 12, far = 380, gap = .12, size, ratio = 1, extra, look }) {
  const angle = heading(c);
  c.repeat(n, gap, i => {
    const at = polar(c.origin, angle, Math.sin((i + .5) / n * Math.PI) * far * c.scale);
    c.slash(at, size * .85, i * 1.7, c.skill.color, TAU, 260);
    if (look && i % 2) c.str(look[0], at, look[1] ?? 1);
    c.area(at, ratio, extra, size);
  });
}
/** 跟著自己走，邊走邊打。 */
function roam(c, { n = 8, gap = .3, size, ratio = 1, extra, look, pull = 0 }) {
  c.repeat(n, gap, i => {
    const at = me(c);
    c.slash(at, size * .9, i * 2.1, c.skill.color, TAU, 300);
    if (pull && i % 3 === 0) c.game.vortexPull(at.x, at.y, pull * c.scale, .4);
    boom(c, at, size, ratio, extra, i % 2 ? look : []);
  });
}
/** 一次換一個目標；jump 會衝到敵人身邊。旁邊的敵人受到 splash 比例。 */
function chase(c, { n = 4, gap = .15, range = 440, size = 90, ratio = 1, splash = .4, extra, look, jump = false, pick = "strongest", width = 9 }) {
  const list = c.targets(n, pick, range);
  c.repeat(n, gap, i => {
    let prey = list[i % Math.max(1, list.length)];
    if (!prey || prey.dead) prey = c.targets(1, "nearest", range)[0];
    if (!prey) return;
    if (jump) c.leap(prey, 60);
    c.beam(me(c), prey, c.skill.color, width, 230);
    c.impact(prey, 30, 1);
    if (look) c.str(look[0], prey, look[1] ?? 1);
    if (i % 2) c.sound(c.skill.sound);
    c.area({ x: prey.x, y: prey.y }, e => e === prey ? ratio : ratio * splash, extra, size * c.scale);
  });
}
/** 先把敵人吸成一團再引爆（首領不會被拉動）。 */
function gather(c, { at = c.point, wait = .7, pull = 300, size, ratio = 1, extra, look }) {
  c.decal({ kind: "circle", x: at.x, y: at.y, r: size }, wait + .1);
  c.ring(at, pull * c.scale * .8, c.skill.color, 420);
  c.game.vortexPull(at.x, at.y, pull * c.scale, wait);
  c.after(wait, () => { boom(c, at, size, ratio, extra, look); c.shake(.2, 5); });
}
/** 往四面八方放射直線。 */
function star(c, { arms = 6, rounds = 1, length = 330, width = 70, ratio = 1, gap = .22, extra }) {
  const from = heading(c);
  c.repeat(rounds, gap, r => {
    for (let k = 0; k < arms; k++) {
      const a = from + (k + r * .5) * TAU / arms;
      c.beam(c.origin, polar(c.origin, a, length * c.scale), c.skill.color, 12, 260);
      c.line(polar(c.origin, a, 100), length * c.scale, width * c.scale, ratio, extra);
    }
    if (r) c.sound(c.skill.sound);
  });
}
/** 往一個方向打穿一整排。 */
function pierce(c, { n = 1, gap = .12, length = 460, width = 110, ratio = 1, extra, wait = 0 }) {
  const a = heading(c, length);
  if (wait) { c.decal({ kind: "line", ...c.origin, ang: a, len: length * c.scale, w: width * c.scale }, wait); c.sparks(c.origin, "tex_alpha_center", { n: 12, tint: c.skill.color, ms: wait * 1000 }); }
  c.repeat(n, gap, i => {
    c.beam(c.origin, polar(c.origin, a, length * c.scale), i % 2 ? 0xffffff : c.skill.color, width * .3, 320);
    c.line(polar(c.origin, a, 100), length * c.scale, width * c.scale, ratio, extra);
    if (i || wait) c.sound(c.skill.sound);
  }, wait);
}
/** 在四周埋好，再往敵人腳下多埋一個，過一下一起引爆。 */
function mines(c, { n = 6, r = 150, wait = 1, size, ratio = 1, extra, look }) {
  const from = c.random() * TAU, spots = Array.from({ length: n }, (_, k) => polar(c.origin, from + k * TAU / n, r * c.scale)).concat({ x: c.point.x, y: c.point.y });
  for (const at of spots) { c.decal({ kind: "circle", ...at, r: size }, wait + .1); c.sparks(at, "tex_pok1", { n: 4, tint: c.skill.color, ms: wait * 900, size: .3 }); }
  c.after(wait, () => { for (const at of spots) boom(c, at, size, ratio, extra, look); c.shake(.16, 4); });
}
/** 留在原地持續作用。 */
function linger(c, { at = c.point, n = 8, gap = .5, size, ratio = 1, extra, look }) {
  c.decal({ kind: "circle", x: at.x, y: at.y, r: size }, n * gap + .3);
  c.repeat(n, gap, i => { boom(c, at, size, ratio, extra, i % 2 ? [] : look); });
}
/** 大爆炸之後分裂成好幾個小爆炸。 */
function split(c, { at = c.point, n = 5, size, ratio = 1, small = .5, spread = 1.1, extra, look }) {
  boom(c, at, size, ratio, extra, look); c.shake(.16, 4);
  const from = c.random() * TAU;
  c.after(.28, () => { for (let k = 0; k < n; k++) boom(c, polar(at, from + k * TAU / n, size * spread), size * .6, small, extra, look && [look[0], (look[1] ?? 1) * .6]); });
}
/** 轉一圈噴過去。 */
function sweep(c, { n = 6, gap = .13, length, degrees = 66, ratio = 1, extra, look }) {
  const from = heading(c);
  c.repeat(n, gap, i => {
    const a = from + i * TAU / 6;
    c.fan(a, length, degrees, c.skill.color);
    if (look) for (const r of [.35, .7]) c.str(look[0], polar(c.origin, a, length * r), .6 + r * .6);
    c.cone(polar(c.origin, a, 100), length, degrees, ratio, extra);
  });
}
/** 好幾顆繞著自己轉。 */
function orbit(c, { n = 3, secs = 5, r = 120, size = 70, ratio = 1, extra, look }) {
  c.repeat(Math.round(secs / .25), .25, i => {
    for (let k = 0; k < n; k++) {
      const at = polar(me(c), i * .75 + k * TAU / n, r * c.scale);
      c.slash(at, size * .6, i, c.skill.color, TAU, 240);
      if (look && i % 3 === 0) c.str(look[0], at, look[1] ?? .7);
      c.area(at, ratio, extra, size * c.scale);
    }
  });
}
/** 亂數落在附近的敵人身上。 */
function rain(c, { n = 8, gap = .12, range = 440, size, ratio = 1, extra, look }) {
  c.repeat(n, gap, i => {
    const [prey] = c.targets(1, i % 3 ? "random" : "cluster", range);
    if (!prey) return;
    const at = { x: prey.x, y: prey.y };
    c.beam({ x: at.x, y: at.y - 380 }, at, c.skill.color, 12, 260);
    boom(c, at, size, ratio, extra, look);
    if (i % 3 === 1) c.sound(c.skill.sound);
  });
}
/** 修羅的氣彈：打出全部，回傳每顆加成後的倍率。 */
function spheres(c, each) { const n = c.game.buffs.get("suraKi")?.value ?? 0; c.game.buffs.delete("suraKi"); return 1 + each * n; }
const marked = (c, e) => e.markUntil > c.game.time;

const FIRE = ["str_firehit1", 1.1, "tex_pok1"], HOLY = ["str_holyhit", 1.1], DUST = ["str_dust", 1.2, "tex_stone"], HIT = ["str_dkhit", 1.1], BLAST = ["fx_blast", 1, "tex_pok1"], WIND = ["str_windhit1", 1], BOLT = ["str_lightning", 1], ICE = ["fx_icemine", .9, "tex_pok1"];

export const FORMS = Object.freeze({
  // ───── 修羅 ─────
  third_skynet_blow: {
    a: c => { const k = spheres(c, .1); roam(c, { n: 6 + more(c) * 2, gap: .3, size: c.radius * .85, ratio: .5 * k, pull: 260, look: HIT }); },
    b: c => { const k = spheres(c, .12); chase(c, { n: 5 + more(c), gap: .16, jump: true, pick: "random", size: 120, splash: .8, ratio: .6 * k, extra: { knock: 40 }, look: HIT }); },
  },
  third_rampage_blaster: {
    a: c => { const k = spheres(c, .1); march(c, { n: 4 + more(c), size: c.radius * .75, ratio: .6 * k, extra: { knock: 80 }, look: HIT }); },
    b: c => { const k = spheres(c, .12); gather(c, { pull: 330, size: c.radius * 1.1, ratio: (1.2 + more(c) * .4) * k, extra: { knock: 160 }, look: HIT }); },
  },
  third_tiger_cannon: {
    a: c => { const k = spheres(c, .06); chase(c, { n: 3 + more(c), gap: .2, jump: true, size: 95, splash: .35, ratio: .6 * k, look: HIT, width: 20 }); },
    b: c => { const k = spheres(c, .08); c.sparks(c.origin, "tex_alpha_center", { n: 14, tint: 0xff8a5a, ms: 600 }); c.after(.6, () => { const at = c.targets(1, "strongest", 260)[0] ?? c.point; boom(c, { x: at.x, y: at.y }, 190 * c.scale, e => (e === at ? 1.4 : .9) * (1 + more(c) * .4) * k, { knock: 140, stun: 1, stunChance: .5 }, HIT); c.shake(.25, 7); }); },
  },
  third_knuckle_arrow: {
    a: c => star(c, { arms: 5 + more(c), length: 380, width: 75, ratio: .7, extra: { knock: 120 } }),
    b: c => sweepBack(c, { n: 10 + more(c) * 2, far: 420, size: 85 * c.scale, ratio: .4, look: HIT }),
  },
  // ───── 皇家禁衛隊 ─────
  third_cannon_spear: {
    a: c => star(c, { arms: 6, rounds: 1 + more(c), length: 360, width: 80, ratio: .7, extra: { knock: 50 } }),
    b: c => pierce(c, { n: 1 + more(c), wait: .45, length: 560, width: 170, ratio: 1.8, extra: { knock: 90 } }),
  },
  third_shield_press: {
    a: c => chase(c, { n: 3 + more(c), gap: .24, jump: true, size: 85, splash: .5, ratio: .7, extra: { stun: 1, stunChance: 1 }, look: ["str_guardstance", .8] }),
    b: c => c.repeat(1 + more(c), .4, i => boom(c, { x: c.point.x, y: c.point.y }, 185 * c.scale, e => (e === c.enemy ? 1 : .7) * (i ? .6 : 1), { stun: 1.2, stunChance: 1, knock: 60 }, DUST)),
  },
  third_earth_drive: {
    a: c => march(c, { n: 5 + more(c), step: 95, size: c.radius * .55, ratio: 1.6, extra: { knock: 40, slow: 1 }, look: DUST }),
    b: c => roam(c, { n: 6 + more(c), gap: .45, size: c.radius * .9, ratio: .55, extra: { knock: 25 }, look: DUST }),
  },
  third_genesis_ray: {
    a: c => rain(c, { n: 6 + more(c) * 2, size: c.radius * .55, ratio: .7, look: HOLY }),
    b: c => linger(c, { n: 8 + more(c), gap: .45, size: c.radius, ratio: .4, look: ["str_cross", 1.1] }),
  },
  // ───── 機械工匠 ─────
  third_arms_cannon: {
    a: c => march(c, { n: 5 + more(c), step: 110, gap: .14, size: c.radius * .9, ratio: 2, extra: { knock: 60 }, look: BLAST }),
    b: c => split(c, { n: 5 + more(c) * 2, size: c.radius, ratio: 1, small: .5, extra: { knock: 60 }, look: BLAST }),
  },
  third_flame_launcher: {
    a: c => sweep(c, { n: 6 + more(c), length: c.radius, ratio: .9, extra: { bleed: .15 }, look: ["str_firehit2"] }),
    b: c => { const a = heading(c); c.fan(a, c.radius, 62); c.cone(polar(c.origin, a, 100), c.radius, 62, 1.2, { bleed: .15 }); linger(c, { at: polar(c.origin, a, c.radius * .55), n: 8 + more(c), gap: .5, size: c.radius * .55, ratio: .35, look: FIRE }); },
  },
  third_silver_sniper: {
    a: c => { const n = c.count; for (let k = 0; k < n; k++) { const at = polar(c.origin, k * TAU / n + .5, 58); c.turret(at, { every: 1, pick: "strongest", sprite: "cruiser", scale: .95, shoot: prey => { for (const e of [prey, ...c.around(prey, 170).filter(e => e !== prey)].slice(0, 4)) { c.beam(at, e, 0xe6eeff, 5, 200); c.impact(e, 30, .7); c.hit(e, .7, {}, at); } } }); } },
    b: c => { const n = c.count; for (let k = 0; k < n; k++) { const at = polar(c.origin, k * TAU / n + .5, 58); c.turret(at, { every: 1.2, pick: "strongest", sprite: "cruiser", scale: 1.15, shoot: prey => { c.beam(at, prey, 0xffc46b, 10, 260); boom(c, { x: prey.x, y: prey.y }, 105 * c.scale, e => e === prey ? 1 : .6, { knock: 50 }, BLAST); } }); } },
  },
  third_vulcan_arm: {
    a: c => sweep(c, { n: 6 + more(c), gap: .1, length: 330 * c.scale, degrees: 60, ratio: .7 }),
    b: c => pierce(c, { n: c.count + 2, gap: .08, length: 480, width: 80, ratio: .6, extra: { knock: 15 } }),
  },
  // ───── 基因學者 ─────
  third_cart_cannon: {
    a: c => chase(c, { n: 3 + more(c), gap: .22, size: c.radius, splash: .6, ratio: .6, extra: { knock: 70 }, look: DUST, width: 18 }),
    b: c => split(c, { n: 6 + more(c) * 2, size: c.radius * 1.1, ratio: 1, small: .45, extra: { knock: 80 }, look: BLAST }),
  },
  third_cart_tornado: {
    a: c => sweepBack(c, { n: 12 + more(c) * 2, size: c.radius * .7, ratio: 1.6, extra: { knock: 20 }, look: DUST }),
    b: c => roam(c, { n: 9 + more(c) * 2, gap: .28, size: c.radius, ratio: .4, pull: 280, look: DUST }),
  },
  third_spore_explosion: {
    a: c => rain(c, { n: 5 + more(c) * 2, gap: .16, size: c.radius * .8, ratio: .7, look: ["str_venomsplasher", .9] }),
    b: c => gather(c, { at: c.point, wait: .9, pull: 320, size: c.radius * 1.3, ratio: 1.3 + more(c) * .4, extra: { bleed: .2 }, look: ["str_venomsplasher", 1.5] }),
  },
  third_acid_demonstration: {
    a: c => chase(c, { n: c.count + 2, gap: .12, size: 90, splash: .5, ratio: .7, extra: { mark: .08, markTime: 4 }, look: ["str_venomsplasher", .7] }),
    b: c => linger(c, { at: c.enemy ? { x: c.enemy.x, y: c.enemy.y } : c.point, n: 8 + more(c), gap: .45, size: 135 * c.scale, ratio: e => .5 * (e.def.boss ? 1.5 : 1), extra: { slow: .6 }, look: ["str_venomsplasher", 1] }),
  },
  // ───── 元素使 ─────
  third_varetyr_spear: {
    a: c => rain(c, { n: 4 + more(c) * 2, gap: .14, size: c.radius * .8, ratio: .7, look: BOLT }),
    b: c => pierce(c, { n: 2 + more(c), gap: .2, length: 520, width: 130, ratio: 1, extra: { stun: .6, stunChance: .3 } }),
  },
  third_psychic_wave: {
    a: c => roam(c, { n: c.count + 1, gap: .4, size: c.radius * 1.05, ratio: 1, look: ["str_dkhit", 1] }),
    b: c => march(c, { n: c.count, step: 80, gap: .14, size: c.radius * .8, ratio: 4, extra: { knock: 30 }, look: ["str_dkhit", 1] }),
  },
  third_fire_walk: {
    a: c => { c.buff({ speed: .12 }); orbit(c, { n: 3, secs: c.duration, r: 115, size: 75, ratio: .5, look: ["str_firehit1", .7] }); },
    b: c => { c.buff({ speed: .12 }); c.repeat(Math.round(c.duration / .8), .8, () => { const at = me(c); c.after(.7, () => boom(c, at, 125 * c.scale, 1.2, { knock: 40 }, FIRE)); }); },
  },
  third_diamond_dust: {
    a: c => rain(c, { n: c.count + 3, gap: .1, size: c.radius * .55, ratio: .9, extra: { freeze: .8 }, look: ICE }),
    b: c => { linger(c, { at: c.point, n: 7 + more(c), gap: .5, size: c.radius * 1.05, ratio: .8, extra: { slow: 1 }, look: ICE }); },
  },
  // ───── 魅影追蹤者 ─────
  third_triangle_shot: {
    a: c => star(c, { arms: 6 + more(c), length: 380, width: 60, ratio: .8 }),
    b: c => chase(c, { n: c.count + 2, gap: .09, size: 60, splash: .5, ratio: .8, look: HIT }),
  },
  third_fatal_menace: {
    a: c => chase(c, { n: 5, gap: .17, jump: true, pick: "random", size: 115, splash: .8, ratio: .5, look: HIT }),
    b: c => roam(c, { n: 6, gap: .28, size: c.radius * .95, ratio: .4, extra: { bleed: .15 }, look: HIT }),
  },
  third_feint_bomb: {
    a: c => mines(c, { n: 5 + more(c), r: 160, wait: .9, size: c.radius * .75, ratio: .7, extra: { knock: 60 }, look: BLAST }),
    b: c => gather(c, { at: c.origin, wait: .9, pull: 360, size: c.radius * 1.25, ratio: 1.3 + more(c) * .4, extra: { knock: 100 }, look: BLAST }),
  },
  third_reproduce: {
    a: c => rain(c, { n: c.count + 3, gap: .13, size: c.radius * .7, ratio: 0.4, extra: { stun: .8, stunChance: .2 }, look: ["str_meteor1", .9] }),
    b: c => linger(c, { n: c.count + 3, gap: .4, size: c.radius * 1.1, ratio: 0.35, extra: { freeze: .5 }, look: ICE }),
  },
  // ───── 宮廷樂師／浪姬舞者 ─────
  third_severe_rainstorm: {
    a: c => c.repeat(c.count + 2, .28, i => { const at = polar(me(c), i * 2.4, 90 * c.scale); boom(c, at, c.radius * .85, .7, {}, i % 2 ? ["str_windhit2", 1] : []); }),
    b: c => rain(c, { n: c.count + 2, gap: .13, size: c.radius * .6, ratio: .8, look: WIND }),
  },
  third_great_echo: {
    a: c => { const a = heading(c); c.repeat(c.count + 1, .2, i => { c.fan(a, c.radius * 1.5, 80); c.str("str_loud", polar(c.origin, a, 90 + i * 60), 1); c.cone(polar(c.origin, a, 100), c.radius * 1.5, 80, 1, { knock: 40 }); }); },
    b: c => roam(c, { n: c.count + 4, gap: .45, size: c.radius * .95, ratio: .6, look: ["str_loud", 1] }),
  },
  third_reverberation: {
    a: c => mines(c, { n: 4 + more(c), r: 170, wait: .8, size: c.radius * .8, ratio: 1.2, extra: { stun: .8, stunChance: .3 }, look: ["str_loud", 1] }),
    b: c => { c.game.vortexPull(c.point.x, c.point.y, 300 * c.scale, .8); linger(c, { n: 7 + more(c), gap: .5, size: c.radius * 1.1, ratio: .6, look: ["str_loud", 1.1] }); },
  },
  // ───── 影狼／朧 ─────
  third_swirling_petal: {
    a: c => orbit(c, { n: 2, secs: 4 + more(c) * .6, r: 125, size: 85, ratio: 5 }),
    b: c => sweepBack(c, { n: 14 + more(c) * 2, far: 430, size: c.radius * .8, ratio: 9, extra: { knock: 15 } }),
  },
  third_kunai_explosion: {
    a: c => mines(c, { n: 6 + more(c), r: 150, wait: .7, size: c.radius * .75, ratio: 2, extra: { knock: 70 }, look: FIRE }),
    b: c => march(c, { n: 5 + more(c), step: 100, gap: .13, size: c.radius * .75, ratio: 2, extra: { knock: 40 }, look: FIRE }),
  },
  third_kunai_splash: {
    a: c => star(c, { arms: 8, rounds: 2 + Math.floor(more(c) / 2), length: 340, width: 46, ratio: .9 }),
    b: c => chase(c, { n: 8 + more(c), gap: .07, pick: "random", size: 50, splash: .5, ratio: 1.4, look: HIT }),
  },
  third_cross_slash: {
    a: c => chase(c, { n: 4 + more(c), gap: .15, jump: true, size: 85, splash: .5, ratio: .9, extra: { mark: .08, markTime: 5 }, look: ["str_setsudan", .8] }),
    b: c => { for (const turn of [-.5, .5]) march(c, { n: 4 + more(c), step: 90, gap: .1, size: 85 * c.scale, ratio: .7, turn, extra: { mark: .08, markTime: 5 }, look: ["str_setsudan", .7] }); },
  },
  // ───── 叛亂者 ─────
  third_fire_dance: {
    a: c => roam(c, { n: 7 + more(c) * 2, gap: .28, size: c.radius, ratio: .7, extra: { knock: 15 }, look: FIRE }),
    b: c => star(c, { arms: 8, rounds: c.count, length: 400, width: 60, ratio: 1 }),
  },
  third_round_trip: {
    a: c => sweepBack(c, { n: 14 + more(c), far: 440, size: 100 * c.scale, ratio: .9 }),
    b: c => { star(c, { arms: 10, rounds: 1 + Math.floor(more(c) / 2), length: 380, width: 50, ratio: 1 }); c.after(.4, () => c.game.vortexPull(c.origin.x, c.origin.y, 380 * c.scale, .5)); },
  },
  third_hammer_of_god: {
    a: c => rain(c, { n: 4, gap: .18, size: c.radius * .8, ratio: e => .6 * (marked(c, e) ? 1.5 : 1), extra: { stun: .8, stunChance: .5 }, look: BOLT }),
    b: c => gather(c, { at: { ...c.point }, wait: .8, pull: 320, size: c.radius * 1.5, ratio: e => (e === c.enemy ? 1.8 : 1) * (marked(c, e) ? 1.5 : 1), extra: { stun: 1.2, stunChance: 1 }, look: ["str_lightning", 1.7] }),
  },
  third_howling_mine: {
    a: c => mines(c, { n: c.count + 4, r: 165, wait: .9, size: c.radius * .9, ratio: .7, extra: { knock: 60 }, look: FIRE }),
    b: c => rain(c, { n: c.count + 3, gap: .2, size: c.radius, ratio: .7, extra: { knock: 40, slow: .6 }, look: FIRE }),
  },
  // ───── 拳皇 ─────
  third_prominence_kick: {
    a: c => chase(c, { n: 3 + more(c), gap: .2, jump: true, size: c.radius * .8, splash: .4, ratio: .7, extra: { knock: 30 }, look: ["str_firehit1", 1.2] }),
    b: c => linger(c, { at: { ...c.point }, n: 8 + more(c), gap: .4, size: c.radius * 1.15, ratio: .35, look: ["fx_firepillar", .7] }),
  },
  third_star_emperor_advent: {
    a: c => rain(c, { n: c.count + 3, gap: .15, size: c.radius * .7, ratio: .6, extra: { stun: .8, stunChance: .3 }, look: ["str_meteor2", .9] }),
    b: c => { c.decal({ kind: "circle", ...c.point, r: c.radius * 1.4 }, 1); c.after(.9, () => { const prey = c.around(c.point, c.radius * 1.4).sort((a, b) => b.maxHp - a.maxHp)[0]; boom(c, c.point, c.radius * 1.4, e => (e === prey ? 2 : 1) * (1 + more(c) * .25), { stun: 1.2, stunChance: 1 }, ["str_holyhit", 2]); c.sound("meteor"); c.shake(.25, 7); }); },
  },
  third_nova_explosion: {
    a: c => { boom(c, c.origin, c.radius, 1, { knock: 60 }, HOLY); march(c, { n: 4, step: 130, gap: .18, size: c.radius * .65, ratio: .6, look: HOLY }); },
    b: c => gather(c, { at: c.origin, wait: .7, pull: 400, size: c.radius * 1.3, ratio: 1.6, extra: { knock: 120 }, look: ["str_holyhit", 2] }),
  },
  // ───── 獵靈士 ─────
  third_espa: {
    a: c => chase(c, { n: 4 + more(c), gap: .13, size: 60, splash: .5, ratio: .8, look: HIT, width: 14 }),
    b: c => pierce(c, { n: 2 + more(c), gap: .28, length: 480, width: 100, ratio: 1 }),
  },
  third_eswhoo: {
    a: c => roam(c, { n: c.count + 3, gap: .32, size: c.radius * 1.05, ratio: .8, pull: 280, look: HIT }),
    b: c => sweepBack(c, { n: c.count + 7, far: 400, size: c.radius * .8, ratio: .7, look: HIT }),
  },
  third_curse_explosion: {
    a: c => march(c, { n: 4 + more(c), step: 115, gap: .18, size: c.radius * .85, ratio: .6, extra: { slow: 1 }, look: ["str_venomsplasher", 1] }),
    b: c => split(c, { at: { ...c.point }, n: 6 + more(c), size: c.radius * 1.05, ratio: 1, small: .5, look: ["str_venomsplasher", 1.1] }),
  },
  // ───── 超級初心者 ─────
  third_sn_breakthrough: {
    a: c => chase(c, { n: 6 + more(c), gap: .13, jump: true, size: c.radius * .8, splash: .4, ratio: .22, extra: { knock: 20 }, look: HOLY, width: 14 }),
    b: c => split(c, { at: { ...c.point }, n: 6 + more(c), size: c.radius * 1.4, ratio: .5, small: .25, extra: { knock: 90 }, look: HOLY }),
  },
});
