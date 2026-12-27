// 三轉技能的共用元件。每招只要在 <job>.js 寫一個物件；這裡負責瞄準、升級卡、天賦加成、
// 特效與傷害。cast() 收到的工具列在 README.md。
import { sharePartyHealingZone, skillHealing, hasInjuredPartyMate } from "../../../standalone-party-healing.js";
import { leap } from "./rules.js";
import { FORMS } from "./forms.js";

// 與進階二轉相同的起點（1.5 倍），再由每招的 power 微調；升一級卡 +16%。
export const DAMAGE_SCALE = 1.5, LEVEL_GROWTH = 0.16, MAX_LEVEL = 8;
// 隊伍支援封包只接受這幾種增益，其餘只作用在自己身上。
const SHARED_BUFFS = new Set(["blessing", "castHaste", "haste", "regen"]);

/** 職業星盤的終點把三轉招式換成另一種打法："a" 或 "b"。隊友的畫面一律播原本的樣子。 */
const formOf = (game, id) => game.stats?.ext.form?.[id];
const seen = (game, from, enemy) => !enemy.dead && !enemy.removed && enemy.hiddenUntil <= game.time &&
  (!game.walk || game.walk.lineClear(from.x, from.y, enemy.x, enemy.y));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** 依 pick 排好的可見敵人："nearest"、"strongest"（首領、菁英、血多的優先）、"cluster"（身邊敵人最多的）、"random"。 */
export function pickEnemies(game, range, count, pick = "nearest", cluster = 120) {
  const from = game.player, list = game.enemiesInRadius(from.x, from.y, range).filter(e => seen(game, from, e));
  const key = pick === "strongest" ? e => -((e.def.boss ? 1e15 : e.elite ? 1e14 : 0) + e.maxHp)
    : pick === "cluster" ? e => -game.enemiesInRadius(e.x, e.y, cluster).filter(o => !o.dead).length * 1e4 + distance(from, e)
    : pick === "random" ? () => Math.random() : e => distance(from, e);
  return list.map(e => [key(e), e]).sort((a, b) => a[0] - b[0]).slice(0, count).map(([, e]) => e);
}

const ELEMENTS = { neutral: "無屬性", fire: "火屬性", water: "水屬性", wind: "風屬性", earth: "地屬性", holy: "聖屬性", ghost: "念屬性", poison: "毒屬性", shadow: "暗屬性" };

