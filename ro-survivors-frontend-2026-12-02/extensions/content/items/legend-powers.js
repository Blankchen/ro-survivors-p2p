// 聖物特效：每件聖物各有一個改變打法的能力，都帶代價。跟著底材走，不另外存欄位，舊的聖物也直接有。
// 同名只算一次；傷害加成彼此相加（不相乘），免得整身聖物疊到失控。PVP 與公會戰不生效。
// 不匯入主程式，單元測試可以直接載入。
import { legendOf } from "./legends.js";
import { styleCrit } from "../tree/styles.js";

/** 特效自己打出來的傷害用這個來源，不會再觸發任何特效。 */
export const SRC = "legend_power";
const attack = weapon => weapon.type !== "buff" && weapon.type !== "orbit";
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
const far = (game, enemy) => Math.hypot(enemy.x - game.player.x, enemy.y - game.player.y);
const life = game => game.hp / game.stats.maxHp;

/*
 * zh/en 是效果，czh/cen 是代價。以下都可省略：
 *   stats  直接改角色能力          cd     攻擊技能冷卻倍率        noCrit 不會暴擊
 *   mult(game, state, enemy, hit, crit)  傷害加成，回傳要加的比例（可為負）
 *   cast / kill / hit / dodge / tick     事件；hurt 回傳新的傷害
 *   crit(game, state)                    額外暴擊率
 * 爆發類的傷害以「近期最重一擊」為準（5 秒內、不含特效），角色強弱與技能不同都不會失衡。
 * state 是這件聖物這場戰鬥的暫存，act 是下面的工具。
 */
