// 核心星：改變整個角色打法的大星，好處大、代價也大，最多點兩顆，不花點數。每個職業都有同樣八顆；有 jobs 的是職業專屬，只出現在天賦星盤。
// 職業專屬機制（TRAITS）也在這裡：用星盤就一直有，不必點。對戰與公會戰都不生效。
import { shade } from "../jobs/shade.js";
import { styleCooldown } from "./styles.js";

export const CORE_LIMIT = 2;
/** icon 是借用圖示的技能代號；數值集中在這裡，說明與效果都讀同一份。 */
export const CORES = Object.freeze({
  blood: { icon: "fury", color: "#ff5a6e", zh: "血祭", en: "Blood Rite", more: 1.4, pay: .03, floor: .5,
    gain: ["招式傷害 +40%。", "+40% skill damage."], loss: ["放攻擊招式要付 3% 最大 HP（扣到剩一半為止），而且無法吸血。", "Attack skills cost 3% max HP until you are at half, and you cannot steal life."] },
  solo: { icon: "asura_strike", color: "#ffb347", zh: "獨奏", en: "Solo", more: 2.8, cd: .8,
    gain: ["主招傷害 +180%、冷卻時間 −20%。", "Your main skill deals 180% more damage and recharges 20% faster."], loss: ["只帶投入最多星星的那一招進場，其他點亮的招都不帶。", "Only the skill with the most stars comes into battle; the other lit skills stay behind."] },
  phantom: { icon: "mirror_image", color: "#b98cff", zh: "幻影", en: "Phantom", power: .75, hp: .8,
    gain: ["攻擊招式改由兩個分身接連施放，每次威力 75%。", "Two phantoms cast your attack skills one after the other at 75% power each."], loss: ["本尊不再出招，傷害會晚一拍；最大 HP −20%。", "You no longer cast them yourself, so damage lands later; −20% max HP."] },
  still: { icon: "sight", color: "#7fd4ff", zh: "靜止", en: "Stillness", after: .5, more: 1.45, less: .6, area: 1.4,
    gain: ["站定半秒後，招式傷害 +45%、範圍 +40%。", "After standing still for half a second: +45% skill damage and +40% area."], loss: ["移動時招式傷害 −40%。", "−40% skill damage while moving."] },
  giant: { icon: "magnum", color: "#ff8f4d", zh: "巨力", en: "Colossus", more: 2, cd: 1.8, area: 1.2,
    gain: ["招式傷害 +100%、範圍 +20%。", "+100% skill damage and +20% area."], loss: ["攻擊招式冷卻時間 +80%。", "Attack skills take 80% longer to recharge."] },
  glass: { icon: "soul_strike", color: "#c9f2ff", zh: "玻璃大砲", en: "Glass Cannon", more: 1.45, hp: .5,
    gain: ["招式傷害 +45%。", "+45% skill damage."], loss: ["最大 HP 減半。", "Max HP is halved."] },
  thorns: { icon: "auto_guard", color: "#9fe08a", zh: "以守為攻", en: "Living Fortress", more: .7, taken: .7, power: 2, every: 1,
    gain: ["受到的傷害 −30%；挨打時免費反擊一次主招，威力 200%（每秒最多一次）。", "−30% damage taken; being hit casts your main skill free at 200% power (once a second at most)."], loss: ["招式傷害 −30%，要站進怪堆才划算。", "−30% skill damage: you have to stand in the crowd."] },
  chaos: { icon: "abracadabra", color: "#ff9be2", zh: "混沌", en: "Chaos", cd: 1.25, power: 1.2,
    gain: ["每放一招攻擊技能，就隨機再放另一招帶著的攻擊技能，威力 120%。", "Every attack skill also casts another of your attack skills at random at 120% power."], loss: ["攻擊招式冷卻時間 +25%，至少要點亮兩招攻擊技能。", "Attack skills take 25% longer to recharge; you need at least two of them."] },
  // 箭術核心：arrows 是三種箭的傷害倍率，rest 是其他攻擊招式的。共用強化由主程式的 boltConduit／allColdBolt 處理。
  conduit: { icon: "firebolt", color: "#ffc46b", zh: "三導管", en: "Triple Conduit", jobs: ["warlock", "sorcerer"], arrows: 1.15, rest: .5,
    gain: ["自動帶齊火箭術、冰箭術、雷擊術，三招共用小星、場內強化與神祇，傷害 +15%。", "Always brings Fire, Cold and Lightning Bolt, and the three share small stars, run upgrades and deities and deal 15% more damage."], loss: ["其他攻擊招式傷害 −50%；帶滿時會換下排在最後面的招。", "Your other attack skills deal 50% less damage; with a full set, the last ones make room."] },
  trio: { icon: "coldbolt", color: "#8fdcff", zh: "三箭齊發", en: "Frozen Trio", jobs: ["warlock", "sorcerer"], arrows: 1.25, rest: .5,
    gain: ["火箭術與雷擊術都變成冰箭術，自動帶齊，每招都射出三招加起來的箭數，還會緩速敵人，傷害 +25%。", "Fire and Lightning Bolt become Cold Bolt. You always bring all three, each firing the bolts of all three together, slowing enemies and dealing 25% more damage."], loss: ["三招都變成水屬性，其他攻擊招式傷害 −50%；帶滿時會換下排在最後面的招。", "All three are water element, and your other attack skills deal 50% less damage; with a full set, the last ones make room."] },
});
export const ARROWS = Object.freeze(["firebolt", "coldbolt", "lightning"]);
/** 這個職業的天賦星盤有哪些核心星；shared 只要每個職業共用的八顆。 */
export const coresFor = (job, shared = false) => Object.keys(CORES).filter(key => !CORES[key].jobs || !shared && CORES[key].jobs.includes(job));
/** 點了箭術核心：三種箭一定帶著，超過格數就從後面換下別招。 */
export const isArrowCore = owned => coresIn(owned).some(key => CORES[key]?.arrows);
export function arrowKit(kit, owned, size) {
  if (!isArrowCore(owned)) return kit;
  const full = [...kit, ...ARROWS.filter(id => !kit.some(row => row[0] === id)).map(id => [id, "a"])];
  while (full.length > size) full.splice(full.findLastIndex(row => !ARROWS.includes(row[0])), 1);
  return full;
}
/** 不能同時點的組合。 */
const CLASH = [["solo", "chaos"], ["solo", "conduit"], ["solo", "trio"], ["conduit", "trio"]];
/** 已經點的星裡面，和這顆衝突的那一顆。 */
export const clashWith = (owned, key) => coresIn(owned).find(on => CLASH.some(pair => pair.includes(on) && pair.includes(key) && on !== key)) ?? null;
export const coreKey = id => typeof id === "string" && id.startsWith("core.") ? id.slice(5) : null;
export const coresIn = owned => [...owned].map(coreKey).filter(Boolean);
/** 再點這顆會怎樣：null 可以、"cores" 滿了、"clash" 和另一顆衝突。 */
export function coreBlocked(owned, key) { return clashWith(owned, key) ? "clash" : coresIn(owned).length >= CORE_LIMIT ? "cores" : null; }