/** kit：主程式傳入的 { Weapon, text, sound, random, ring, decal, fx }。 */
export function createThirdSkills(kit) {
  const { Weapon, text, sound, random, ring, decal, fx } = kit;

  class ThirdWeapon extends Weapon {
    constructor(skill) {
      super(skill.id);
      this.skill = skill;
      this.type = skill.type;
      this.tags = skill.tags;
      this.element = skill.tags.find(tag => ELEMENTS[tag]) ?? "neutral";
      this.castTime = skill.castTime ?? 0;
      this.castKind = skill.radius ? "area" : "single";
      this.noRepeat = !!skill.heals || !!skill.noRepeat;
      if (skill.damage) {
        this.cfg = { dmg: level => skill.damage * (1 + LEVEL_GROWTH * (level - 1)) };
        this.dmgScale = DAMAGE_SCALE * (skill.power ?? 1);
      }
    }
    aspects() {
      const { skill } = this, list = ["cd"];
      if (skill.damage) list.push("dmg");
      if (skill.count) list.push("count");
      if (skill.radius || skill.width) list.push("area");
      if (skill.duration) list.push("duration");
      return list;
    }
    countCardCap() { return this.skill.countCards ?? 2; }
    cooldown() { return this.skill.cooldown; }
    usesTargetCharge() { return false; }
    radiusNow(game) { return (this.skill.radius ?? 0) * game.stats.areaMult * (1 + this.mod(game).area); }

    aim(game) {
      const { skill } = this;
      if (skill.canCast && !skill.canCast(game, this)) return null;
      if (skill.heals && game.hp >= game.stats.maxHp * 0.8 && !hasInjuredPartyMate(game, this.radiusNow(game))) return null;
      const [enemy] = pickEnemies(game, skill.range, 1, skill.pick, this.radiusNow(game) || undefined);
      if (!enemy && !(skill.self && skill.allowWithoutEnemy)) return null;
      if (skill.self) return { kind: "self", r: this.radiusNow(game) };
      if (skill.ground) return { kind: "ground", x: enemy.x, y: enemy.y, r: this.radiusNow(game) };
      return { kind: "enemy", e: enemy, all: [enemy] };
    }

    onPlayerHit(game, enemy) { this.skill.onHurt?.({ game, enemy, weapon: this }); }

    /** visualOnly：播放隊友施放的畫面，不得改動戰鬥狀態。 */
    fire(game, aim = null, visualOnly = false) {
      const { skill } = this, player = game.player, weapon = this;
      aim ??= this.aim(game);
      if (!aim || !visualOnly && skill.canCast && !skill.canCast(game, this)) return false;
      const enemy = aim.kind === "enemy" ? aim.e : null;
      if (!visualOnly && enemy && !seen(game, player, enemy)) return false;
      const origin = { x: player.x, y: player.y };
      const source = aim.kind === "ground" ? aim : enemy ?? origin, point = { x: source.x, y: source.y };
      const mod = this.mod(game), scale = game.stats.areaMult * (1 + mod.area);
      const radius = (skill.radius ?? 0) * scale, damage = (this.cfg?.dmg(this.level) ?? 0) * (1 + mod.dmg);
      const count = Math.max(1, Math.round((skill.count ?? 1) + mod.count));
      const duration = (skill.duration ?? 0) * (1 + mod.duration);
      this.shot = aim;
      this.selfBuffs = {};
      if (aim.kind !== "self") { player.facingX = point.x - origin.x; player.facingY = point.y - origin.y; }
      if (skill.swing) player.attack(); else player.cast();
      sound(skill.sound);

      const room = () => game.fxRoom();
      const effect = make => { if (room()) { const f = make(); if (f) game.addFx(f); } };
      const status = (extra, target) => ({ ...mod.hit, ...typeof extra === "function" ? extra(target) : extra });
      const ctx = {
        game, weapon, skill, id: this.id, level: this.level, mod, enemy, point, origin, radius, scale, count, duration, visualOnly, random,
        form: visualOnly ? undefined : formOf(game, this.id),
        /** 瞬移到目標身邊。 */
        leap(target, gap) { if (!visualOnly && target) leap(game, target, gap, ring); },
        // ── 畫面 ──
        ring(at, size, color = skill.color, ms = 340) { if (room()) ring(game, at, size, color, ms); },
        decal(shape, seconds, color = skill.color) { decal(game, shape, color, seconds); },
        str(name, at, size = 1, lift = 0) { effect(() => fx.str(name, at.x, at.y, size, lift)); },
        sheet(name, at, options) { effect(() => fx.sheet(name, at.x, at.y, options)); },
        sparks(at, texture, options = {}) { effect(() => fx.sparks(at.x, at.y, fx.tex(texture), options.n ?? 10, options.tint ?? skill.color, options.ms ?? 700, options.rise, options.size)); },
        impact(at, lift = 30, size = 1) { effect(() => fx.impact(at.x, at.y, lift, size)); },
        beam(from, to, color = skill.color, width = 6, ms = 260) { effect(() => fx.beam(game, from, to, color, width, ms)); },
        slash(at, size, angle = 0, color = skill.color, sweep = Math.PI * 1.4, ms = 300) { effect(() => fx.slash(game, at, size, angle, sweep, color, ms)); },
        fan(angle, length, degrees, color = skill.color) { effect(() => fx.cone(game, origin.x, origin.y, length, angle, degrees * Math.PI / 360, color)); },
        shake(seconds = 0.12, power = 3) { if (!visualOnly) game.shake(seconds, power); },
        sound(name) { sound(name); },
        // ── 時間 ──
        // 播放隊友施放時也要排程，否則只看得到第一段；傷害與增益由各函式自己擋。
        after(seconds, run) { game.schedule(seconds, () => { if (!player.dead) run(); }); },
        repeat(times, spacing, pulse, delay = 0) {
          for (let i = 0; i < times; i++) {
            const at = i * spacing + delay;
            if (!at) pulse(i); else ctx.after(at, () => pulse(i));
          }
        },
        // ── 傷害 ──
        hit(target, ratio = 1, extra = {}, from = origin) {
          if (visualOnly || !target || target.dead || target.removed || target.hiddenUntil > game.time) return;
          const push = distance(from, target) < 1e-6 ? { x: origin.x - (origin.x === target.x ? 1 : 0), y: origin.y } : from;
          game.damageEnemy(target, damage * ratio, { ...status(extra, target), power: weapon.power(game), fromX: push.x, fromY: push.y });
        },
        targets(times, pick = "nearest", range = skill.range) { return visualOnly ? [] : pickEnemies(game, range, times, pick); },
        around(at, size = radius) { return game.enemiesInRadius(at.x, at.y, size).filter(e => !e.dead && !e.removed); },
        area(at, ratio = 1, extra = {}, size = radius) {
          if (visualOnly) return;
          for (const e of ctx.around(at, size)) ctx.hit(e, typeof ratio === "function" ? ratio(e) : ratio, extra, at);
        },
        field(at, times, spacing, ratio = 1, extra = {}, delay = spacing) {
          decal(game, { kind: "circle", x: at.x, y: at.y, r: radius }, skill.color, (times - 1) * spacing + delay + 0.35);
          ctx.repeat(times, spacing, i => { ctx.area(at, ratio, extra); ctx.onPulse?.(i); }, delay);
        },
        cone(at, length, degrees, ratio = 1, extra = {}) {
          const angle = Math.atan2(at.y - origin.y, at.x - origin.x), half = degrees * Math.PI / 360;
          if (visualOnly) return angle;
          for (const e of ctx.around(origin, length)) {
            const off = Math.abs(Math.atan2(Math.sin(Math.atan2(e.y - origin.y, e.x - origin.x) - angle), Math.cos(Math.atan2(e.y - origin.y, e.x - origin.x) - angle)));
            if (off <= half || distance(origin, e) < 40) ctx.hit(e, typeof ratio === "function" ? ratio(e) : ratio, extra);
          }
          return angle;
        },
        line(at, length = skill.length, width = (skill.width ?? 80) * scale, ratio = 1, extra = {}) {
          const dx = at.x - origin.x, dy = at.y - origin.y, angle = Math.atan2(dx || dy ? dy : player.facingY, dx || dy ? dx : player.facingX || 1);
          decal(game, { kind: "line", ...origin, ang: angle, len: length, w: width }, skill.color, 0.3);
          if (visualOnly) return angle;
          for (const e of ctx.around(origin, Math.hypot(length, width / 2))) {
            const x = e.x - origin.x, y = e.y - origin.y, along = x * Math.cos(angle) + y * Math.sin(angle);
            if (along >= 0 && along <= length && Math.abs(y * Math.cos(angle) - x * Math.sin(angle)) <= width / 2 + e.def.radius * 0.5)
              ctx.hit(e, typeof ratio === "function" ? ratio(e) : ratio, extra);
          }
          return angle;
        },
        /** 站在原地攻擊的召喚物／砲台：每 every 秒找一名敵人呼叫 shoot(enemy)。 */
        turret(at, { every, range = skill.range, shoot, pick = "nearest", sprite, scale: size = 1 }) {
          if (sprite && room()) ctx.sheet(sprite, at, { ms: duration * 1000, loops: 99, scale: size, add: false, action: "idle" });
          ctx.repeat(Math.max(1, Math.floor(duration / every)), every, () => {
            const list = game.enemiesInRadius(at.x, at.y, range).filter(e => seen(game, at, e)).sort((a, b) => distance(at, a) - distance(at, b));
            const target = pick === "strongest" ? list.sort((a, b) => b.maxHp - a.maxHp)[0] : list[0];
            if (target) shoot(target);
          }, every / 2);
        },
        // ── 輔助 ──
        buff(effects, { seconds = duration, party = false } = {}) {
          if (visualOnly) return;
          // 沒有傷害的技能，「傷害 +x%」天賦改為提高增益效果（一半的幅度）。
          const list = Object.entries(effects).map(([key, value]) => [key, skill.damage ? value : value * (1 + (game.loadout.mods[weapon.id]?.dmg ?? 0) * 0.5)]);
          for (const [key, value] of list) { game.addBuff(key, value, seconds, weapon.id); weapon.selfBuffs[key] = { value, seconds }; }
          const shared = list.filter(([key]) => SHARED_BUFFS.has(key)).map(([key, value]) => [key, value, seconds]);
          if (party && shared.length) game.shareParty({ src: weapon.id, buffs: shared, area: [Math.round(origin.x), Math.round(origin.y), 520] });
        },
        heal(ratio) {
          if (visualOnly) return;
          const amount = skillHealing(game, game.stats.maxHp * ratio * Math.min(2, 1 + mod.dmg));
          game.healPlayer(amount);
          sharePartyHealingZone(game, weapon.id, origin.x, origin.y, radius || 300, amount);
        },
        status(target, effects) { if (!visualOnly) game.applyStatus(target, { src: weapon.id, fromX: origin.x, fromY: origin.y, ...mod.hit, ...effects }); },
      };
      // 職業星盤的終點可以把整招換成另一種打法。
      (FORMS[this.id]?.[ctx.form] ?? skill.cast)(ctx);
      return true;
    }
  }

  const summary = skill => {
    const kind = skill.tags.includes("hybrid") ? ["Hybrid", "物魔混合"] : skill.tags.includes("magic") ? ["Magic", "魔法"]
      : skill.tags.includes("melee") ? ["Melee", "近戰物理"] : ["Ranged", "遠距物理"];
    const element = skill.tags.find(tag => ELEMENTS[tag]) ?? "neutral";
    const facts = skill.damage ? [text(...kind), text(element, ELEMENTS[element]),
      text(`Base hit ${Math.round(skill.damage * DAMAGE_SCALE * (skill.power ?? 1))}`, `單次基礎傷害 ${Math.round(skill.damage * DAMAGE_SCALE * (skill.power ?? 1))}`)]
      : [text("Support", "輔助")];
    facts.push(text(`Cooldown ${skill.cooldown} s`, `基礎冷卻 ${skill.cooldown} 秒`));
    if (skill.duration) facts.push(text(`Lasts ${skill.duration} s`, `持續 ${skill.duration} 秒`));
    return facts.join(" · ");
  };

  return function register(registry, skill) {
    for (const key of ["type", "tags", "cooldown", "sound", "color", "text", "cast", "range"])
      if (skill[key] === undefined) throw Error(`${skill.id}: ${key} is required`);
    registry[skill.id] = {
      id: skill.id, icon: skill.icon, kind: "weapon", type: skill.type, tags: skill.tags, maxLevel: MAX_LEVEL, needsShield: skill.needsShield,
      get name() { return text(skill.en, skill.zh); },
      desc: level => text(...skill.text) + (level > 1 && skill.damage ? text(" (+16% damage per level)", "（每級傷害 +16%）") : ""),
      details: () => summary(skill),
      create: () => new ThirdWeapon(skill),
    };
  };
}

/** 升級卡越多，技能傷害越高；與進階二轉同一條公式。 */
export function cardMultiplier(game, hit, isThird) {
  if (!hit.src || hit.final || !isThird(hit.src)) return 1;
  const weapon = game.weapons.find(w => w.id === hit.src);
  return 1 + 0.5 * (0.2 + 0.08 * Math.min(10, Math.max(0, (weapon?.rank ?? 1) - 1)));
}