export const POWERS = Object.freeze({
  1139: { zh: "擊倒敵人吸收靈魂：每個靈魂讓傷害 +1.5%，最多 12 個，6 秒沒擊倒就消散", en: "Kills grant souls: +1.5% damage each, up to 12, lost after 6 s without a kill",
    czh: "最大 HP −12%", cen: "-12% max HP", stats: { maxHpPct: -.12 },
    kill(game, s) { s.n = Math.min(12, (s.until > game.time ? s.n : 0) + 1); s.until = game.time + 6; }, mult: (game, s) => s.until > game.time ? s.n * .015 : 0 },
  1185: { zh: "對小頭目與 MVP 傷害 +20%", en: "+20% damage to bosses", czh: "對一般敵人傷害 −10%", cen: "-10% damage to regular enemies",
    mult: (game, s, enemy) => enemy.def?.boss ? .2 : -.1 },
  1237: { zh: "4 秒沒受傷時，傷害 +18%", en: "+18% damage after 4 s without being hit", czh: "受傷後 4 秒內，傷害 −8%", cen: "-8% damage for 4 s after being hit",
    hurt(game, s, damage) { s.at = game.time; return damage; }, mult: (game, s) => game.time - (s.at ?? -99) >= 4 ? .18 : -.08 },
  1291: { zh: "閃避後 1.5 秒內，攻擊必定暴擊", en: "Dodging makes every hit critical for 1.5 s", czh: "最大 HP −12%", cen: "-12% max HP", stats: { maxHpPct: -.12, flee: .05 }, ezh: "閃避 +5%", een: "+5% flee",
    dodge(game, s) { s.until = game.time + 1.5; }, crit: (game, s) => s.until > game.time ? 1 : 0 },
  1308: { zh: "每擊倒 20 名敵人，降下一場金雨，對周圍造成近期最重一擊 200% 的傷害", en: "Every 20 kills, gold rains around you for 200% of your heaviest recent hit", czh: "移動速度 −8%", cen: "-8% movement speed", stats: { speedMult: -.08 },
    kill(game, s, enemy, act) { s.n = (s.n ?? 0) + 1; if (s.n >= 20) { s.n = 0; act.blast(game, game.player, 300, 2, 0xffd24a); } } },
  1387: { zh: "每施放 8 次攻擊技能，震裂地面，對周圍造成近期最重一擊 60% 的傷害", en: "Every 8th attack skill cracks the ground around you for 60% of your heaviest recent hit", czh: "移動速度 −10%", cen: "-10% movement speed", stats: { speedMult: -.1 },
    cast(game, s, weapon, act) { s.n = (s.n ?? 0) + 1; if (s.n >= 8) { s.n = 0; act.blast(game, game.player, 240, .6, 0xc98a4a); } } },
  1411: { zh: "對身邊 150 以內的敵人傷害 +18%", en: "+18% damage to enemies within 150", czh: "對 250 以外的敵人傷害 −12%", cen: "-12% damage beyond 250",
    mult(game, s, enemy) { const d = far(game, enemy); return d <= 150 ? .18 : d >= 250 ? -.12 : 0; } },
  1471: { zh: "攻擊命中處燃起火場 3 秒，每秒造成該次傷害的 8%（每 0.8 秒最多一處）", en: "Hits leave a 3 s fire dealing 8% of the hit each second (one per 0.8 s)", czh: "攻擊技能冷卻時間 +6%", cen: "6% longer attack skill cooldowns", cd: 1.06,
    hit(game, s, enemy, dealt, act) { if (act.ready(game, s, .8)) act.zone(game, enemy, 90, dealt * .08, 3, 0xff7a3a); } },
  1527: { zh: "HP 高於 70% 時，傷害 +14%", en: "+14% damage above 70% HP", czh: "HP 低於 40% 時，傷害 −15%", cen: "-15% damage below 40% HP",
    mult: game => life(game) > .7 ? .14 : life(game) < .4 ? -.15 : 0 },
  1551: { zh: "每 6 秒，下一個攻擊技能會免費再放一次", en: "Every 6 s your next attack skill repeats for free", czh: "最大 HP −10%", cen: "-10% max HP", stats: { maxHpPct: -.1 },
    cast(game, s, weapon, act) { if (act.ready(game, s, 6)) act.repeat(game, weapon, 1); } },
  1614: { zh: "施放攻擊技能時，另外召來一顆隕星砸向敵人，造成近期最重一擊 50% 的傷害（每 2 秒一次）", en: "Attack skills also call a falling star for 50% of your heaviest recent hit (every 2 s)", czh: "攻擊技能冷卻時間 +8%", cen: "8% longer attack skill cooldowns", cd: 1.08,
    cast(game, s, weapon, act) { const target = game.nearestEnemies(1, 600)[0]; if (target && act.ready(game, s, 2)) act.blast(game, target, 90, .5, 0x9fb8ff, .35); } },
  1744: { zh: "敵人越遠傷害越高，300 以上 +20%", en: "Up to +20% damage at 300 range", czh: "敵人貼身時傷害 −12%", cen: "-12% damage up close",
    mult(game, s, enemy) { const d = clamp((far(game, enemy) - 120) / 180, 0, 1); return -.12 + .32 * d; } },
  1846: { zh: "連續打同一個敵人時越打越痛，每次命中 +1.5%，最多 +21%", en: "Hits on the same enemy build +1.5% damage each, up to +21%", czh: "剛開始打的敵人傷害 −6%", cen: "-6% damage to fresh targets",
    hit(game, s, enemy) { s.map ??= new WeakMap(); s.map.set(enemy, Math.min(18, (s.map.get(enemy) ?? 0) + 1)); }, mult: (game, s, enemy) => -.06 + .015 * (s.map?.get(enemy) ?? 0) },
  1866: { zh: "HP 越低傷害越高，剩 30% 以下時 +30%", en: "Up to +30% damage as HP falls to 30%", czh: "受到的傷害 +10%", cen: "+10% damage taken",
    mult: game => .3 * clamp((1 - life(game)) / .7, 0, 1), hurt: (game, s, damage) => damage * 1.1 },
  1912: { zh: "擊倒的敵人放出亡魂，追擊附近 2 名敵人，各造成近期最重一擊 50% 的傷害（每 0.4 秒一次）", en: "Kills release spirits that strike 2 nearby enemies for 50% of your heaviest recent hit (every 0.4 s)", czh: "最大 HP −8%", cen: "-8% max HP", stats: { maxHpPct: -.08 },
    kill(game, s, enemy, act) { if (act.ready(game, s, .4)) act.strike(game, enemy, 2, 260, act.power(game) * .5); } },
  1970: { zh: "攻擊命中讓敵人中毒，3 秒內再受到該次傷害的 15%", en: "Hits poison for another 15% of the hit over 3 s", czh: "直接傷害 −5%", cen: "-5% direct damage",
    mult: () => -.05, hit(game, s, enemy, dealt, act) { act.bleed(game, enemy, dealt * .15, 3); } },
  13109: { zh: "每施放一次攻擊技能，傷害 +2.5%，最多 6 層，3 秒沒施放就歸零", en: "Each attack skill cast gives +2.5% damage, up to 6 stacks, lost after 3 s", czh: "受到的傷害 +8%", cen: "+8% damage taken",
    cast(game, s) { s.n = Math.min(6, (s.until > game.time ? s.n : 0) + 1); s.until = game.time + 3; }, mult: (game, s) => s.until > game.time ? s.n * .025 : 0, hurt: (game, s, damage) => damage * 1.08 },
  13161: { zh: "暴擊時放出雷鏈，電擊附近 3 名敵人，各造成該次傷害的 30%（每 0.5 秒一次）", en: "Criticals chain lightning to 3 nearby enemies for 30% of the hit (every 0.5 s)", czh: "沒有暴擊的傷害 −6%", cen: "-6% non-critical damage",
    mult(game, s, enemy, hit, crit) { s.crit = crit; return crit ? 0 : -.06; }, hit(game, s, enemy, dealt, act) { if (s.crit && act.ready(game, s, .5)) act.strike(game, enemy, 3, 260, dealt * .3); } },
  13175: { zh: "對 HP 低於 30% 的敵人傷害 +45%", en: "+45% damage to enemies below 30% HP", czh: "對滿血敵人傷害 −12%", cen: "-12% damage to full-HP enemies",
    mult: (game, s, enemy) => enemy.hp < enemy.maxHp * .3 ? .45 : enemy.hp >= enemy.maxHp ? -.12 : 0 },
  13308: { zh: "移動時傷害 +16%", en: "+16% damage while moving", czh: "站定超過 1 秒時，傷害 −8%", cen: "-8% damage after standing still for 1 s",
    mult: game => game.stillTime > 1 ? -.08 : game.stillTime === 0 ? .16 : 0 },
  5002: { zh: "身上每多一件不同的聖物，傷害 +3%，最多 +15%", en: "+3% damage per other different relic worn, up to +15%", czh: "最大 HP −8%", cen: "-8% max HP", stats: { maxHpPct: -.08 },
    mult: (game, s) => .03 * Math.min(5, s.worn - 1) },
  5421: { zh: "每 5 秒注視附近血最多的敵人，牠受到你的傷害 +16%", en: "Every 5 s you gaze at the healthiest nearby enemy: it takes +16% from you", czh: "對其他敵人傷害 −5%", cen: "-5% damage to the others",
    tick(game, s, act) { if (!(s.eye?.dead === false && !s.eye.removed && game.time < s.until)) { const near = game.nearestEnemies(12, 600); s.eye = near.reduce((a, b) => !a || b.hp > a.hp ? b : a, null); s.until = game.time + 5; if (s.eye) act.ring(game, s.eye, 40, 0xff6a4a); } },
    mult: (game, s, enemy) => enemy === s.eye ? .16 : -.05 },
  5548: { zh: "受傷時血花炸開，對周圍造成近期最重一擊 100% 的傷害，並回復 3% HP（每 2.5 秒一次）", en: "Being hit bursts around you for 100% of your heaviest recent hit and heals 3% HP (every 2.5 s)", czh: "受到的傷害 +8%", cen: "+8% damage taken",
    hurt(game, s, damage, act) { if (act.ready(game, s, 2.5)) { act.blast(game, game.player, 180, 1, 0xe0405a, .05); game.schedule(.05, () => { if (!game.player.dead) game.healPlayer(game.stats.maxHp * .03); }); } return damage * 1.08; } },
  2375: { zh: "受到致命傷時不會倒下，並回復到 30% HP（每 90 秒一次）", en: "A fatal hit leaves you alive and restores 30% HP (every 90 s)", czh: "傷害 −8%", cen: "-8% damage",
    mult: () => -.08, hurt(game, s, damage, act) { if (damage < game.hp || !act.ready(game, s, 90)) return damage; act.ring(game, game.player, 120, 0xfff0a8); game.hp = Math.max(game.hp, Math.round(game.stats.maxHp * .3) + 1); return 1; } },
  2153: { zh: "每 1 點護甲讓傷害 +3%，最多 +45%", en: "+3% damage per armor, up to +45%", czh: "你的攻擊不會暴擊", cen: "you never land criticals", noCrit: true,
    mult: game => clamp(game.stats.armor * .03, 0, .45) },
  2524: { zh: "閃避時留下幻影爆開，對周圍造成近期最重一擊 100% 的傷害（每 1 秒一次）", en: "Dodging leaves a phantom that bursts for 100% of your heaviest recent hit (every 1 s)", czh: "受到的傷害 +8%", cen: "+8% damage taken",
    dodge(game, s, act) { if (act.ready(game, s, 1)) act.blast(game, game.player, 170, 1, 0xb59cf0, .2); }, hurt: (game, s, damage) => damage * 1.08 },
  2475: { zh: "每移動一段距離，捲起疾風，對周圍造成近期最重一擊 60% 的傷害", en: "Running raises a gust around you every so often, for 60% of your heaviest recent hit", czh: "最大 HP −8%", cen: "-8% max HP", stats: { maxHpPct: -.08 },
    tick(game, s, act) { const { x, y } = game.player, step = s.x === undefined ? 0 : Math.hypot(x - s.x, y - s.y); s.x = x; s.y = y; s.run = (s.run ?? 0) + Math.min(step, 60); if (s.run >= 700) { s.run = 0; act.blast(game, game.player, 190, .6, 0x8fe0c8); } } },
  2621: { zh: "攻擊技能更沉重：傷害 +40%", en: "Heavier attack skills: +40% damage", czh: "攻擊技能冷卻時間 +30%", cen: "30% longer attack skill cooldowns", cd: 1.3,
    mult: (game, s, enemy, hit, crit, act) => act.basic(hit.src) ? 0 : .4 },
  2645: { zh: "施放攻擊技能時有 12% 機率立刻冷卻完成（每 1.5 秒一次）", en: "Attack skills have a 12% chance to recharge at once (every 1.5 s)", czh: "傷害 −4%", cen: "-4% damage", mult: () => -.04,
    cast(game, s, weapon, act) { if (act.random() < .12 && act.ready(game, s, 1.5)) game.schedule(.02, () => { weapon.timer = Math.min(weapon.timer, .3); }); } },
  2648: { zh: "8 秒內用過的每種屬性讓傷害 +5%，最多 4 種", en: "+5% damage per element used in the last 8 s, up to 4", czh: "只用一種屬性時沒有加成，並且傷害 −5%", cen: "with a single element: no bonus and -5% damage",
    hit(game, s, enemy, dealt, act, hit) { (s.seen ??= new Map()).set(game.hitElem.get(hit.src) ?? "neutral", game.time); },
    mult(game, s) { let n = 0; for (const at of s.seen?.values() ?? []) if (game.time - at < 8) n++; return n < 2 ? -.05 : .05 * Math.min(4, n); } },
});