export const TRAITS = Object.freeze({
  guillotine_cross: { zh: "破綻", en: "Openings", stacks: 6, share: .25, splash: .1, radius: 130,
    line: ["攻擊招式每次命中都在敵人身上留下破綻，累積 6 層就引爆：追加這 6 下總傷害的 25%，並波及周圍敵人 10%。", "Every skill hit leaves an opening. At 6 they burst for 25% of the damage of those hits, and 10% splashes to enemies nearby."] },
  warlock: { zh: "元素融合", en: "Elemental Fusion", window: 4, rest: 1, radius: 140,
    line: ["4 秒內用兩種不同屬性打中同一個敵人就會融合（每個敵人每秒一次）：火＋水＝蒸氣爆炸炸傷周圍；火＋風＝野火持續燃燒；水＋風＝感電跳向 3 名敵人；其他組合＝元素崩解，追加傷害並讓牠多受 10% 傷害。", "Hitting an enemy with two different elements within 4 s fuses them (once a second per enemy). Fire + water: a steam blast around it. Fire + wind: wildfire that keeps burning. Water + wind: a shock that jumps to 3 enemies. Anything else: a collapse for extra damage that also makes it take 10% more."] },
});

const memory = new WeakMap();
const recall = game => { if (!memory.has(game)) memory.set(game, { still: false, at: {}, marks: new WeakMap() }); return memory.get(game); };
const coresOf = game => game.pvp || game.guildWar ? null : game.stats?.ext.cores;
const traitOf = game => game.pvp || game.guildWar ? null : game.stats?.ext.trait;

