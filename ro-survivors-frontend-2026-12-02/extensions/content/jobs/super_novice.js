// 超級初心者（任何一轉職業）：不走二轉，改成學會六個一轉職業的技能，並突破自己的極限。
const GOLD = 0xffd86b, SKY = 0x9fdcff;
// 每個一轉職業的代表色與技能；破格一擊依身上帶了幾種職業的技能加成。
const FAMILIES = [
  [0xff6a5a, ["bash", "magnum", "sword_dance", "shield_bash", "provoke", "demoralizing_shout", "endure", "hp_recovery"]],
  [0x7f9dff, ["firebolt", "coldbolt", "lightning", "soul_strike", "napalm", "fire_wall", "frost_diver", "sight", "thunderstorm"]],
  [0x8fe07a, ["double_strafe", "arrow_shower", "arrow_rain", "arrow_repel", "retreat", "arcane_shot", "fire_arrow", "concentration"]],
  [0xfff2b0, ["heal", "holy_light", "ruwach", "decrease_agi", "signum_crucis", "aqua_benedicta", "blessing", "holy_smite"]],
  [0xc48bff, ["envenom", "sand_attack", "hiding", "throw_stone", "poison_bomb", "shadowstep", "fan_of_knives", "caltrops"]],
  [0xffb35c, ["mammonite", "cart_revolution", "zeny_rain", "cart_rush", "vending", "crazy_uproar", "enlarge_weight"]],
];
/** 身上的技能涵蓋哪幾個一轉職業。 */
export const knownFamilies = ids => FAMILIES.filter(([, list]) => list.some(id => ids.includes(id)));

/** 一顆飛向目標的光點，畫在角色既有的圖形類別上，不需要新圖檔。隊友的畫面也會播放。 */
function orb(game, color, from, target, wait) {
  if (!game.fxRoom()) return;
  const view = new game.player.shadow.constructor(), anchor = { ...from };
  view.circle(0, 0, 11).fill({ color, alpha: 0.4 }).circle(0, 0, 6).fill({ color }).circle(0, 0, 2.6).fill({ color: 0xffffff });
  view.blendMode = "add";
  let t = -wait;
  const effect = { view, anchor, lift: 30, upright: true, update(dt) {
    t += dt;
    view.visible = t >= 0;
    if (t < 0) return false;
    // 先在身邊聚成一圈，再一起衝向敵人。
    const p = Math.min(1, Math.max(0, (t - 160) / 170)), at = target();
    anchor.x = from.x + (at.x - from.x) * p * p;
    anchor.y = from.y + (at.y - from.y) * p * p;
    effect.lift = 30 + Math.sin(Math.min(1, t / 330) * Math.PI) * 30;
    return p >= 1;
  } };
  game.addFx(effect);
}

