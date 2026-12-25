// 魅影追蹤者（流氓）：匯聚箭、詛咒假面、分身詐術與偷來的魔法。
import { hasThirdKit } from "./state.js";
const JOB = "shadow_chaser", GRIMOIRE = "shadowGrimoire", GRIMOIRE_SKILL = "third_auto_shadow_spell";
const polar = (at, angle, r) => ({ x: at.x + Math.cos(angle) * r, y: at.y + Math.sin(angle) * r });
const weakened = (game, e) => Math.max(e.slowUntil, e.stunUntil, e.blindUntil, e.weakUntil) > game.time;
// 自動念咒由命中監聽器發動，沿用施放當下拿到的特效工具。
const grimoires = new WeakMap();

const MASKS = [
  { color: 0xff6a8a, icon: "tex_magic_red", effect: (mod, time) => ({ mark: 0.2 + (mod.hit.mark ?? 0), markTime: time }) },
  { color: 0x9a8cff, icon: "tex_magic_violet", effect: (mod, time) => ({ weaken: 0.3 + (mod.hit.weaken ?? 0), weakenTime: time }) },
  { color: 0x6ac8ff, icon: "tex_slow", effect: (mod, time) => ({ slow: time }) },
  { color: 0x6a6a7a, icon: "tex_silence_mark", effect: (mod, time) => ({ blind: time * 0.6 }) },
  { color: 0xffe06a, icon: "tex_magic_target", effect: (mod, time) => ({ stun: time * 0.25, stunChance: 1 }) },
];

const SPELLS = [
  { // 隕石術
    color: 0xff7a32, sound: "ef_fireball", effect: { stun: 1, stunChance: 0.25 },
    draw({ beam, str, sparks }, at) {
      beam({ x: at.x - 120, y: at.y - 260 }, at, 0xff7a32, 24, 340);
      str(`str_firehit${1 + Math.floor(Math.random() * 3)}`, at, 1.5);
      sparks(at, "tex_pok1", { n: 6, tint: 0xff9a4a, size: 0.5 });
    },
  },
  { // 暴風雪
    color: 0x8fdcff, sound: "ef_icearrow", effect: { freeze: 1, freezeChance: 0.2 },
    draw({ beam, sparks, impact }, at) {
      for (const x of [-26, 8, 34]) beam({ x: at.x + x - 30, y: at.y - 200 }, { x: at.x + x, y: at.y }, 0x8fdcff, 8, 300);
      sparks(at, "tex_ice", { n: 5, tint: 0xd8f4ff, size: 0.45, ms: 600 });
      impact(at, 20, 0.8);
    },
  },
  { // 怒雷強擊
    color: 0xfff08a, sound: "ef_thunderstorm", effect: { blind: 2, blindChance: 0.3 },
    draw({ beam, str }, at) {
      let from = { x: at.x + 20, y: at.y - 240 };
      for (let k = 1; k <= 4; k++) { const to = k === 4 ? at : { x: at.x + (k % 2 ? -26 : 22), y: at.y - 240 + k * 60 }; beam(from, to, 0xfff08a, 11, 240); from = to; }
      str(`str_windhit${1 + Math.floor(Math.random() * 3)}`, at, 1.3);
    },
  },
];

// 對付落單的目標時威力提高，單挑首領才不會太弱。
const FEW = 3, FEW_BONUS = 2.2;
const focus = list => list.length <= FEW ? FEW_BONUS : 1;

