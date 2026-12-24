import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { CARD_SPECIALS, SETS } from "../ro-survivors-frontend-2026-12-02/extensions/content/data/sets-rules.js";
import { createEngine } from "../ro-survivors-frontend-2026-12-02/extensions/content/sets/engine.js";
import { resolve } from "../ro-survivors-frontend-2026-12-02/extensions/content/sets/resolve.js";
import { partsText } from "../ro-survivors-frontend-2026-12-02/extensions/content/sets/describe.js";

const data = { specials: CARD_SPECIALS, sets: SETS };
const wear = (...cards) => [{ item: 1, cards }];
const gear = (...items) => items.map(item => ({ item, cards: [] }));

const stats = () => ({ atk: 100, matk: 40, maxHp: 1000, maxHpPct: 0, armor: 5, critChance: .1, critMult: 1.5, flee: 0, haste: 0, speedMult: 1, doubleChance: 0, pierceChance: 0, areaMult: 1,
  dotDmg: 0, damageMult: 1, bossEliteMult: 1, expMult: 1, damageReduction: 0, lifesteal: 0, regen: 2, discovery: 0, str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1, ext: {} });
let nid = 0;
const mob = (x, y = 0, extra = {}) => ({ id: ++nid, x, y, hp: 1e6, maxHp: 1e6, dead: false, removed: false, def: { id: "poring", radius: 12, boss: extra.boss, undead: extra.undead }, elite: !!extra.elite, burnUntil: 0, freezeUntil: 0, stunUntil: 0, sleepUntil: 0, hiddenUntil: 0 });

// 遊戲物件的最小替身：只有規則會用到的介面。
function battle(equipped, { random = () => 0, enemies = [mob(60), mob(90, 10), mob(110, -10)], ...extra } = {}) {
  const engine = createEngine(data, { random });
  const game = { time: 0, hp: 1000, stats: stats(), player: { x: 0, y: 0, dead: false }, enemies, basicAttack: "slash", exp: 0, expNext: 10, coop: null,
    weapons: [{ id: "slash", timer: .2, isCasting: () => false }, { id: "bash", timer: 9, isCasting: () => false }],
    loadout: { contentActive: engine.resolve(equipped) }, buffs: {}, hits: [], healed: 0, stolen: 0, statuses: [], levels: 0,
    enemiesInRadius(x, y, r) { return this.enemies.filter(e => !e.dead && Math.hypot(e.x - x, e.y - y) <= r + e.def.radius); },
    cardCounterDamage(enemy, amount, id) { assert.ok(Number.isInteger(amount) && amount > 0, `傷害不是正整數：${amount}`); this.hits.push({ enemy, amount, id, time: this.time }); enemy.hp -= amount; if (enemy.hp <= 0 && !enemy.dead) { enemy.dead = true; engine.kill(this, enemy); } },
    healPlayer(v) { assert.ok(v > 0); this.healed += v; this.hp = Math.min(this.stats.maxHp, this.hp + v); },
    stealLife(v) { this.stolen += v; }, buffValue(k) { return this.buffs[k] ?? 0; }, addBuff(k, v) { this.buffs[k] = v; },
    applyStatus(enemy, status) { this.statuses.push(status); }, gainExp() { this.levels++; }, ...extra };
  engine.applyStats(game.stats, game.loadout.contentActive ?? { rules: [] });
  const api = {
    engine, game, state: () => engine.state(game),
    fired(card) { return Object.entries(engine.state(game)?.fired ?? {}).filter(([key]) => key.startsWith(`c${card}.`)).reduce((n, [, v]) => n + v, 0); },
    step(seconds, dx = 0) { for (let t = 0; t < seconds; t += .05) { game.time += .05; game.player.x += dx * .05; for (const w of game.weapons) w.timer -= .05; engine.tick(game, .05); } },
    strike(enemy = game.enemies.find(e => !e.dead), { crit = false, damage = 100 } = {}) {
      const dealt = Math.round(damage * engine.damageMult(game, enemy, { src: "slash" }));
      enemy.hp -= dealt;
      if (crit) engine.crit(game, enemy, dealt, { src: "slash" });
      engine.hit(game, enemy, dealt, { src: "slash" });
      if (enemy.hp <= 0 && !enemy.dead) { enemy.dead = true; engine.kill(game, enemy); }
      return dealt;
    },
    take(damage, attacker = game.enemies.find(e => !e.dead)) { const left = engine.hurt(game, damage, attacker); game.hp -= left; return left; },
    cast() { game.weapons[1].timer = 9; engine.cast(game, game.weapons[1]); },
  };
  return api;
}

const numbers = value => typeof value === "number" ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(numbers) : [];
const actsOf = part => (part.do ?? []).flatMap(act => [act, ...(act.then ?? []), ...(act.of?.flat() ?? [])]);