/** 最大 HP 的倍率；裝備與等級的 HP 都加完之後才乘。 */
export const coreHp = (game, stats) => game.pvp || game.guildWar ? 1 : [...stats.ext.cores ?? []].reduce((x, key) => x * (CORES[key].hp ?? 1), 1);
/** 重算能力時套用：範圍不經過命中倍率，直接改在能力上。 */
export function applyCores(game, stats) {
  const { cores } = stats.ext;
  if (!cores || game.pvp || game.guildWar) return;
  if (cores.has("giant")) stats.areaMult *= CORES.giant.area;
  if (cores.has("still") && recall(game).still) stats.areaMult *= CORES.still.area;
  if (cores.has("conduit")) stats.boltConduit = 7;
  if (cores.has("trio")) stats.allColdBolt = 1;
}
let kit = null;
const attack = (id, basic = kit?.basic) => !!kit?.skills[id] && !basic(id) && !["buff", "orbit"].includes(kit.skills[id].type);
export function coreCooldown(game, weapon) {
  const cores = coresOf(game);
  let x = 1;
  if (cores && attack(weapon.id)) for (const key of cores) x *= CORES[key].cd ?? 1;
  return x * styleCooldown(game, weapon);
}
export const coreNoLeech = game => !!coresOf(game)?.has("blood");
/** 規則引擎看得懂的部分：反擊與連放。main 是投入最多的攻擊招式。 */
export function coreRules(cores, main) {
  const rules = [];
  if (cores.has("thorns") && main) rules.push(Object.assign(["hurt", CORES.thorns.every, main, CORES.thorns.power], { owner: main, core: true }));
  if (cores.has("chaos")) rules.push(["chain", 1, CORES.chaos.power]);
  return rules;
}

// ───── 元素融合 ─────
const FUSE = { "fire+water": "steam", "fire+wind": "wildfire", "water+wind": "shock" };
export const fusionOf = (a, b) => a === b ? null : FUSE[[a, b].sort().join("+")] ?? "collapse";