export default {
  outfit: { hue: 205, saturation: 0.75, light: 1.12 },
  // 普隆德拉城堡會讓角色二轉，所以條件放在它的前一張遠征。
  requires: { stage: "payon_cave", jobLevel: 50, hp: 0.6 },
  hp: 0.35,
  grants: ["bash", "magnum", "firebolt", "soul_strike", "double_strafe", "arrow_shower", "heal", "blessing", "envenom", "poison_bomb", "mammonite", "cart_revolution"],
  skills: {
    sn_limit_break: {
      type: "buff", tags: ["buff", "physical", "neutral"], self: true, range: 340, duration: 10,
      color: GOLD, sound: "ef_blessing",
      text: ["Breaks every limit for 10 s: +20% damage and +10% haste, plus 5% damage for each first job whose skills you carry.", "突破自身極限，10 秒內傷害 +20%、冷卻加速 +10%；身上每帶有一種一轉職業的技能，傷害再 +5%。"],
      cast({ game, origin, buff, ring, str, sparks, duration }) {
        ring(origin, 60, 0xffffff, 300);
        ring(origin, 120, GOLD, 620);
        str("str_angelus", origin, 0.9);
        sparks(origin, "tex_alpha_center", { n: 18, tint: GOLD, ms: 1100, size: 0.45 });
        // 期間腳邊持續冒出金色氣流。
        const player = game.player;
        if (game.fxRoom()) {
          const view = new player.shadow.constructor(), anchor = { x: origin.x, y: origin.y };
          let t = 0;
          game.addFx({ view, anchor, lift: 0, upright: true, update(dt) {
            t += dt;
            anchor.x = player.x; anchor.y = player.y;
            view.clear();
            for (let k = 0; k < 7; k++) {
              const p = (t / 900 + k * 0.37) % 1, x = Math.sin(k * 2.4) * 26, y = -p * 92;
              view.moveTo(x, y).lineTo(x, y - 16 * (1 - p)).stroke({ width: 3, color: k % 2 ? GOLD : SKY, alpha: (1 - p) * 0.8, cap: "round" });
            }
            return t >= duration * 1000 || player.dead;
          } });
        }
        buff({ damage: 0.2 + 0.05 * knownFamilies(game.weapons.map(w => w.id)).length, haste: 10 });
      },
    },
    sn_breakthrough: {
      type: "single", tags: ["physical", "melee", "single", "area", "neutral"], pick: "strongest", range: 260, radius: 120, count: 1, swing: true,
      power: 1.9, color: GOLD, sound: "ef_bash",
      text: ["Everything you have learned in one blow at the strongest enemy: +8% damage for each first job whose skills you carry, up to +48% with all six. The shock deals 25% to enemies around it.",
        "把學過的一切灌注在一擊之中，痛打最強的敵人。身上每帶有一種一轉職業的技能，傷害 +8%，六種都有時 +48%。衝擊波對周圍敵人造成 25% 傷害。"],
      cast({ game, enemy, point, origin, count, radius, area, repeat, ring, impact, slash, str, sound, shake, visualOnly }) {
        const known = knownFamilies(visualOnly ? [] : game.weapons.map(w => w.id)), power = 1 + 0.08 * known.length;
        const where = () => enemy && !enemy.dead ? { x: enemy.x, y: enemy.y } : point;
        (known.length ? known : FAMILIES).forEach(([color], k, all) => {
          const a = k * Math.PI * 2 / all.length;
          orb(game, color, { x: origin.x + Math.cos(a) * 46, y: origin.y + Math.sin(a) * 46 }, where, k * 14);
        });
        repeat(count, 0.2, i => {
          const at = where();
          slash(at, 70, i * 2.4 - 0.8, i % 2 ? SKY : GOLD, Math.PI * 1.2, 320);
          impact(at, 32, 1.8);
          ring(at, radius, GOLD, 300);
          str("str_holyhit", at, 1);
          sound("hit_sword");
          shake(0.14, 4);
          area(at, e => power * (i ? 0.5 : 1) * (e === enemy ? 1 : 0.25), { knock: 90 });
        }, 0.34);
      },
    },
  },
  talents: [
    {
      p0: "基礎訓練", p1: "初心者防禦", p2: "幸運一擊", p3: "靈活的初心者", p4: "初心者耐力", p5: "大幅揮擊", p6: "銳利目光", p7: "初心者閃身", p8: "初心者韌性",
      s1a1: "迅速解放", s1a2: "重整旗鼓", s1a3: "初心者熱血", s1a4: "平穩呼吸", s1af: "永遠超越",
      s1b1: "長久專注", s1b2: "深度專注", s1b3: "初心者衝刺", s1b4: "最後堅持", s1bf: "掙脫束縛",
      s2a1: "雙重揮擊", s2a2: "輕巧握法", s2a3: "撼動一擊", s2a4: "破甲", s2af: "彈跳一擊",
      s2b1: "沉重握法", s2b2: "初心者看破", s2b3: "目標印記", s2b4: "預備架式", s2bf: "初心者的終結",
    },
  ],
};
