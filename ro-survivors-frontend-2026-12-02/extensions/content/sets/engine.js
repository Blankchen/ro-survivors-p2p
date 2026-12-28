// 套裝與卡片特殊能力的執行程式。效果只由裝備的擁有者自己計算：傷害走 cardCounterDamage，
// 組隊時和其他傷害一樣只送出一次；隊友打死的怪（enemy.netKill）不會觸發這邊的擊殺效果。
import { resolve, applyStats, fromAlbum, tiersOf } from "./resolve.js";
import { partsText, partText } from "./describe.js";
import { liveSets, overview, overviewHtml } from "./overview.js";

const DAMAGE_CAP = .6, TAKEN_CAP = .5, FATAL_LOCK = 30, FLUSH = .5, REFRESH_MAX = 15, SPLASH_RADIUS = 90;
const EVENT = new Set(["hit", "basic", "crit", "cast", "kill", "hurt", "dodge", "quake"]);
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));

export function createEngine(data, { random = () => Math.random() } = {}) {
  const states = new WeakMap();

  const alive = (game, enemy) => !!enemy && !enemy.dead && !enemy.removed && enemy.hp > 0 && !(enemy.hiddenUntil > game.time) && !enemy.trap;
  const big = enemy => !!(enemy?.elite || enemy?.def?.boss);
  const base = game => Math.max(game.stats.atk, game.stats.matk);

  function state(game) {
    const active = game.loadout?.contentActive;
    // PvP 與公會戰只保留數值加成，和既有的特殊卡一致。
    if (!active || game.pvp || game.guildWar) return null;
    let s = states.get(game);
    if (s?.active === active) return s;
    s = { active, mods: active.mods, on: {}, timed: [], cond: [], cd: {}, n: {}, next: {}, buffs: new Map(), pets: [], zones: [], offers: [], dots: new Map(), marks: new WeakMap(),
      stacks: new WeakMap(), echoes: [], pending: new Map(), queue: [], fired: {}, dealt: {}, still: 0, moving: 0, unhurt: 0, steps: 0, flushAt: 0, regenAt: 0 };
    for (const rule of active.rules) {
      const { part } = rule;
      if (part.if || part.exec || part.echo) s.cond.push(rule);
      if (!part.on) continue;
      for (const event of [part.on.e].flat()) {
        if (EVENT.has(event) || event === "store" || event === "fatal") (s.on[event] ??= []).push(rule);
        else s.timed.push(rule);
      }
    }
    states.set(game, s);
    return s;
  }

  // ---- 傷害
  const power = (s, rule) => s.mods.power.get(rule.card) ?? 1;
  function linkFactor(game, act) {
    if (!act.link) return 1;
    const t = game.stats, { s, k, max } = act.link;
    const value = { armor: t.armor, hp: t.maxHpPct, crit: t.critChance, flee: t.flee, haste: t.haste, speed: t.speedMult - 1, life: game.hp / t.maxHp,
      double: t.doubleChance, pierce: t.pierceChance, area: t.areaMult - 1, dot: t.dotDmg }[s] ?? 0;
    return 1 + clamp(k * value, 0, max);
  }
  function amountOf(game, s, rule, act, ctx) {
    const raw = act.p ? act.p * base(game) : act.pct ? act.pct * (ctx.damage ?? 0) : (act.hp ?? 0) * game.stats.maxHp;
    return raw * linkFactor(game, act) * power(s, rule) * (ctx.x ?? 1);
  }
  function deal(game, s, rule, enemy, amount) {
    if (!alive(game, enemy) || !(amount > 0)) return false;
    const value = Math.max(1, Math.round(amount));
    s.dealt[rule.key] = (s.dealt[rule.key] ?? 0) + value;
    game.cardCounterDamage(enemy, value, rule.card);
    return true;
  }
  const near = (game, x, y, r) => game.enemiesInRadius(x, y, r).filter(e => alive(game, e));
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const nearest = (list, from) => list.reduce((best, e) => !best || distance(e, from) < distance(best, from) ? e : best, null);
  function aim(game, act, ctx) {
    const p = game.player;
    if (act.at === "self") return p;
    if (act.at === "strong") return near(game, p.x, p.y, act.len ?? 360).reduce((best, e) => !best || (e.maxHp ?? e.hp) > (best.maxHp ?? best.hp) ? e : best, null);
    if (act.at !== "near" && ctx.enemy) return ctx.enemy;
    return nearest(near(game, p.x, p.y, act.len ?? 360), p);
  }

  // ---- 狀態
  function control(game, enemy, kind, secs) {
    if (!alive(game, enemy) || enemy.def.boss) return;
    const key = `${kind}Until`;
    enemy[key] = Math.max(enemy[key] ?? 0, game.time + secs);
    if (kind === "freeze") enemy.petrified = false;
  }
  function afflict(game, enemy, act) {
    if (act.stun) control(game, enemy, "stun", act.stun);
    if (act.freeze) control(game, enemy, "freeze", act.freeze);
    if (act.slow && alive(game, enemy) && !enemy.def.boss) game.applyStatus(enemy, { slow: act.slow });
  }
  function addBuff(game, s, key, act) {
    const old = s.buffs.get(key), live = old && old.until > game.time;
    s.buffs.set(key, { act, until: game.time + act.secs, stacks: act.max ? Math.min(act.max, (live ? old.stacks : 0) + 1) : 1 });
    const share = (name, value) => { if (!(game.buffValue(name) > value)) game.addBuff(name, value, act.secs); };
    if (act.speed > 0) share("speed", act.speed);
    if (act.speed < 0) share("slow", -act.speed);
    if (act.haste) share("haste", act.haste * 100);
  }
  function buffSum(game, s, key) {
    let sum = 0;
    for (const [id, buff] of s.buffs) {
      if (buff.until <= game.time) s.buffs.delete(id);
      else sum += (buff.act[key] ?? 0) * buff.stacks;
    }
    return sum;
  }
  function mark(game, s, rule, act, enemy) {
    let own = s.marks.get(enemy);
    if (!own) s.marks.set(enemy, own = new Map());
    const old = own.get(rule.key), live = old && old.until > game.time;
    const stacks = Math.min(act.need ?? act.max ?? 1, (live ? old.stacks : 0) + 1);
    own.set(rule.key, { act, stacks, until: game.time + act.secs });
    afflict(game, enemy, act);
  }
  function markSum(game, s, enemy) {
    let sum = 0;
    for (const { act, stacks, until } of s.marks.get(enemy)?.values() ?? []) {
      if (until > game.time) sum += act.need ? stacks >= act.need ? act.amp : 0 : act.amp * stacks;
    }
    return sum;
  }
  function addDot(game, s, rule, enemy, dps, secs, max = 1) {
    if (!alive(game, enemy)) return;
    let own = s.dots.get(enemy);
    if (!own) s.dots.set(enemy, own = new Map());
    const old = own.get(rule.key), live = old && old.until > game.time;
    own.set(rule.key, { rule, dps: max > 1 ? dps : Math.max(dps, live ? old.dps : 0), stacks: max > 1 ? Math.min(max, (live ? old.stacks : 0) + 1) : 1, until: game.time + secs });
  }
  // 重複傷害（殘影、能量線）先累積，每 0.5 秒結算一次，避免滿畫面的數字。
  function pend(s, rule, enemy, amount) {
    const key = s.pending.get(enemy) ?? new Map();
    key.set(rule, (key.get(rule) ?? 0) + amount);
    s.pending.set(enemy, key);
  }

  // ---- 效果
  const later = (s, game, secs, run) => s.queue.push({ at: game.time + secs, run });
  const repeat = (s, game, act, run) => {
    for (let i = 0; i < (act.hits ?? 1); i++) later(s, game, (act.delay ?? .06) + i * (act.gap ?? .3), run);
  };
  const DAMAGING = new Set(["blast", "line", "cone", "chain", "strike"]);
  const acts = {
    blast(game, s, rule, act, ctx) {
      const target = aim(game, act, ctx);
      if (!target) return;
      const spot = act.at === "self" ? null : { x: target.x, y: target.y };
      repeat(s, game, act, () => {
        const { x, y } = spot ?? game.player;
        let list = near(game, x, y, act.r);
        if (act.others) { const rest = list.filter(e => e !== target); list = rest.length ? rest : list; }
        if (act.n) list = list.sort((a, b) => distance(a, { x, y }) - distance(b, { x, y })).slice(0, act.n);
        s.fx?.ring(game, x, y, act.r, 0xffd27a, 380);
        if (act.p > 2.5) s.fx?.impact(game, act.slow || act.freeze ? "water" : "fire", x, y, act.r);
        const amount = amountOf(game, s, rule, act, ctx);
        for (const enemy of list) { afflict(game, enemy, act); deal(game, s, rule, enemy, amount * (act.focus && enemy !== target ? act.focus : 1)); }
        if (act.at === "self") emit(game, s, "quake", { from: rule.card });
      });
    },
    line(game, s, rule, act, ctx) { beam(game, s, rule, act, ctx, (along, side, enemy) => along >= -20 && side <= act.w / 2 + (enemy.def.radius ?? 0)); },
    cone(game, s, rule, act, ctx) {
      const limit = Math.cos(act.deg / 2 * Math.PI / 180);
      beam(game, s, rule, act, ctx, (along, side) => along / (Math.hypot(along, side) || 1) >= limit);
    },
    chain(game, s, rule, act, ctx) {
      repeat(s, game, act, () => {
        const seen = new Set();
        let from = act.hits ? game.player : ctx.enemy ?? game.player, left = act.n;
        const amount = amountOf(game, s, rule, act, ctx);
        for (let i = 0; i < left && i < 12; i++) {
          const next = nearest(near(game, from.x, from.y, act.len).filter(e => !seen.has(e)), from);
          if (!next) break;
          seen.add(next);
          s.fx?.bolt?.(game, from, next);
          deal(game, s, rule, next, amount);
          if (act.grow && next.hp <= 0) left = Math.min(act.grow, left + 1);
          from = { x: next.x, y: next.y };
        }
      });
    },
    strike(game, s, rule, act, ctx) {
      const target = aim(game, act, ctx);
      repeat(s, game, act, () => {
        const enemy = alive(game, target) ? target : aim(game, { ...act, at: "near" }, {});
        if (!enemy) return;
        s.fx?.ring(game, enemy.x, enemy.y, 36, 0xfff0a8, 260);
        deal(game, s, rule, enemy, amountOf(game, s, rule, act, ctx));
      });
    },
    dot(game, s, rule, act, ctx) {
      const enemy = aim(game, act, ctx);
      if (enemy) addDot(game, s, rule, enemy, amountOf(game, s, rule, act, ctx) / act.secs, act.secs);
    },
    venom(game, s, rule, act, ctx) { addDot(game, s, rule, ctx.enemy, act.p * base(game) * power(s, rule), act.secs, act.max); },
    next(game, s, rule, act) { s.strikeNext = { x: act.x * linkFactor(game, act), act, rule }; },
    ward(game, s, rule, act) { s.ward = { act, rule }; },
    shield(game, s, rule, act) { s.shield = { left: act.v * game.stats.maxHp, until: game.time + act.secs, act, rule }; s.fx?.ring(game, game.player.x, game.player.y, 50, 0x9fd8ff, 420); },
    heal(game, s, rule, act) { game.healPlayer(act.v * game.stats.maxHp); },
    hurtSelf(game, s, rule, act) { game.hp = Math.max(1, game.hp - game.hp * act.v); },
    cdr(game, s, rule, act, ctx) { for (const w of game.weapons) if (w.timer > .05) w.timer = Math.max(.05, w.timer - (big(ctx.enemy) ? act.big : act.s)); },
    refresh(game, s, rule, act, ctx) {
      later(s, game, .04, () => {
        const ready = w => !w.isCasting?.() && w.timer > .05;
        const pick = act.self ? ctx.weapon : game.weapons.filter(w => ready(w) && w.id !== game.basicAttack).sort((a, b) => b.timer - a.timer)[0];
        if (pick && ready(pick)) pick.timer = Math.max(.05, pick.timer - REFRESH_MAX);
      });
    },
    cdcut(game, s, rule, act, ctx) { later(s, game, .04, () => { if (ctx.weapon?.timer > .05) ctx.weapon.timer *= 1 - act.v; }); },
    echo(game, s, rule, act) { s.echoes.push({ until: game.time + act.secs, pct: act.pct * linkFactor(game, act), rule }); s.fx?.ring(game, game.player.x, game.player.y, 40, 0xc9b6ff, 500); },
    tether(game, s, rule, act) {
      const list = near(game, game.player.x, game.player.y, act.len).sort((a, b) => Number(big(b)) - Number(big(a)) || distance(a, game.player) - distance(b, game.player)).slice(0, act.n);
      if (list.length > 1) s.tether = { list, until: game.time + act.secs, act, rule };
    },
    mark(game, s, rule, act, ctx) {
      if (!act.r) { if (alive(game, ctx.enemy)) mark(game, s, rule, act, ctx.enemy); return; }
      const from = act.need && ctx.enemy ? ctx.enemy : game.player;
      let list = near(game, from.x, from.y, act.r).filter(e => !act.big || big(e)).sort((a, b) => distance(a, from) - distance(b, from));
      if (act.n) list = list.slice(0, act.n);
      for (const enemy of list) mark(game, s, rule, act, enemy);
    },
    summon(game, s, rule, act) {
      const max = act.max + s.mods.summon;
      for (let i = 0; i < (act.n ?? 1); i++) {
        if (s.pets.filter(pet => pet.rule === rule).length >= max) return;
        const angle = random() * Math.PI * 2, x = game.player.x + Math.cos(angle) * 45, y = game.player.y + Math.sin(angle) * 45;
        s.pets.push({ rule, act, x, y, until: game.time + act.life, next: game.time + Math.min(1, act.every), view: s.fx?.pet?.(game, act.kind, x, y) });
      }
    },
    zone(game, s, rule, act, ctx) {
      const own = s.zones.filter(zone => zone.rule === rule);
      if (own.length >= act.max + s.mods.summon) own[0].until = 0;
      const { x, y } = act.follow || !ctx.enemy ? game.player : ctx.enemy;
      s.zones.push({ rule, act, x, y, until: game.time + act.secs, next: game.time + act.every });
    },
    stun(game, s, rule, act, ctx) { crowd(game, act, ctx, "stun"); },
    sleep(game, s, rule, act, ctx) { crowd(game, act, ctx, "sleep"); },
    freeze(game, s, rule, act, ctx) { crowd(game, act, ctx, "freeze"); },
    immune(game, s, rule, act) { game.addBuff("immune", 1, act.secs); },
    guard(game, s, rule, act) { s.guardUntil = game.time + act.secs; },
    overclock(game, s, rule, act) { s.clockUntil = game.time + act.secs; s.fx?.ring(game, game.player.x, game.player.y, 90, 0xffa24a, 600); },
    reflect(game, s, rule, act, ctx) { later(s, game, .05, () => deal(game, s, rule, ctx.enemy, Math.max(act.k * (ctx.damage ?? 0), act.k * .5 * base(game)) * power(s, rule))); },
    offering(game, s, rule, act, ctx) { const { x, y } = ctx.enemy ?? game.player; s.offers.push({ rule, act, x, y, until: game.time + act.life, view: s.fx?.pet?.(game, "offering", x, y) }); },
    levelup(game, s) { later(s, game, 1.5, () => game.gainExp((game.expNext - game.exp) / Math.max(.1, game.coop ? game.coop.expMult(game.stats.expMult) : game.stats.expMult) + 1e-6)); },
    pick(game, s, rule, act, ctx) { run(game, s, rule, act.of[Math.floor(random() * act.of.length)], ctx); },
    buff(game, s, rule, act, ctx, index) {
      const key = `${rule.key}.${index}`;
      if (act.delay) later(s, game, act.delay, () => addBuff(game, s, key, act)); else addBuff(game, s, key, act);
    },
  };
  function crowd(game, act, ctx, kind) {
    const list = act.r ? near(game, game.player.x, game.player.y, act.r) : [ctx.enemy];
    for (const enemy of list) control(game, enemy, kind, act.secs);
  }
  function beam(game, s, rule, act, ctx, inside) {
    const target = ctx.enemy ?? aim(game, { at: "near", len: act.len }, {});
    if (!target) return;
    const p = game.player, angle = Math.atan2(target.y - p.y, target.x - p.x), cos = Math.cos(angle), sin = Math.sin(angle);
    later(s, game, .06, () => {
      const { x, y } = game.player;
      let list = near(game, x, y, act.len).filter(e => inside((e.x - x) * cos + (e.y - y) * sin, Math.abs((e.y - y) * cos - (e.x - x) * sin), e));
      if (act.n) list = list.sort((a, b) => distance(a, p) - distance(b, p)).slice(0, act.n);
      for (const step of [.35, .7, 1]) s.fx?.ring(game, x + cos * act.len * step, y + sin * act.len * step, act.w ?? act.len * step * .4, 0xffd27a, 320);
      const amount = amountOf(game, s, rule, act, ctx);
      for (const enemy of list) deal(game, s, rule, enemy, amount);
    });
  }
  function run(game, s, rule, list, ctx) {
    for (const [index, act] of list.entries()) {
      acts[act.a](game, s, rule, act, ctx, index);
      const again = DAMAGING.has(act.a) && s.mods.again.get(rule.card);
      if (again && !ctx.x && random() < again.chance) later(s, game, .25, () => acts[act.a](game, s, rule, act, { ...ctx, x: again.x }, index));
    }
  }
  function fire(game, s, rule, ctx) {
    const { cd } = rule.part.on;
    if (cd) s.cd[rule.key] = game.time + cd * (s.clockUntil > game.time ? .5 : 1);
    s.fired[rule.key] = (s.fired[rule.key] ?? 0) + 1;
    run(game, s, rule, rule.part.do, ctx);
  }

  // ---- 觸發
  const cooling = (game, s, rule) => s.cd[rule.key] > game.time;
  function matches(game, s, on, ctx) {
    if (on.elite && !big(ctx.enemy)) return false;
    if (on.when === "burning") return ctx.enemy.burnUntil > game.time || s.dots.has(ctx.enemy);
    if (on.when === "bossUndead") return !!(ctx.enemy.def.boss || ctx.enemy.def.undead);
    if (on.when === "lowHp") return game.hp < game.stats.maxHp * on.hp;
    return true;
  }
  function emit(game, s, event, ctx) {
    for (const rule of s.on[event] ?? []) {
      const on = rule.part.on;
      if (event === "quake" && !rule.members.includes(ctx.from)) continue;
      if (!matches(game, s, on, ctx)) continue;
      // 陷阱、毒這類沒有攻擊者的傷害沒有對象可以反彈，不浪費冷卻。
      if (event === "hurt" && !ctx.enemy && rule.part.do[0].a === "reflect") continue;
      if (on.chance && (cooling(game, s, rule) || random() >= Math.min(1, on.chance * (s.mods.chance.get(rule.card) ?? 1)))) continue;
      const fast = (s.mods.count.get(rule.card) ?? 1) * (s.clockUntil > game.time ? .5 : 1);
      if (on.points) {
        s.n[rule.key] = (s.n[rule.key] ?? 0) + (big(ctx.enemy) ? on.eliteWorth : 1);
        if (s.n[rule.key] < on.points || cooling(game, s, rule)) continue;
        s.n[rule.key] = 0;
      } else if (on.stack) {
        let own = s.stacks.get(ctx.enemy);
        if (!own) s.stacks.set(ctx.enemy, own = {});
        const old = own[rule.key], count = (old?.until > game.time ? old.count : 0) + 1;
        own[rule.key] = { count, until: game.time + on.win };
        if (count < Math.max(2, Math.ceil(on.stack * fast)) || cooling(game, s, rule)) continue;
        delete own[rule.key];
      } else if (on.full) {
        const stack = [...s.buffs].find(([key, buff]) => key.startsWith(rule.key.split(".")[0]) && buff.act.max && buff.until > game.time)?.[1];
        if (!(stack?.stacks >= on.full) || cooling(game, s, rule)) continue;
      } else if (on.n && !(on.dodgeNow && event === "dodge")) {
        s.n[rule.key] = (s.n[rule.key] ?? 0) + 1;
        if (s.n[rule.key] < Math.max(2, Math.ceil(on.n * fast)) || cooling(game, s, rule)) continue;
        s.n[rule.key] = 0;
      } else if (cooling(game, s, rule)) continue;
      fire(game, s, rule, ctx);
    }
  }

  function conditional(game, s, key, enemy) {
    let sum = 0;
    const share = game.hp / game.stats.maxHp;
    for (const { part } of s.cond) {
      const v = part[key];
      if (!v) continue;
      switch (part.if) {
        case "always": sum += v; break;
        case "low": if (share < part.hp) sum += v; break;
        case "high": if (share > part.hp) sum += v; break;
        case "missing": sum += Math.min(part.max, v * Math.floor((1 - share) * 10 + 1e-9)); break;
        case "time": sum += Math.min(part.max, v * Math.floor(game.time / part.every)); break;
        case "still": if (s.still >= (part.secs ?? .3)) sum += v; break;
        case "far": if (enemy) sum += Math.min(part.max, v * Math.floor(distance(enemy, game.player) / 45)); break;
        case "burning": if (enemy && (enemy.burnUntil > game.time || s.dots.has(enemy))) sum += v; break;
        case "reap": if (enemy && enemy.hp < (enemy.maxHp ?? Infinity) * part.hp) sum += enemy.def.boss ? part.boss : v; break;
        case "element": if (enemy && part.of.includes(s.fx?.element?.(enemy) ?? enemy.def?.element)) sum += v; break;
        case "ground": if (!enemy?.def || enemy.trap) sum += v; break;
      }
    }
    return sum;
  }

  const engine = {
    resolve: equipped => resolve(data, equipped),
    applyStats,
    state,
    damageMult(game, enemy) {
      const s = state(game);
      if (!s) return 1;
      const sum = conditional(game, s, "dmg", enemy) + buffSum(game, s, "dmg") + markSum(game, s, enemy);
      return 1 + clamp(sum, -DAMAGE_CAP, DAMAGE_CAP) + (s.strikeNext?.x ?? 0);
    },
    hit(game, enemy, damage, hit) {
      const s = state(game);
      if (!s || !(damage > 0)) return;
      const next = s.strikeNext;
      if (next) {
        s.strikeNext = null;
        s.dealt[next.rule.key] = (s.dealt[next.rule.key] ?? 0) + Math.round(damage * next.x / (1 + next.x));
        const { splash, r } = next.act;
        if (splash) later(s, game, .06, () => { for (const e of near(game, enemy.x, enemy.y, r)) if (e !== enemy) deal(game, s, next.rule, e, damage * splash); });
      }
      const basic = !!hit?.src && hit.src === game.basicAttack;
      const splash = basic && !(s.splashAt > game.time) ? buffSum(game, s, "splash") : 0;
      if (splash) {
        s.splashAt = game.time + .3;
        const rule = s.active.rules.find(r => r.part.do?.some(act => act.splash && act.a === "buff"));
        later(s, game, .06, () => { for (const e of near(game, enemy.x, enemy.y, SPLASH_RADIUS)) if (e !== enemy) deal(game, s, rule, e, damage * splash); });
      }
      const leech = buffSum(game, s, "leech");
      if (leech) game.stealLife(damage * leech);
      for (const echo of s.echoes) if (echo.until > game.time) pend(s, echo.rule, enemy, damage * echo.pct);
      if (s.tether?.until > game.time && s.tether.list.includes(enemy)) for (const other of s.tether.list) if (other !== enemy) pend(s, s.tether.rule, other, damage * s.tether.act.pct);
      for (const rule of s.cond) {
        const { exec, echo } = rule.part;
        if (echo) pend(s, rule, enemy, damage * echo * linkFactor(game, rule.part));
        if (exec && !enemy.def.boss && alive(game, enemy) && enemy.hp <= (enemy.maxHp ?? 0) * exec) {
          s.fired[rule.key] = (s.fired[rule.key] ?? 0) + 1;
          later(s, game, 0, () => deal(game, s, rule, enemy, enemy.hp));
        }
      }
      const ctx = { enemy, damage };
      emit(game, s, "hit", ctx);
      if (basic) emit(game, s, "basic", ctx);
    },
    crit(game, enemy, damage) { const s = state(game); if (s && damage > 0) emit(game, s, "crit", { enemy, damage }); },
    cast(game, weapon) { const s = state(game); if (s && weapon?.id !== game.basicAttack) emit(game, s, "cast", { weapon }); },
    dodge(game) { const s = state(game); if (s) emit(game, s, "dodge", {}); },
    // 隊友打死的怪由隊友自己觸發，這裡不算，否則同一隻怪會觸發兩次。
    kill(game, enemy) { const s = state(game); if (s && !enemy.netKill && !enemy.trap) emit(game, s, "kill", { enemy }); },
    hurt(game, damage, attacker) {
      const s = state(game);
      if (!s || !(damage > 0)) return damage;
      const enemy = attacker?.def ? attacker : null;
      s.unhurt = 0;
      if (s.ward) {
        const { rule, act } = s.ward;
        s.ward = null;
        s.fx?.ring(game, game.player.x, game.player.y, 60, 0xffe08a, 400);
        later(s, game, .05, () => deal(game, s, rule, enemy ?? aim(game, { at: "near" }, {}), amountOf(game, s, rule, act, {})));
        emit(game, s, "hurt", { enemy, damage });
        return 0;
      }
      let sum = conditional(game, s, "taken", enemy) + buffSum(game, s, "taken");
      for (const { part } of s.cond) if (part.if === "bigHit" && damage >= game.stats.maxHp * part.hp) sum += part.taken;
      damage = Math.max(1, Math.round(damage * (1 + clamp(sum, -TAKEN_CAP, TAKEN_CAP))));
      for (const rule of s.on.store ?? []) {
        const { absorb, cap } = rule.part.on;
        s.n[rule.key] = (s.n[rule.key] ?? 0) + damage * absorb;
        if (s.n[rule.key] >= cap * game.stats.maxHp) { s.n[rule.key] = 0; fire(game, s, rule, { enemy }); }
      }
      const shield = s.shield;
      if (shield?.until > game.time) {
        const taken = Math.min(shield.left, damage);
        shield.left -= taken; damage -= taken;
        if (shield.left <= 0) { s.shield = null; if (shield.act.then) run(game, s, shield.rule, shield.act.then, { enemy }); }
        if (damage <= 0) { emit(game, s, "hurt", { enemy, damage: taken }); return 0; }
        damage = Math.max(1, Math.round(damage));
      }
      if (game.hp - damage <= 0) {
        if (s.guardUntil > game.time) return Math.max(0, game.hp - 1);
        // 所有「保留 1 HP」的能力共用鎖定時間，不能接力變成不死。
        const save = !(s.fatalLock > game.time) && (s.on.fatal ?? []).find(rule => !cooling(game, s, rule));
        if (save) {
          s.fatalLock = game.time + FATAL_LOCK;
          s.fx?.ring(game, game.player.x, game.player.y, 110, 0xffffff, 700);
          fire(game, s, save, { enemy });
          return Math.max(0, game.hp - 1);
        }
        return damage;
      }
      emit(game, s, "hurt", { enemy, damage });
      return damage;
    },
    tick(game, dt, fx) {
      const s = state(game);
      if (!s) return;
      s.fx = fx;
      const p = game.player;
      if (p.dead) return;
      const moved = s.last ? Math.hypot(p.x - s.last.x, p.y - s.last.y) : 0;
      s.last = { x: p.x, y: p.y };
      if (moved > .2) { s.moving += dt; s.still = 0; } else { s.still += dt; s.moving = 0; }
      s.unhurt += dt;
      if (moved < 200) s.steps += moved;
      for (const rule of s.timed) {
        const on = rule.part.on, key = rule.key;
        switch (on.e) {
          case "start": if (!s.started) fire(game, s, rule, {}); break;
          case "tick":
            s.next[key] ??= game.time + on.every;
            if (game.time >= s.next[key]) { s.next[key] = game.time + on.every * (s.clockUntil > game.time && !rule.members ? .5 : 1); fire(game, s, rule, {}); }
            break;
          case "low": if (game.hp < game.stats.maxHp * on.hp && !cooling(game, s, rule)) fire(game, s, rule, {}); break;
          case "still": if (s.still >= on.secs && !cooling(game, s, rule)) fire(game, s, rule, {}); break;
          case "move": if (s.moving >= on.secs && !s.strikeNext && !cooling(game, s, rule)) { s.moving = 0; fire(game, s, rule, {}); } break;
          case "unhurt": if (s.unhurt >= on.secs && !s.strikeNext && !cooling(game, s, rule)) { s.unhurt = 0; fire(game, s, rule, {}); } break;
          case "step": {
            const past = s.n[key] ?? 0;
            if (s.steps - past >= on.dist) { s.n[key] = s.steps; fire(game, s, rule, {}); }
            break;
          }
        }
      }
      s.started = true;
      if (s.queue.length) {
        const due = s.queue.filter(job => job.at <= game.time);
        if (due.length) { s.queue = s.queue.filter(job => job.at > game.time); for (const job of due) job.run(); }
      }
      if (s.pets.length) tickPets(game, s, dt);
      if (s.zones.length) tickZones(game, s);
      for (const offer of s.offers) if (offer.until > game.time && distance(offer, p) <= offer.act.r) { offer.until = 0; run(game, s, offer.rule, offer.act.then, {}); }
      if (s.offers.some(offer => offer.until <= game.time)) s.offers = s.offers.filter(offer => offer.until > game.time || (offer.view?.remove(), false));
      if (game.time >= s.flushAt) { s.flushAt = game.time + FLUSH; flush(game, s); }
      if (game.time >= s.regenAt) {
        s.regenAt = game.time + 1;
        const heal = buffSum(game, s, "regen") * game.stats.maxHp + buffSum(game, s, "regenFlat");
        if (heal > 0 && game.hp < game.stats.maxHp) game.healPlayer(heal);
      }
    },
    // 存進度：只存剩餘冷卻與計數；召喚物、區域與短暫增益不保存。
    capture(game) {
      const s = state(game);
      if (!s) return {};
      const cd = {}, next = {}, n = {};
      for (const [key, at] of Object.entries(s.cd)) if (at > game.time) cd[key] = at - game.time;
      for (const [key, at] of Object.entries(s.next)) if (at > game.time) next[key] = at - game.time;
      for (const rule of s.active.rules) if (s.n[rule.key] > 0 && rule.part.on?.e !== "step") n[rule.key] = s.n[rule.key];
      return { contentSetState: { cd, next, n, ...s.fatalLock > game.time ? { lock: s.fatalLock - game.time } : {} } };
    },
    restore(game, saved) {
      const s = state(game);
      if (!s) return;
      s.started = true; // 續玩不再觸發「每場開始時」
      if (!saved) return;
      for (const { key, part } of s.active.rules) {
        const left = saved.cd?.[key], wait = saved.next?.[key], count = saved.n?.[key];
        if (Number.isFinite(left) && left > 0 && part.on?.cd) s.cd[key] = game.time + Math.min(left, part.on.cd);
        if (Number.isFinite(wait) && wait > 0 && part.on?.every) s.next[key] = game.time + Math.min(wait, part.on.every);
        if (Number.isFinite(count) && count > 0) s.n[key] = count;
      }
      if (Number.isFinite(saved.lock) && saved.lock > 0) s.fatalLock = game.time + Math.min(saved.lock, FATAL_LOCK);
    },
    cardHtml(id) {
      const rule = data.specials[id];
      return rule ? `<div class="content-special"><b>${rule.name}</b>${partsText(rule.parts).map(text => `<span>${text}</span>`).join("")}</div>` : "";
    },
    // equipped 是身上全部的裝備與卡片。只列出和這件裝備（或它插的卡）有關的套裝。
    itemHtml(item, character, equipped) {
      const own = new Set([item.item, ...item.cards]);
      const worn = resolve(data, equipped)?.sets ?? [];
      const html = [];
      for (const set of data.sets) {
        const pieces = set.pairs ?? (set.groups ? set.groups.map(g => [...g.a, ...g.b]) : set.pieces);
        if (!pieces.some(options => options.some(id => (set.kind === "gear" ? id === item.item : item.cards.includes(id)) && own.has(id)))) continue;
        const entry = worn.find(row => row.set === set), count = entry?.count ?? 0;
        const live = new Set(entry?.tiers ?? tiersOf(set, 0, new Set()));
        const total = set.groups ? 2 : pieces.length;
        html.push(`<div class="content-set"><b>${set.name}</b> <span class="content-set-count">${count}/${total}</span>${fromAlbum(set) ? "<div>MVP 卡只能裝一張，其餘放在卡冊也算</div>" : ""}${set.tiers.map(tier =>
          `<div class="${live.has(tier) ? "on" : "off"}"><i>${tier.n} ${set.pairs ? "對" : "件"}</i> ${partsText(tier.parts).join("；")}</div>`).join("")}</div>`);
      }
      return html.join("");
    },
    partText,
    overview: (worn, bag, known) => overview(data.sets, worn, bag, known),
    overviewHtml, liveSets,
  };

  function flush(game, s) {
    const pending = s.pending;
    s.pending = new Map();
    for (const [enemy, list] of pending) for (const [rule, amount] of list) deal(game, s, rule, enemy, amount);
    s.echoes = s.echoes.filter(echo => echo.until > game.time);
    const bonus = 1 + (game.stats.dotDmg ?? 0);
    for (const [enemy, own] of s.dots) {
      for (const [key, dot] of own) {
        deal(game, s, dot.rule, enemy, dot.dps * dot.stacks * FLUSH * bonus);
        if (dot.until <= game.time) own.delete(key);
      }
      if (!own.size || !alive(game, enemy)) s.dots.delete(enemy);
    }
  }
  function tickPets(game, s, dt) {
    const p = game.player;
    for (const pet of s.pets) {
      const { act, rule } = pet, turret = act.kind === "turret";
      const target = nearest(near(game, p.x, p.y, act.len), pet);
      const goal = turret || !target ? { x: p.x + 45, y: p.y - 25 } : target;
      const gap = distance(pet, goal), step = Math.min(gap, 300 * dt);
      if (gap > 24) { pet.x += (goal.x - pet.x) / gap * step; pet.y += (goal.y - pet.y) / gap * step; }
      pet.view?.move(pet.x, pet.y);
      const over = pet.until <= game.time;
      if (target && (turret || distance(pet, target) < 60 + (target.def.radius ?? 0)) && (game.time >= pet.next || (over && act.boom))) {
        pet.next = game.time + act.every;
        const amount = amountOf(game, s, rule, act, {});
        if (over && act.boom) { s.fx?.ring(game, pet.x, pet.y, act.boom, 0xffa24a, 320); for (const e of near(game, pet.x, pet.y, act.boom)) deal(game, s, rule, e, amount * 1.5); }
        else if (act.r) for (const e of near(game, target.x, target.y, act.r).slice(0, 5)) deal(game, s, rule, e, amount);
        else deal(game, s, rule, target, amount);
      }
      if (over) pet.view?.remove();
    }
    s.pets = s.pets.filter(pet => pet.until > game.time);
  }
  function tickZones(game, s) {
    for (const zone of s.zones) {
      if (game.time < zone.next) continue;
      const { act, rule } = zone;
      zone.next = game.time + act.every;
      if (act.follow) { zone.x = game.player.x; zone.y = game.player.y; }
      s.fx?.ring(game, zone.x, zone.y, act.r, act.slow ? 0xd8c07a : 0xff7a3a, act.every * 1000);
      const amount = amountOf(game, s, rule, act, {});
      for (const enemy of near(game, zone.x, zone.y, act.r)) { afflict(game, enemy, act); deal(game, s, rule, enemy, amount); }
    }
    s.zones = s.zones.filter(zone => zone.until > game.time);
  }
  return engine;
}