export const powerOf = item => { const legend = legendOf(item); return legend ? POWERS[legend.itemId] ?? null : null; };
/** 說明文字：{ line, bad }。 */
export const describePower = (power, text) => ({ line: text(power.een ? `${power.en}. ${power.een}` : power.en, power.ezh ? `${power.zh}，${power.ezh}` : power.zh), bad: text(power.cen, power.czh) });

/** worn 是身上生效中的裝備；把特效掛進正在組的能力清單。 */
export function applyLegends(worn, stats) {
  const ids = [...new Set(worn.map(legendOf).filter(Boolean).map(legend => legend.itemId))].filter(id => POWERS[id]);
  if (!ids.length) return;
  const powers = Object.freeze(ids.map(id => POWERS[id])), cd = powers.reduce((n, p) => n * (p.cd ?? 1), 1), pack = Object.freeze({ powers, worn: ids.length, cd, noCrit: powers.some(p => p.noCrit) });
  stats.push(s => {
    for (const { stats: own } of powers) for (const [key, v] of Object.entries(own ?? {})) s[key] += v;
    s.ext.legends = pack;
  });
}

// ───── 戰鬥中 ─────
const memory = new WeakMap();
const packOf = game => game.pvp || game.guildWar ? null : game.stats?.ext.legends;
function stateOf(game, power, pack) {
  let all = memory.get(game);
  if (!all) memory.set(game, all = new Map());
  let state = all.get(power);
  if (!state) all.set(power, state = {});
  state.worn = pack.worn;
  return state;
}
export const legendNoCrit = game => !!packOf(game)?.noCrit;
export const legendCooldown = (game, weapon) => { const pack = packOf(game); return pack && attack(weapon) && weapon.id !== game.basicAttack ? pack.cd : 1; };
export function legendCrit(game) {
  const pack = packOf(game);
  let sum = 0;
  if (pack) for (const p of pack.powers) if (p.crit) sum += p.crit(game, stateOf(game, p, pack));
  return sum + styleCrit(game);
}