test("規則資料齊全：135 張特殊卡、56 組套裝，數值與文字都合法", () => {
  assert.equal(Object.keys(CARD_SPECIALS).length, 135);
  assert.equal(SETS.filter(s => s.kind === "card").length, 32);
  assert.equal(SETS.filter(s => s.kind === "gear").length, 24);
  assert.equal(new Set(SETS.map(s => s.id)).size, SETS.length);
  const every = [...Object.values(CARD_SPECIALS).map(c => c.parts), ...SETS.flatMap(s => s.tiers.map(t => t.parts))];
  for (const parts of every) {
    assert.ok(parts.length);
    assert.ok(numbers(parts).every(Number.isFinite));
    for (const text of partsText(parts)) assert.ok(text && !/undefined|NaN|null|\[object/.test(text), text);
  }
});

test("強度在既有特殊卡的範圍內", () => {
  for (const [id, { parts }] of Object.entries(CARD_SPECIALS)) for (const part of parts) {
    const label = `${id} ${JSON.stringify(part)}`;
    if (part.if && part.if !== "reap") assert.ok(!part.dmg || part.max || part.dmg <= .3, label);
    if (part.max && part.dmg) assert.ok(part.max <= .3, label);
    for (const act of actsOf(part)) {
      if (act.p) assert.ok(act.p > 0 && act.p <= 10, label);
      if (act.pct) assert.ok(act.pct <= 1, label);
      if (act.dmg) assert.ok(act.dmg * (act.max ?? 1) <= .3 + 1e-9, label);
      if (act.taken) assert.ok(act.taken >= -.35, label);
      if (act.a === "shield") assert.ok(act.v <= .2, label);
      // 3 倍以上的範圍傷害一定有間隔，不會每次命中都打。
      if (act.p >= 2 && ["blast", "line", "cone", "chain"].includes(act.a) && part.on.e !== "fatal") assert.ok((part.on.cd ?? part.on.every ?? 0) >= act.p / .75 - .5, label);
    }
  }
});

test("引用的卡片與裝備 ID 都在 wiki 資料裡", { skip: !process.env.HANS_DATA && "沒有設定 HANS_DATA" }, () => {
  const catalog = JSON.parse(readFileSync(path.join(process.env.HANS_DATA, "catalog.json"), "utf8"));
  const cards = new Set(catalog.cards.map(c => c.id)), items = new Set((catalog.gear ?? catalog.equipment ?? catalog.items).map(i => i.id));
  const alias = JSON.parse(readFileSync(new URL("../ro-survivors-frontend-2026-12-02/extensions/content/data/aliases-sets.json", import.meta.url), "utf8")).gear;
  for (const id of Object.keys(CARD_SPECIALS)) assert.ok(cards.has(Number(id)), `卡片 ${id}`);
  for (const set of SETS) {
    const ids = (set.pairs ?? set.pieces ?? set.groups.map(g => [...g.a, ...g.b])).flat();
    for (const id of ids) assert.ok((set.kind === "card" ? cards : items).has(id) || Object.values(alias).includes(id), `${set.name} ${id}`);
  }
});

test("沒有對應物品時規則不生效，也不出錯", () => {
  assert.equal(resolve(data, []), null);
  assert.equal(resolve(data, wear(4002, 999999)), null);
  assert.equal(resolve(data, wear(null)), null);
  const b = battle([]);
  b.strike(); b.take(10); b.step(1); b.cast(); b.engine.dodge(b.game);
  assert.equal(b.game.hits.length, 0);
});

// 每張特殊卡：製造出它的觸發條件，確認真的產生效果。
function exercise(b) {
  const { game, engine } = b;
  const before = game.hp;
  for (let round = 0; round < 60; round++) {
    const target = game.enemies.find(e => !e.dead) ?? game.enemies[game.enemies.push(mob(60)) - 1];
    b.strike(target, { crit: true });
    if (round % 3 === 0) { game.hp = 1000; b.take(40); }
    if (round % 4 === 0) engine.dodge(game);
    b.cast();
    // 有些能力要連續移動、站定或一陣子沒受傷，所以穿插較長的時段。
    b.step(round % 8 === 7 ? 3 : 1, round % 16 === 7 || round % 2 === 0 ? 90 : 0);
    { const victim = mob(game.player.x + 70, 0, { elite: round % 5 === 0 }); game.enemies.push(victim); victim.hp = 10; b.strike(victim); }
    for (const enemy of game.enemies) { enemy.x = game.player.x + 60; enemy.y = 5; }
  }
  game.hp = 100; b.step(.2); b.strike(); b.take(5);
  game.hp = 50; b.take(400);
  b.step(4);
  return before;
}
test("每張特殊卡都有實際行為：觸發後造成傷害、改變數值或狀態", () => {
  const base = battle([]);
  for (const [id, { name, parts }] of Object.entries(CARD_SPECIALS)) {
    const b = battle(wear(Number(id)), { enemies: [mob(60, 0, { boss: "mvp", undead: true }), mob(80), mob(100)] });
    b.game.enemies[0].burnUntil = 1e9;
    let multiplied = false, reduced = false;
    const { damageMult, hurt } = b.engine;
    b.engine.damageMult = (...a) => { const v = damageMult(...a); if (v !== 1) multiplied = true; return v; };
    b.engine.hurt = (g, d, e) => { const v = hurt(g, d, e); if (v !== d) reduced = true; return v; };
    exercise(b);
    const s = b.state();
    for (const [at, part] of parts.entries()) {
      const label = `${id} ${name} #${at} ${JSON.stringify(part)}`;
      if (part.stat) { const plain = JSON.stringify(base.game.stats); assert.notEqual(JSON.stringify(b.game.stats), plain, label); continue; }
      if (part.if) { assert.ok(part.dmg ? multiplied : reduced, label); continue; }
      if (part.echo) { assert.ok(s.dealt[`c${id}.${at}`] > 0, label); continue; }
      if (part.exec) {
        const weak = mob(60); weak.maxHp = 1e6; weak.hp = 5e4; b.game.enemies.unshift(weak); b.strike(weak); b.step(.2);
        assert.ok(weak.dead, label); continue;
      }
      assert.ok(s.fired[`c${id}.${at}`] > 0, `沒有觸發：${label}`);
      if (actsOf(part).some(act => act.p || act.pct || act.hp || act.a === "echo" || act.a === "tether" || act.a === "reflect") && !part.do.some(act => act.a === "pick"))
        assert.ok(s.dealt[`c${id}.${at}`] > 0, `沒有造成傷害：${label}`);
    }
  }
});

const ownedFor = (set, n) => (set.pairs ? set.pairs.slice(0, n).flat() : set.groups ? [set.groups[0].a[0], set.groups[0].b[0]].slice(0, n) : set.pieces.slice(0, n).map(options => options[0]));
test("每套套裝：差一件不生效，湊齊才生效；取代階段不疊加", () => {
  for (const set of SETS) for (const [index, tier] of set.tiers.entries()) {
    const put = n => { const ids = ownedFor(set, n); if (set.need?.[tier.n] && n >= tier.n && !ids.includes(set.need[tier.n])) ids[0] = set.need[tier.n]; return set.kind === "gear" ? gear(...ids) : wear(...ids); };
    const find = equipped => resolve(data, equipped)?.sets.find(row => row.set === set);
    assert.ok(find(put(tier.n)).tiers.includes(tier), `${set.name} ${tier.n}`);
    assert.ok(!find(put(tier.n - 1))?.tiers.includes(tier), `${set.name} ${tier.n - 1}`);
    if (tier.replaces) assert.ok(!find(put(tier.n)).tiers.includes(set.tiers[index - 1]));
  }
});

test("每套套裝套用後，數值、規則或成員卡的能力確實改變", () => {
  for (const set of SETS) {
    const n = set.tiers.at(-1).n, ids = ownedFor(set, set.pairs?.length ?? set.pieces?.length ?? 2);
    const equipped = set.kind === "gear" ? gear(...ids) : wear(...ids);
    const active = resolve(data, equipped);
    assert.ok(active.sets.find(row => row.set === set).tiers.some(t => t.n === n), set.name);
    const b = battle(equipped, { enemies: [mob(60, 0, { boss: "mvp" }), mob(80), mob(100)] });
    for (const tier of active.sets.find(row => row.set === set).tiers) for (const part of tier.parts) {
      if (part.stat) for (const key of Object.keys(part.stat)) { const field = { hpMult: "maxHpPct" }[key] ?? key; assert.notEqual(b.game.stats[field], stats()[field], `${set.name} ${key}`); }
      if (part.mod === "upgrade") assert.deepEqual(active.rules.filter(r => r.key.startsWith(`c${part.id}.`)).map(r => r.part), part.parts, set.name);
    }
    exercise(b);
    const s = b.state();
    for (const rule of s.active.rules.filter(r => r.members && r.part.on)) assert.ok(s.fired[rule.key] > 0 || rule.part.on.every >= 40 || rule.part.on.points, `${set.name} 沒有觸發 ${rule.key}`);
  }
});

test("長冷卻的套裝效果也會到點觸發", () => {
  for (const [id, seconds] of [["s2", 61], ["s3", 46], ["s6", 91]]) {
    const set = SETS.find(s => s.id === id), b = battle(wear(...set.pieces.map(p => p[0])));
    b.step(seconds);
    const rule = b.state().active.rules.find(r => r.members && r.part.on?.every >= 40);
    assert.ok(b.state().fired[rule.key] > 0, id);
  }
  const mad = SETS.find(s => s.id === "s8"), b = battle(wear(...mad.pieces.map(p => p[0])));
  for (let i = 0; i < 10; i++) { const elite = mob(60, 0, { elite: true }); elite.hp = 1; b.game.enemies.push(elite); b.strike(elite); }
  assert.ok(b.engine.damageMult(b.game, b.game.enemies[0]) >= 1.3);
  assert.ok(!b.state().active.rules.some(r => r.part.cost), "七件瘋●沒有代價");
});

test("同一張卡插兩張、原版加英雄版都只計一次", () => {
  assert.equal(resolve(data, [{ item: 1, cards: [4121] }, { item: 2, cards: [4121] }]).rules.length, CARD_SPECIALS[4121].parts.length);
  assert.deepEqual(resolve(data, wear(4121, 4976)).abilities, [4976]);
});

test("隊友打死的怪不會觸發自己的擊殺效果", () => {
  const b = battle(wear(4686));
  const elite = mob(60, 0, { elite: true });
  elite.netKill = true; b.engine.kill(b.game, elite);
  assert.equal(b.fired(4686), 0);
  elite.netKill = false; b.engine.kill(b.game, elite);
  assert.ok(b.fired(4686) > 0);
});

test("PvP 與公會戰只保留數值加成", () => {
  for (const mode of [{ pvp: true }, { guildWar: {} }]) {
    const b = battle(wear(4121, 4456), mode);
    for (let i = 0; i < 12; i++) b.strike();
    b.step(1);
    assert.equal(b.game.hits.length, 0);
    assert.equal(b.engine.damageMult(b.game, b.game.enemies[0]), 1);
  }
});

test("保留 1 HP 的能力共用鎖定時間", () => {
  const b = battle(wear(4197, 4996, 27308));
  b.game.hp = 10; b.take(500);
  assert.equal(b.game.hp, 1);
  b.game.hp = 10;
  assert.equal(b.engine.hurt(b.game, 500, null), 500);
  b.step(31); b.game.hp = 10; b.take(500);
  assert.equal(b.game.hp, 1);
});

test("4688 的代價是自然回復減半", () => {
  assert.equal(battle(wear(4688)).game.stats.regen, stats().regen / 2);
});

test("增傷與減傷疊加後有上限", () => {
  const b = battle(wear(4263, 4441, 4989, 4985, 4137, 4128, 4363, 4143), { enemies: [mob(400)] });
  b.game.hp = 10; b.game.enemies[0].hp = 1;
  assert.ok(b.engine.damageMult(b.game, b.game.enemies[0]) <= 1.6 + 1e-9);
});

test("存檔保留冷卻與計數；續玩不重複觸發開場效果", () => {
  const b = battle(wear(4988, 4197, 4121));
  b.step(.2);
  assert.equal(b.fired(4988), 1);
  for (let i = 0; i < 3; i++) b.strike();
  b.game.hp = 10; b.take(500);
  const saved = JSON.parse(JSON.stringify(b.engine.capture(b.game))).contentSetState;
  const c = battle(wear(4988, 4197, 4121));
  c.engine.restore(c.game, saved); c.step(.2);
  assert.equal(c.fired(4988), 0);
  c.game.hp = 10;
  assert.equal(c.engine.hurt(c.game, 500, null), 500, "致命保護還在冷卻");
  for (let i = 0; i < 3; i++) c.strike();
  assert.equal(c.fired(4121), 1);
  const old = battle(wear(4121)); old.engine.restore(old.game, undefined); old.strike();
});

test("說明視窗列出件數、生效階段與卡片能力", () => {
  const { engine } = battle([]);
  assert.match(engine.cardHtml(4121), /鑽地突刺/);
  assert.equal(engine.cardHtml(4002), "");
  const html = engine.itemHtml({ item: 2355, cards: [] }, null, gear(2355, 2420));
  assert.match(html, /天使套裝.*2\/4/);
  assert.equal((html.match(/class="on"/g) ?? []).length, 1);
  assert.equal((html.match(/class="off"/g) ?? []).length, 2);
});

test("轉換結果可重現", { skip: !(process.env.HANS_DATA && process.env.HANS_WIKI_JS && existsSync(process.env.HANS_WIKI_JS)) && "沒有 wiki 來源" }, async () => {
  const file = new URL("../ro-survivors-frontend-2026-12-02/extensions/content/data/sets-rules.js", import.meta.url), before = readFileSync(file, "utf8");
  await import("../scripts/wiki/sets.mjs");
  assert.equal(readFileSync(file, "utf8"), before);
});
