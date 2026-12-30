// 戰場卡：哪幾級挑卡、數值自動成長、抽卡、和配裝的搭配、每張卡的效果、存讀檔。
import { strict as assert } from "node:assert";
import { test } from "node:test";
import * as C from "../ro-survivors-frontend-2026-12-02/extensions/content/run-cards.js";
import * as J from "../ro-survivors-frontend-2026-12-02/extensions/content/run-jobs.js";
import { canBanishSkill, pickLevelCard } from "../ro-survivors-frontend-2026-12-02/extensions/content/run-skills.js";
import { STYLES, TAGS } from "../ro-survivors-frontend-2026-12-02/extensions/content/tree/styles.js";

const def = (id, type) => ({ name: id, icon: id, type, create: () => ({}) }), skills = { a: def("a", "nova"), b: def("b", "melee"), aura: def("aura", "buff") };
const icons = new Proxy(skills, { get: (all, id) => all[id] ?? (typeof id === "string" ? { name: id, icon: id } : undefined) });
const L = { damageMult: [], hit: [], cast: [], kill: [], tick: [], hurt: [] };
C.installRunCards(L, { skills: icons, text: (en, zh) => zh, icon: id => id });

const BLANK = { doubleChance: 0, damageMult: 0, castHaste: 0, haste: 0, areaMult: 1, stunChance: 0, dotDmg: 0, critChance: 0, critMult: 1.5, damageReduction: 0, maxHpPct: 0 };
function make({ stats = {}, ext = {}, ...extra } = {}) {
  const later = [], game = { loadout: { lit: ["aura", "a", "b"] }, level: 1, pendingLevelUps: 0, banished: new Set(), focused: new Set(), time: 100, hp: 80, stillTime: .1, player: { x: 0, y: 0 }, enemies: [], hitElem: new Map(), grown: [], healed: 0,
    upgradeChoices: () => [{ id: "a", rarity: 0 }, { id: "b", rarity: 2 }], takeChoice: list => list.splice(0, 1)[0], applyCard: card => C.isRunCard(card) ? C.takeRunCard(game, card) : game.grown.push(card.id),
    recomputeStats() { game.stats = { maxHp: 100, ...BLANK, ...stats, ext: { ...ext } }; C.applyRunCards(game, game.stats); }, schedule: (_, fn) => later.push(fn), flush() { while (later.length) later.shift()(); },
    hitElementMult: (_, id) => ({ weak: 1.5, tough: .5 })[id] ?? 1,
    enemiesInRadius: () => game.enemies, nearestEnemy: () => game.enemies[0], vortexPull: () => { game.pulled = true; }, healPlayer: n => { game.healed += n; }, damageEnemy: (e, n) => { e.took = (e.took ?? 0) + n; e.hp -= n; }, ...extra };
  game.recomputeStats();
  return game;
}
const take = (game, key, times = 1) => { for (let i = 0; i < times; i++) C.takeRunCard(game, { id: "battle:" + key }); return game; };
const mob = (more = {}) => ({ x: 200, y: 0, hp: 5, maxHp: 10, def: {}, ...more }), mult = (game, enemy = mob(), hit = { src: "a" }) => L.damageMult.reduce((x, f) => x * f(game, enemy, hit), 1);
const kill = (game, enemy = { x: 0, y: 0, maxHp: 10, def: {} }) => { for (const f of L.kill) f(game, enemy); }, hurt = (game, n) => L.hurt.reduce((d, f) => f(game, d), n), tick = (game, dt = .1) => { for (const f of L.tick) f(game, dt); };
const near = (a, b, why) => assert.ok(Math.abs(a - b) < 1e-9, `${why ?? ""} ${a} ≠ ${b}`), rank = (game, key) => C.runCardRanks(game).get(key);