let act = null;
export function legendDodge(game) {
  const pack = packOf(game);
  if (pack && act) for (const p of pack.powers) p.dodge?.(game, stateOf(game, p, pack), act);
}

export function installLegends(listeners, { basic, ring, decal, random = Math.random }) {
  /** 5 秒內最重的一擊；兩格輪替，還沒打中過就用攻擊力。 */
  const heavy = new WeakMap();
  function note(game, dealt) {
    let row = heavy.get(game);
    if (!row) heavy.set(game, row = { at: game.time, now: 0, old: 0 });
    if (game.time - row.at >= 5) { row.old = game.time - row.at < 10 ? row.now : 0; row.now = 0; row.at = game.time; }
    if (dealt > row.now) row.now = dealt;
  }
  const power = game => { const row = heavy.get(game); return Math.max(row ? Math.max(row.now, row.old) : 0, game.stats.atk, game.stats.matk); };
  const deal = (game, enemy, damage, extra) => { if (!enemy.dead) game.damageEnemy(enemy, damage, { src: SRC, part: "Leyenda", ...extra }); };
  act = {
    basic, random, power,
    ready(game, s, seconds) { if (game.time - (s.last ?? -999) < seconds) return false; s.last = game.time; return true; },
    ring: (game, at, r, color) => ring(game, { x: at.x, y: at.y }, r, color, 420),
    blast(game, at, radius, times, color, wait = .02) {
      const { x, y } = at, r = radius * game.stats.areaMult;
      game.schedule(wait, () => { ring(game, { x, y }, r, color, 420); const damage = power(game) * times; for (const e of game.enemiesInRadius(x, y, r)) deal(game, e, damage, { final: true }); });
    },
    strike(game, from, count, radius, damage) {
      const next = game.enemiesInRadius(from.x, from.y, radius).filter(e => e !== from && !e.dead).slice(0, count);
      if (next.length) game.schedule(.1, () => { for (const e of next) deal(game, e, damage, { final: true }); });
    },
    zone(game, at, radius, damage, seconds, color) {
      const { x, y } = at, r = radius * game.stats.areaMult;
      decal(game, { kind: "circle", x, y, r }, color, seconds);
      for (let n = 1; n <= seconds; n++) game.schedule(n, () => { for (const e of game.enemiesInRadius(x, y, r)) deal(game, e, damage, { final: true }); });
    },
    /** 同一個敵人身上累加，每 0.5 秒結算一次，免得多段技能排進太多筆。 */
    bleed(game, enemy, damage, seconds) {
      const pools = this.pools ??= new WeakMap(), pool = pools.get(enemy);
      if (pool) { pool.left += damage; return; }
      const own = { left: damage }, steps = seconds * 2;
      pools.set(enemy, own);
      const drip = () => {
        if (enemy.dead || enemy.removed || own.left < 1) { pools.delete(enemy); return; }
        const part = own.left / steps * 1.5;
        own.left -= part;
        deal(game, enemy, part, { final: true });
        game.schedule(.5, drip);
      };
      game.schedule(.5, drip);
    },
    repeat(game, weapon, times) { game.schedule(.15, () => { const aim = weapon.isCasting() ? null : weapon.aim(game); if (aim) weapon.fireBoosted(game, aim, times); }); },
  };
  const each = (game, key, run) => { const pack = packOf(game); if (pack) for (const p of pack.powers) if (p[key]) run(p, stateOf(game, p, pack)); };
  listeners.damageMult.push((game, enemy, hit, crit) => {
    if (hit.final || hit.src === SRC) return 1;
    let sum = 0;
    each(game, "mult", (p, s) => { sum += p.mult(game, s, enemy, hit, crit, act); });
    return Math.max(.3, 1 + sum);
  });
  listeners.hit.push((game, enemy, dealt, hit) => {
    if (!(dealt > 0) || hit.final || hit.src === SRC || !packOf(game)) return;
    note(game, dealt);
    if (!hit.part) each(game, "hit", (p, s) => p.hit(game, s, enemy, dealt, act, hit));
  });
  listeners.cast.push((game, weapon) => { if (attack(weapon) && !basic(weapon.id)) each(game, "cast", (p, s) => p.cast(game, s, weapon, act)); });
  listeners.kill.push((game, enemy) => each(game, "kill", (p, s) => p.kill(game, s, enemy, act)));
  listeners.tick.push(game => { if (!game.player.dead) each(game, "tick", (p, s) => p.tick(game, s, act)); });
  listeners.hurt.push((game, damage) => {
    if (!(damage > 0)) return damage;
    const before = damage;
    // 保命的放最後，先把加重傷害的代價算完。
    const pack = packOf(game);
    if (!pack) return damage;
    for (const p of [...pack.powers].sort((a, b) => (a === POWERS[2375]) - (b === POWERS[2375]))) if (p.hurt) damage = p.hurt(game, stateOf(game, p, pack), damage, act);
    return damage === before ? damage : Math.max(1, Math.round(damage));
  });
}