export function installCores(listeners, native, trees = []) {
  kit = native;
  const { skills, ring, decal } = native, part = "Estallido";
  const around = (game, enemy, radius) => game.enemiesInRadius(enemy.x, enemy.y, radius).filter(e => e !== enemy && !e.dead);
  const strike = (game, e, damage, src) => { if (!e.dead) game.damageEnemy(e, damage, { src, part, final: true }); };

  // 幻影：本尊那一下不放，改由分身放兩次。第一次走完整的招式規則，第二次只重放招式本身。
  for (const id of trees) {
    const create = skills[id]?.create;
    if (!create) throw Error(`核心星用到不存在的招式 ${id}`);
    skills[id].create = (...args) => {
      const made = create(...args), fire = made.fire;
      made.fire = function (game, aim = null, visualOnly = false) {
        if (visualOnly || this.extraCast || this.phantomCast || this.noRepeat || !attack(id) || !coresOf(game)?.has("phantom")) return fire.call(this, game, aim, visualOnly);
        aim ??= this.aim(game);
        if (!aim) return false;
        const kept = this.mirrorMult;
        for (const second of [false, true]) game.schedule(second ? .55 : .2, () => {
          if (game.player.dead) return;
          const now = aim.kind === "enemy" && aim.e.dead ? this.aim(game) : aim;
          if (!now) return;
          const p = game.player, at = now.kind === "enemy" ? now.e : now.kind === "ground" ? now : { x: p.x + p.facingX * 60, y: p.y + p.facingY * 60 }, side = second ? 46 : -46;
          shade(game, { x: p.x + side, y: p.y + 14 }, at, 420, 0xb98cff);
          const before = [this.mirrorMult, this.extraCast];
          this.phantomCast = true; if (second) this.extraCast = true;
          try { this.fireBoosted(game, now, CORES.phantom.power * kept); } finally { this.phantomCast = false; [this.mirrorMult, this.extraCast] = before; }
        });
        return true;
      };
      return made;
    };
  }

  listeners.cast.push((game, weapon) => {
    if (!coresOf(game)?.has("blood") || !attack(weapon.id)) return;
    const { pay, floor } = CORES.blood, low = game.stats.maxHp * floor;
    if (game.hp > low) game.hp = Math.max(low, game.hp - game.stats.maxHp * pay);
  });
  listeners.tick.push(game => {
    if (!coresOf(game)?.has("still")) return;
    const mind = recall(game), now = game.stillTime >= CORES.still.after;
    if (now === mind.still) return;
    mind.still = now;
    game.recomputeStats();
    if (now) ring?.(game, { x: game.player.x, y: game.player.y }, 90, 0x7fd4ff, 360);
  });
  listeners.hurt.unshift((game, damage) => damage > 0 && coresOf(game)?.has("thorns") ? damage * CORES.thorns.taken : damage);
  listeners.damageMult.push((game, enemy, hit) => {
    if (hit.final) return 1;
    let x = 1;
    const mark = memory.get(game)?.marks.get(enemy);
    if (mark?.weak > game.time) x *= 1.1;
    const cores = coresOf(game);
    if (cores?.size && hit.src && !kit.basic(hit.src)) for (const key of cores) x *= key === "still" && !recall(game).still ? CORES.still.less : CORES[key].arrows ? CORES[key][ARROWS.includes(hit.src) ? "arrows" : "rest"] : CORES[key].more ?? 1;
    return x;
  });

  const traits = {
    guillotine_cross(game, enemy, dealt, hit, mark, t) {
      mark.n = (mark.n ?? 0) + 1; mark.sum = (mark.sum ?? 0) + dealt;
      if (mark.n < t.stacks) return;
      const { sum } = mark, near = around(game, enemy, t.radius);
      mark.n = mark.sum = 0;
      ring?.(game, { x: enemy.x, y: enemy.y }, t.radius * .8, 0xff4a62, 340);
      game.schedule(.05, () => { strike(game, enemy, sum * t.share, hit.src); for (const e of near) strike(game, e, sum * t.splash, hit.src); });
    },
    warlock(game, enemy, dealt, hit, mark, t) {
      const element = game.hitElem.get(hit.src) ?? "neutral", last = mark.element, fresh = game.time - (mark.time ?? -99) < t.window;
      mark.element = element; mark.time = game.time;
      if (!fresh || last === element || game.time < (mark.rest ?? 0)) return;
      mark.rest = game.time + t.rest;
      const kind = fusionOf(last, element), spot = { x: enemy.x, y: enemy.y };
      if (kind === "steam") {
        const near = around(game, enemy, t.radius);
        ring?.(game, spot, t.radius, 0xe8f6ff, 420);
        game.schedule(.05, () => { strike(game, enemy, dealt * .4, hit.src); for (const e of near) strike(game, e, dealt * .4, hit.src); });
      } else if (kind === "wildfire") {
        decal?.(game, { kind: "circle", ...spot, r: 60 }, 0xff7a32, 3);
        for (let s = 1; s <= 3; s++) game.schedule(s, () => strike(game, enemy, dealt * .3, hit.src));
      } else if (kind === "shock") {
        const next = around(game, enemy, 240).slice(0, 3);
        for (const e of next) ring?.(game, { x: e.x, y: e.y }, 44, 0xfff27a, 260);
        game.schedule(.08, () => { strike(game, enemy, dealt * .3, hit.src); for (const e of next) strike(game, e, dealt * .5, hit.src); });
      } else {
        mark.weak = game.time + 3;
        ring?.(game, spot, 70, 0xc79bff, 320);
        game.schedule(.05, () => strike(game, enemy, dealt * .4, hit.src));
      }
    },
  };
  listeners.hit.push((game, enemy, dealt, hit) => {
    const id = traitOf(game);
    if (!traits[id] || hit.final || !(dealt > 0) || !hit.src || kit.basic(hit.src)) return;
    const { marks } = recall(game);
    if (!marks.has(enemy)) marks.set(enemy, {});
    traits[id](game, enemy, dealt, hit, marks.get(enemy), TRAITS[id]);
  });
}