test("一般等級自動強化，固定幾級停下來挑卡：前 16 級 6 次、主王前 10 次；一轉、二轉也一樣", () => {
  for (const lit of [["aura", "a", "b"], null]) {
    const game = make({ loadout: { lit }, weapons: [{ id: "a" }], level: 12, pendingLevelUps: 11 }); C.growLevels(game, 11, () => 0);
    assert.equal(game.pendingLevelUps, 5); assert.deepEqual(new Set(game.grown), new Set(["b"])); assert.equal(game.grown.length, 6); assert.equal(C.rollRunCards(game).length, 3);
  }
  const count = last => Array.from({ length: last }, (_, i) => i + 1).filter(C.isPick).length; assert.deepEqual([16, 32, 36, 60].map(count), [6, 10, 11, 14]); assert.equal(C.isPick(1), false);
  for (const mode of ["pvp", "guildWar", "endless", "wbRun", "raid", "isStory", "isSkillTest"]) { const g = make({ [mode]: {}, level: 5, pendingLevelUps: 4 }); C.growLevels(g, 4); take(g, "ward"); assert.deepEqual([g.pendingLevelUps, C.runCardRanks(g).size], [4, 0], mode); }
});
test("三張各給一種方向、不重複；滿階與放逐的不再出現；沒有一張綁在招式上", () => {
  const game = make(), hand = C.rollRunCards(game); assert.equal(new Set(hand.map(c => c.id)).size, 3); assert.deepEqual(hand.map(c => C.runCardView(game, c).sub), ["風格", "條件", "保命"]);
  const all = C.rollRunCards(game, 99).map(c => c.id); assert.equal(new Set(all).size, all.length); assert.ok(all.length >= 28); assert.ok(!all.some(id => /[/](a|b|aura)$/.test(id)));
  assert.ok(!hand.some(c => c.id === C.spareRunCard(game, hand).id));
  take(game, "still", 5); assert.equal(rank(game, "still"), C.MAX_RANK); game.banished.add("battle:ward");
  const left = C.rollRunCards(game, 99).map(c => c.id); assert.ok(!left.includes("battle:still") && !left.includes("battle:ward")); assert.equal(left.length, all.length - 2);
  for (const id of all) for (const rank of [1, 2, 3]) { const v = C.runCardView(make(), { id, rank }); assert.ok(v.icon && v.name && v.lines[0] && !/undefined|NaN|\[object/.test(JSON.stringify(v)), id); }
});
test("還沒解鎖的招先給兩張，學完才全是戰場卡；自動選卡學下一招；鎖著的不能放逐；存讀檔與續玩不會一次全學會", () => {
  const start = ["aura", "a", "b", "c", "d"], attack = id => id !== "aura", weapon = id => ({ id, rank: 1, rollUpgrade: () => ({}), applyUpgrade() { this.rank++; } });
  const make2 = () => { const g = make({ loadout: { lit: start }, basicAttack: "atk", weapons: [weapon("atk")], slots: [], skillDef: id => start.includes(id) }); g.addWeapon = id => { g.weapons.push(weapon(id)); g.slots.push(id); }; return g; };
  const g = make2(); assert.deepEqual(J.lockSkills(g, start, attack), ["a"]); assert.deepEqual(J.lockedSkills(g), ["b", "c", "d", "aura"]); g.addWeapon("a"); g.weapons[1].rank = 9;
  assert.ok(C.rollRunCards(g).every(c => !c.isNew), "還沒到學招的等級只給戰場卡"); g.level = 5; g.pendingLevelUps = 4; C.growLevels(g, 4); assert.equal(C.captureRunCards(g).battleCards.learn, 2);
  const hand = C.rollRunCards(g); assert.deepEqual(hand.map(c => c.isNew), [true, true, false]); assert.equal(pickLevelCard(hand, new Set(), () => .99).id, "b"); assert.equal(canBanishSkill(g, "b"), false);
  g.addWeapon("b"); J.learnSkill(g, "b"); C.usedLearn(g); assert.equal(g.weapons[2].rank, 9, "晚學的跟上其他招"); assert.deepEqual(J.lockedSkills(g), ["c", "d", "aura"]);
  const next = make2(); next.addWeapon("a"); next.addWeapon("b"); C.restoreRunCards(next, JSON.parse(JSON.stringify(C.captureRunCards(g).battleCards))); assert.deepEqual(J.lockedSkills(next), ["c", "d", "aura"]); assert.ok(C.rollRunCards(next)[0].isNew); take(next, "ward"); assert.ok(C.rollRunCards(next).every(c => !c.isNew), "一次機會只用一次"); J.resumeRun(next); assert.deepEqual(next.slots, ["a", "b"]);
  const old = make2(); old.addWeapon("a"); C.restoreRunCards(old, { ranks: { ward: 1 } }); J.resumeRun(old); assert.equal(old.slots.length, 5, "改版前的進度照舊帶齊");
  const early = make2(); J.lockSkills(early, start, attack); early.addWeapon("a"); C.restoreRunCards(early, undefined); J.resumeRun(early); assert.equal(early.slots.length, 5, "改版前剛開場就存的也帶齊");
  for (const id of ["c", "d", "aura"]) J.learnSkill(g, id); assert.ok(C.rollRunCards(g).every(c => !c.isNew)); assert.ok(!C.captureRunCards(g).battleCards?.locked);
  const mine = make2(); assert.deepEqual(J.lockSkills(mine, start, attack, ["d", "aura"]), ["d"], "玩家指定的先給"); assert.deepEqual(J.lockedSkills(mine), ["aura", "a", "b", "c"]);
  const gift = make2(); gift.addWeapon("b"); assert.deepEqual(J.lockSkills(gift, start, attack, ["c"]), ["c"], "天賦送了別招，指定的照給"); gift.addWeapon("c"); assert.deepEqual(J.lockSkills(gift, start, attack, ["b"]), []);
  const given = make2(); given.addWeapon("b"); assert.deepEqual(J.lockSkills(given, start, attack), [], "天賦已經送一招就不再多給"); assert.deepEqual(J.lockedSkills(given), ["a", "c", "d", "aura"]);
});
test("和配裝搭配：星盤、套卡、MVP 卡、最高素質、招式屬性；搭配的一次升 2 階，而且手上一定有", () => {
  const build = { ext: { arms: { crit: 7, double: 5, area: 2 }, cardTags: { sets: { dot: 6 }, mvp: ["dot"] } } }, game = make(build);
  assert.deepEqual(C.leaning(game).tags, ["dot", "crit"]);
  take(game, "style/dot"); take(game, "style/area"); take(game, "opener"); take(game, "guts"); assert.deepEqual(["style/dot", "style/area", "opener", "guts"].map(k => rank(game, k)), [2, 1, 2, 1]);
  assert.match(C.runCardView(make(build), { id: "battle:style/dot", rank: 2 }).lines.at(-1), /搭配你的持續傷害（套卡 6 張、MVP 卡），一次升 2 階/);
  const agi = make({ stats: { str: 20, agi: 90 } }); take(agi, "runner"); take(agi, "far"); assert.deepEqual([rank(agi, "runner"), rank(agi, "far")], [2, 1]); assert.match(C.runCardView(make({ stats: { agi: 90 } }), { id: "battle:runner", rank: 2 }).lines.at(-1), /AGI 最高/);
  const fire = make({ hitElem: new Map([["a", "fire"]]) }), plain = make({ hitElem: new Map([["a", "neutral"]]) }); take(fire, "element"); take(plain, "element"); assert.deepEqual([rank(fire, "element"), rank(plain, "element")], [2, 1]); assert.equal(rank(take(make({ stats: { str: 9 } }), "close"), "close"), 1, "素質太低不算");
  for (const tag of TAGS) { const g = make({ ext: { arms: { [tag]: 5 } } }); for (let i = 0; i < 20; i++) { g.takeChoice = list => list.splice(i * 7 % list.length, 1)[0]; assert.ok(C.rollRunCards(g).some(c => c.rarity === 3), tag); } }
});
test("風格卡給的就是星盤那條分支，會疊在原本的上面", () => {
  const game = make({ ext: { style: { critSplash: .2 } } }); take(game, "style/crit"); near(game.stats.ext.style.critSplash, .35); near(game.stats.critChance, .08);
  take(game, "style/crit"); near(game.stats.ext.style.critRush, STYLES.crit.b.fx.critRush); take(game, "style/crit"); near(game.stats.critMult, 2.1); game.recomputeStats(); near(game.stats.critMult, 2.1, "重算不會越疊越多");
});
test("條件卡：條件成立才有加成", () => {
  const cases = { opener: [.8, g => mult(g, mob({ hp: 10 })), g => mult(g)], rage: [.4, g => { g.hp = 40; return mult(g); }, g => { g.hp = 60; return mult(g); }], vigor: [.2, g => { g.hp = 95; return mult(g); }, g => { g.hp = 80; return mult(g); }],
    runner: [.22, g => { g.stillTime = 0; for (let i = 0; i < 11; i++) tick(g); return mult(g); }, g => { g.stillTime = .1; tick(g); return mult(g); }], still: [.3, g => { g.stillTime = 1.2; return mult(g); }, g => { g.stillTime = .5; return mult(g); }],
    close: [.25, g => mult(g, mob({ x: 90 })), g => mult(g)], far: [.25, g => mult(g, mob({ x: 300 })), g => mult(g)], revenge: [.3, g => { hurt(g, 5); return mult(g); }, g => { g.time += 5; return mult(g); }],
    brittle: [.25, g => mult(g, mob({ poisonUntil: 101 })), g => mult(g, mob({ poisonUntil: 99 }))], element: [.3, g => mult(g, mob({ def: { id: "weak" } })), g => mult(g)] };
  for (const [key, [v, on, off]] of Object.entries(cases)) { const g = take(make(), key); near(on(g), 1 + v, key); near(off(g), 1, key); }
  near(mult(take(make(), "element"), mob({ def: { id: "tough" } })), 1.15);
  const calm = take(make(), "flawless"); near(mult(calm), 1); calm.time += 9; near(mult(calm), 1.1); calm.time += 90; near(mult(calm), 1.25); hurt(calm, 3); near(mult(calm), 1);
  const snow = take(make(), "snowball"); for (let i = 0; i < 100; i++) kill(snow); near(mult(snow), 1.12); for (let i = 0; i < 900; i++) kill(snow); near(mult(snow), 1.36); near(mult(snow, mob(), { final: true }), 1);
  const king = take(make(), "slayer"); kill(king, { x: 0, y: 0, maxHp: 1, def: { boss: true } }); near(mult(king), 1.12);
  const mad = take(make(), "frenzy"); for (let i = 0; i < 8; i++) kill(mad); near(mult(mad), 1.25); mad.time += 6; near(mult(mad), 1);
});
test("斬殺、屍爆、聚怪、收割、守護、輕身、致命保留；換成對戰就全部停用", () => {
  const foe = (hp, boss) => ({ x: 1, y: 1, hp, maxHp: 100, def: { boss } }), hit = (g, e) => { for (const f of L.hit) f(g, e, 1, {}); g.flush(); };
  const g = take(make(), "execute"), weak = foe(5), strong = foe(50), boss = foe(5, true); hit(g, weak); hit(g, strong); hit(g, boss); assert.deepEqual([weak.hp <= 0, strong.took, boss.took], [true, undefined, undefined]);
  const b = take(make(), "blast"), around = foe(90); b.enemies = [around]; kill(b, foe(0)); kill(b, foe(0)); b.flush(); assert.equal(around.took, 15);
  const pull = take(make(), "gravity"); tick(pull); assert.ok(!pull.pulled); pull.enemies = [1, 2, 3, 4].map(() => foe(9)); tick(pull); assert.ok(pull.pulled);
  const h = take(make(), "harvest"); for (let i = 0; i < 30; i++) kill(h); assert.equal(h.healed, 5);
  const w = take(make(), "ward"); assert.deepEqual([hurt(w, 9), hurt(w, 9)], [0, 9]); w.time += 26; assert.equal(hurt(w, 9), 0);
  const e = take(make(), "evade"); assert.equal(hurt(e, 100), 100); e.stillTime = 0; tick(e); assert.equal(hurt(e, 20), 17);
  const s = take(make(), "guts"); s.hp = 5; assert.equal(hurt(s, 9), 0); assert.equal(s.hp, 40); assert.equal(hurt(s, 50), 50);
  w.pvp = {}; w.time += 99; assert.equal(hurt(w, 9), 9);
});
test("存讀檔接著算；改版前跟招式綁的卡換成重新挑；壞資料不影響", () => {
  const game = make(); assert.deepEqual(C.captureRunCards(game), {}); take(game, "still", 2); take(game, "style/crit"); kill(game);
  const saved = JSON.parse(JSON.stringify(C.captureRunCards(game).battleCards)), next = make(); C.restoreRunCards(next, saved);
  assert.deepEqual(C.captureRunCards(next).battleCards, saved); assert.ok(next.stats.ext.style.critSplash); assert.match(C.runCardTip(next), /穩如泰山 II/); assert.match(C.runCardSlot(next), />3</);
  const old = make({ pendingLevelUps: 2 }); C.restoreRunCards(old, { ranks: { tally: 2, "surge/a": 1, ward: 1 }, owed: 1 }); assert.equal(old.pendingLevelUps, 4); assert.equal(C.runCardRanks(old).size, 1);
  for (const bad of [null, 5, { ranks: { nope: 2, still: "x" }, kills: -3 }]) { const g = make(); C.restoreRunCards(g, bad); assert.deepEqual([C.runCardRanks(g).size, g.pendingLevelUps], [0, 0]); }
});