/** 被包圍或受傷時，閃到離敵人最遠、直線走得到的位置。 */
function slipAway(game, origin) {
  const near = (at, r) => game.enemiesInRadius(at.x, at.y, r).filter(e => !e.dead);
  const threat = at => near(at, 420).reduce((sum, e) => sum + 1 / (40 + Math.hypot(e.x - at.x, e.y - at.y)), 0);
  if (near(origin, 150).length < 4 && game.hp >= game.stats.maxHp * 0.5) return null;
  let best = null;
  for (let k = 0; k < 12; k++) {
    let { x, y } = polar(origin, k * Math.PI / 6, 185);
    if (game.walk) [x, y] = game.walk.nearestWalkable(x, y);
    if (Math.hypot(x - origin.x, y - origin.y) > 240 || game.walk && !game.walk.lineClear(origin.x, origin.y, x, y)) continue;
    const danger = threat({ x, y });
    if (!best || danger < best.danger) best = { x, y, danger };
  }
  return best && best.danger < threat(origin) ? best : null;
}

export default {
  outfit: { hue: 330, saturation: 0.9, light: 0.9 },
  hooks: {
    hit(game, enemy, dealt, hit) {
      if (!hasThirdKit(game, JOB) || hit.part || hit.final || !(dealt > 0) || !(game.buffValue(GRIMOIRE) > 0)) return;
      const tools = grimoires.get(game);
      if (!tools || game.time < tools.next && tools.next - game.time < 1 || tools.random() >= 0.2) return;
      tools.next = game.time + 0.15;
      const spell = SPELLS[Math.floor(tools.random() * SPELLS.length)], at = { x: enemy.x, y: enemy.y };
      game.schedule(0.1, () => {
        const target = enemy.dead ? game.enemiesInRadius(at.x, at.y, 160).find(e => !e.dead) : enemy;
        if (!target) return;
        spell.draw(tools.ctx, target);
        tools.ctx.sound(spell.sound);
        game.damageEnemy(target, dealt * 0.8, { src: GRIMOIRE_SKILL, part: "Shadow Spell", final: true, ...spell.effect });
      });
    },
  },
  skills: {
    triangle_shot: {
      type: "projectile", tags: ["physical", "ranged", "projectile", "pierce", "neutral"], range: 400, length: 470, width: 46, count: 3, swing: true,
      power: 0.115, color: 0xffb0d0, sound: "ef_firearrow",
      text: ["Three arrows from three corners cross on the nearest enemy and fly on into the next one behind it. Your pierce chance may carry them further.",
        "從三個角落同時放箭，箭線在最近的敵人身上交會，再各自射穿後面一名敵人。投射物貫穿率越高，越有機會繼續穿過更多敵人。"],
      cast({ game, point, origin, count, scale, skill, hit, around, beam, impact, ring, sparks, sound, random }) {
        const aim = Math.atan2(point.y - origin.y, point.x - origin.x);
        ring(point, 52, 0xffb0d0, 320);
        for (let i = 0; i < count; i++) {
          // 三支箭站成三角形；追加的箭往更外側排。
          const side = i ? (i % 2 ? 1 : -1) * 46 * Math.ceil(i / 2) : 0, from = polar(polar(origin, aim + Math.PI / 2, side), aim, i ? -14 : 16);
          const angle = Math.atan2(point.y - from.y, point.x - from.x);
          beam(from, polar(from, angle, skill.length), i ? 0xff8ac0 : 0xffd0e4, 9, 420);
          const row = around(origin, skill.length).map(e => {
            const x = e.x - from.x, y = e.y - from.y;
            return { e, along: x * Math.cos(angle) + y * Math.sin(angle), off: Math.abs(y * Math.cos(angle) - x * Math.sin(angle)) };
          }).filter(m => m.along >= -20 && m.off <= skill.width * scale / 2 + m.e.def.radius * 0.5).sort((a, b) => a.along - b.along);
          for (const [n, { e }] of row.entries()) {
            if (n >= 2 && random() >= game.stats.pierceChance) break;
            impact(e, 30, 0.7);
            hit(e, 1, { knock: 20 });
          }
        }
        sparks(point, "tex_pok1", { n: 6, tint: 0xff9ac4, size: 0.35 });
        sound("hit_arrow");
      },
    },
    masquerade: {
      type: "control", tags: ["physical", "melee", "single", "neutral"], pick: "strongest", range: 330, count: 4, duration: 6,
      damage: 26, power: 1, color: 0xc88aff, sound: "ef_decagility",
      text: ["Curses the four strongest enemies with random masks for 6 s: +20% damage taken, -30% damage dealt, slow, blindness or a stun. With fewer enemies, one wears several different masks.",
        "讓最強的 4 名敵人各戴上一張隨機詛咒假面 6 秒：受到傷害 +20%、造成傷害 −30%、緩速、致盲或暈眩。敵人較少時，同一名敵人會戴上好幾張不同的假面。"],
      cast({ point, count, duration, mod, random, hit, targets, ring, sparks, str, visualOnly }) {
        const list = targets(count, "strongest"), first = Math.floor(random() * MASKS.length);
        if (visualOnly) { ring(point, 60, 0xc88aff, 500); str("str_devil", point, 0.8); }
        if (list.length) for (let i = 0; i < count; i++) {
          // 依序換面具，同一名敵人不會重複戴到同一種（最多五種）。
          const target = list[i % list.length], mask = MASKS[(first + i % list.length + Math.floor(i / list.length)) % MASKS.length];
          ring(target, 48, mask.color, 480);
          sparks(target, mask.icon, { n: 3, tint: mask.color, ms: 1100, rise: 90, size: 0.5 });
          if (i < list.length) str("str_devil", target, 0.8);
          hit(target, i < list.length ? 1 : 0.4, mask.effect(mod, duration));
        }
      },
    },
    fatal_menace: {
      type: "aoe", tags: ["physical", "melee", "area", "neutral"], self: true, range: 170, radius: 180, swing: true,
      damage: 92, power: 0.32, color: 0xff5a7a, sound: "ef_hit4",
      text: ["Slashes everyone around you; slowed, stunned, blinded or weakened enemies take 25% more, and 3 or fewer enemies take 120% more. If surrounded or below half HP, you slip to a safer spot nearby, untouchable for 0.4 s.",
        "砍中身邊所有敵人，被緩速、暈眩、致盲或削弱的敵人多受 25% 傷害；範圍內只有 3 名以下敵人時威力再 +120%。被包圍或 HP 低於一半時，會閃到附近較安全的位置，並有 0.4 秒打不到。"],
      cast({ game, id, origin, radius, around, area, slash, ring, sheet, sparks, beam, sound, shake, visualOnly }) {
        for (let k = 0; k < 4; k++) slash(origin, radius * (1 - k * 0.16), k * Math.PI / 2, k % 2 ? 0x8a3cff : 0xff5a7a, 2.6, 300 + k * 40);
        ring(origin, radius, 0xff5a7a, 380);
        sparks(origin, "tex_pok1", { n: 10, tint: 0xff5a7a, size: 0.45 });
        shake(0.14, 4);
        const power = focus(around(origin));
        area(origin, e => power * (weakened(game, e) ? 1.25 : 1), { knock: 40 });
        if (visualOnly) return;
        const spot = slipAway(game, origin);
        if (!spot) return;
        sheet("fx_smoke", origin, { add: false, tint: 0x5a3c7a, scale: 1.3 });
        beam(origin, spot, 0x8a3cff, 14, 340);
        sheet("fx_smoke", spot, { add: false, tint: 0x5a3c7a, scale: 1.1 });
        sound("ef_teleportation");
        game.player.x = spot.x; game.player.y = spot.y;
        game.addBuff("immune", 1, 0.4, id);
      },
    },
    feint_bomb: {
      type: "aoe", tags: ["physical", "melee", "ground", "area", "fire"], self: true, range: 210, radius: 195, count: 1,
      damage: 125, power: 0.36, color: 0xff8a3c, sound: "ef_hiding",
      text: ["Leaves a shadow decoy that lures enemies in while you stay hidden for 1.2 s, then it explodes, 120% stronger against 3 or fewer enemies. Extra decoys go off beside other enemies for 60%.",
        "原地留下一具魅影分身引誘敵人靠近，自己隱身 1.2 秒，隨後分身引爆；範圍內只有 3 名以下敵人時威力 +120%。追加的分身會在其他敵人身旁爆炸，威力 60%。"],
      cast({ game, id, origin, radius, count, area, around, after, targets, ring, sheet, str, sparks, decal, impact, sound, shake, visualOnly }) {
        const others = targets(count, "random");
        for (let i = 0; i < count; i++) {
          const near = i && others[i % Math.max(1, others.length)], at = near ? { x: near.x, y: near.y } : origin;
          decal({ kind: "circle", ...at, r: radius * (i ? 0.8 : 1) }, 0.8, 0x8a5cff); // 不用紅色，避免和首領的攻擊預告混淆
          for (let k = 0; k < 3; k++) sheet("fx_smoke", { x: at.x + (k - 1) * 12, y: at.y - k * 16 }, { add: false, tint: 0x4a2c6a, scale: 1.2 - k * 0.2, ms: 850 });
          sparks(at, "tex_fury_ring_red", { n: 3, tint: 0xff7a5a, ms: 800, size: 0.3 });
          if (visualOnly) continue;
          if (!i) game.vortexPull(at.x, at.y, radius, 1);
          after(0.8 + i * 0.15, () => {
            ring(at, radius, 0xff8a3c, 440); ring(at, radius * 0.6, 0xffe0a0, 320);
            for (let k = 0; k < 6; k++) str(`str_firehit${1 + k % 3}`, polar(at, k * 1.047, radius * 0.5), 1.2);
            impact(at, 30, 1.8);
            sparks(at, "tex_pok1", { n: 14, tint: 0xff8a3c, size: 0.6 });
            sound("ef_magnumbreak");
            shake(0.22, 6);
            const size = radius * (i ? 0.8 : 1);
            area(at, (i ? 0.6 : 1) * focus(around(at, size)), { knock: 150 }, size);
          });
        }
        if (!visualOnly) game.hidePlayer(1.2, id);
      },
    },
    reproduce: {
      type: "aoe", tags: ["physical", "melee", "ground", "area", "neutral"], ground: true, pick: "cluster", range: 340, radius: 165, count: 6,
      damage: 24, power: 0.16, color: 0xb0a0ff, sound: "ef_beginspell",
      text: ["Copies a random great spell onto the largest group for six strikes: Meteor Storm (25% stun), Storm Gust (20% freeze) or Lord of Vermilion (30% blind). 120% stronger against 3 or fewer enemies.",
        "隨機抄來一招大魔法，在敵人最密集的地方連降六次：隕石術（25% 暈眩）、暴風雪（20% 冰凍）或怒雷強擊（30% 致盲）。範圍內只有 3 名以下敵人時威力 +120%。"],
      cast(ctx) {
        const { point, radius, count, area, around, repeat, ring, decal, sound, random } = ctx, spell = SPELLS[Math.floor(random() * SPELLS.length)];
        decal({ kind: "circle", ...point, r: radius }, count * 0.24 + 0.2);
        ring(point, radius, spell.color, 520);
        repeat(count, 0.24, i => {
          for (let k = 0; k < 2; k++) spell.draw(ctx, polar(point, random() * Math.PI * 2, radius * 0.8 * Math.sqrt(random())));
          if (i % 2 === 0) sound(spell.sound);
          area(point, focus(around(point)), spell.effect);
        });
      },
    },
    auto_shadow_spell: {
      type: "buff", tags: ["buff", "physical", "neutral"], self: true, range: 320, duration: 10,
      color: 0x8a6cff, sound: "ef_beginspell",
      text: ["Opens a stolen grimoire for 10 s: each hit has a 20% chance to add a random fire, ice or lightning bolt worth 80% of that hit.",
        "翻開偷來的魔法書 10 秒：每次命中有 20% 機率追加一發火、冰或雷的魔法，威力為該次傷害的 80%，並附帶暈眩、冰凍或致盲的機會。"],
      cast(ctx) {
        const { game, origin, buff, ring, beam, sparks, random, visualOnly } = ctx;
        ring(origin, 100, 0x8a6cff, 640); ring(origin, 66, 0xd8ccff, 520);
        // 腳下畫出六芒星。
        for (let k = 0; k < 6; k++) beam(polar(origin, k * Math.PI / 3 - Math.PI / 2, 92), polar(origin, k * Math.PI / 3 + Math.PI / 6, 92), k % 2 ? 0xb8a4ff : 0x7a4cff, 7, 700);
        for (const [k, tint] of [0xff7a32, 0x8fdcff, 0xfff08a].entries()) sparks(polar(origin, k * 2.094, 40), "tex_alpha_center", { n: 6, tint, ms: 1000 });
        if (!visualOnly) grimoires.set(game, { ctx, random, next: 0 });
        buff({ [GRIMOIRE]: 1 });
      },
    },
  },
  talents: [
    {
      p0: "魅影之眼", p1: "追蹤者反射", p2: "追蹤者步伐", p3: "殘酷瞄準", p4: "人體彩繪", p5: "雙重放箭", p6: "脫身大師", p7: "追蹤者本能", p8: "街頭硬皮",
      s1a1: "第四支箭", s1a2: "速射拉弓", s1a3: "釘地之箭", s1a4: "震懾之箭", s1af: "雙重三角",
      s1b1: "三角精通", s1b2: "要害之箭", s1b3: "追蹤標記", s1b4: "穩定瞄準", s1bf: "三角爆射",
      s2a1: "追加假面", s2a2: "迅捷假面", s2a3: "持久假面", s2a4: "虛弱假面", s2af: "盛大假面舞會",
      s2b1: "痛苦假面", s2b2: "不幸假面", s2b3: "嗜血慾望", s2b4: "陰鬱微笑", s2bf: "憂鬱假面",
    },
    {
      p0: "詐術師", p1: "暗影形態", p2: "次元裂隙", p3: "混沌恐慌", p4: "黑洞陷阱", p5: "致命感染", p6: "隱形", p7: "逃脫路線", p8: "厚臉皮",
      s1a1: "寬廣威脅", s1a2: "急速威脅", s1a3: "致盲威脅", s1a4: "虛弱威脅", s1af: "嗜血威脅",
      s1b1: "威脅精通", s1b2: "致命爆擊", s1b3: "致命標記", s1b4: "沉著威脅", s1bf: "次元斬",
      s2a1: "第二分身", s2a2: "迅捷分身", s2a3: "黏著爆炸", s2a4: "廣域爆炸", s2af: "焦土",
      s2b1: "分身火藥", s2b2: "震盪分身", s2b3: "分身標記", s2b4: "分身引信", s2bf: "漩渦爆破",
    },
    {
      p0: "抄襲精通", p1: "保存精通", p2: "抄來的智慧", p3: "魔法回音", p4: "暗影藏書", p5: "偷來的盾", p6: "幫派好運", p7: "盜賊心智", p8: "抄來的活力",
      s1a1: "延長複製", s1a2: "快速複製", s1a3: "寒意複製", s1a4: "寬廣複製", s1af: "雙重複製",
      s1b1: "複製精通", s1b2: "複製爆擊", s1b3: "複製標記", s1b4: "穩定複製", s1bf: "傑作複製",
      s2a1: "冗長魔法書", s2a2: "速讀魔法書", s2a3: "暗影步調", s2a4: "竊取之力", s2af: "無盡魔法書",
      s2b1: "竊取法術", s2b2: "竊取之眼", s2b3: "不安分的賊", s2b4: "飛毛腿盜賊", s2bf: "急速竊取",
    },
  ],
};
