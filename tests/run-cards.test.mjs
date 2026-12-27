// 戰場卡：哪幾級挑卡、數值自動成長、抽卡與放逐、每張卡的效果、存讀檔。
import { strict as assert } from "node:assert";
import { test } from "node:test";
import * as C from "../ro-survivors-frontend-2026-12-02/extensions/content/run-cards.js";
import { autoCards, runStart } from "../ro-survivors-frontend-2026-12-02/extensions/content/run-skills.js";
import { installRules } from "../ro-survivors-frontend-2026-12-02/extensions/content/jobs/rules.js";

const fired = [], def = (id, type) => ({ name: id, icon: id, type, create: () => ({ id, level: 1, mirrorMult: 1, isCasting: () => false, aim: () => ({ kind: "self" }), fireBoosted: (_, __, power) => fired.push([id, power]) }) });
const skills = { a: def("a", "nova"), b: def("b", "melee"), ward: def("ward", "buff"), atk: def("atk", "melee") };
for (const id of ["asura_strike", "abracadabra", "chain_combo", "auto_counter", "demonstration", "fury", "provoke", "crazy_uproar", "sonic_blow", "endure", "back_stab", "napalm", "heal", "safety_wall", "kaizel"]) skills[id] = { name: id, icon: id };
const L = { damageMult: [], hit: [], cast: [], kill: [], tick: [], hurt: [] };
installRules(L, { skills, basic: id => id === "atk", random: () => 0 });
C.installRunCards(L, { skills, text: (en, zh) => zh, icon: id => id });

function make(extra = {}) {
  const later = [], game = { loadout: { lit: ["ward", "a", "b"] }, level: 1, pendingLevelUps: 0, banished: new Set(), focused: new Set(), time: 100, hp: 100, stats: { maxHp: 100, ext: {} }, player: { x: 0, y: 0 }, enemies: [], buffs: new Map(), hitElem: new Map(), grown: [], healed: 0, weapons: ["atk", "ward", "a", "b"].map(id => ({ id, level: 3, rank: 1 })),
    upgradeChoices: () => [{ id: "a", rarity: 0 }, { id: "b", rarity: 2 }], takeChoice: list => list.splice(0, 1)[0], applyCard: card => C.isRunCard(card) ? C.takeRunCard(game, card) : game.grown.push(card.id),
    recomputeStats() { game.stats = { maxHp: 100, ext: {} }; C.applyRunCards(game, game.stats); }, schedule: (_, fn) => later.push(fn), flush() { while (later.length) later.shift()(); },
    enemiesInRadius: () => game.enemies, nearestEnemy: () => game.enemies[0], vortexPull: () => { game.pulled = true; }, healPlayer: n => { game.healed += n; }, damageEnemy: (e, n) => { e.took = (e.took ?? 0) + n; e.hp -= n; }, ...extra };
  return game;
}
const take = (game, key, ranks = 1) => { for (let i = 0; i < ranks; i++) C.takeRunCard(game, { id: "battle:" + key }); };
const mult = (game, enemy, hit = {}) => L.damageMult.reduce((x, f) => x * f(game, enemy, hit), 1);
const kill = (game, enemy = { x: 0, y: 0, maxHp: 10, def: {} }) => { for (const f of L.kill) f(game, enemy); };
const hurt = (game, n) => L.hurt.reduce((d, f) => f(game, d), n);

test("一般等級自動強化，每 4 級才停下來挑卡", () => {
  const game = make({ level: 12, pendingLevelUps: 11 });
  C.growLevels(game, 11, () => 0);
  assert.equal(game.pendingLevelUps, 3); assert.deepEqual([3, 7, 11].map(C.isPick), [true, true, true]); // 2～12 級
  assert.deepEqual(new Set(game.grown), new Set(["b"])); assert.equal(game.grown.length, 8);
  const plain = make({ loadout: { lit: null }, level: 5, pendingLevelUps: 4 }); C.growLevels(plain, 4); assert.equal(plain.pendingLevelUps, 4);
  for (const mode of ["pvp", "guildWar", "endless", "wbRun", "raid", "isStory", "isSkillTest"]) assert.equal(C.usesRunCards(make({ [mode]: {} })), false, mode);
});
test("抽三張不重複、滿階與放逐的不再出現、可以換一張", () => {
  const game = make(), hand = C.rollRunCards(game); assert.equal(new Set(hand.map(c => c.id)).size, 3); assert.ok(hand.every(c => C.isRunCard(c) && c.rank === 1));
  const all = C.rollRunCards(game, 99).map(c => c.id); assert.ok(all.includes("battle:surge/a") && all.includes("battle:link/ward") && !all.includes("battle:link/a") && !all.includes("battle:surge/ward"));
  assert.ok(!hand.some(c => c.id === C.spareRunCard(game, hand).id));
  take(game, "tally", 5); assert.equal(C.runCardRanks(game).get("tally"), C.MAX_RANK); game.banished.add("battle:ward");
  const left = C.rollRunCards(game, 99).map(c => c.id); assert.ok(!left.includes("battle:tally") && !left.includes("battle:ward")); assert.equal(left.length, all.length - 2);
  for (const id of all) for (const rank of [1, 2, 3]) { const v = C.runCardView(game, { id, rank }); assert.ok(v.icon && v.name && v.lines[0] && !/undefined|NaN|\[object/.test(JSON.stringify(v)), id); }
});
test("規則卡：累積擊倒、連攜、暴走、反擊、隨機詠唱、連鎖", () => {
  const game = make(); take(game, "tally", 3); const [rule] = game.stats.ext.rules;
  for (let i = 0; i < 20; i++) kill(game); take(game, "slayer"); assert.equal(game.stats.ext.rules[0], rule, "拿別張卡不會重新計數");
  fired.length = 0; for (let i = 0; i < 9; i++) kill(game); game.flush(); assert.equal(fired.length, 0); kill(game); game.flush(); assert.deepEqual(fired, [["a", 1.5]]);
  const cast = (g, id) => { fired.length = 0; for (const f of L.cast) f(g, g.weapons.find(w => w.id === id)); g.flush(); return fired.map(x => x[0]); };
  const link = make(); take(link, "link/ward"); assert.deepEqual(cast(link, "ward"), ["a"]); assert.deepEqual(cast(link, "b"), []);
  const surge = make(); take(surge, "surge/b", 3); assert.deepEqual([cast(surge, "b"), cast(surge, "b"), cast(surge, "b")], [[], [], ["b"]]);
  const chain = make(); take(chain, "chain"); assert.deepEqual(cast(chain, "a"), ["b"]); assert.deepEqual(cast(chain, "ward"), []); assert.deepEqual(cast(chain, "atk"), []);
  const wild = make(); take(wild, "roulette"); fired.length = 0; for (const f of L.tick) f(wild, .1); for (const f of L.tick) f(wild, .1); wild.flush(); assert.equal(fired.length, 1);
  const back = make(); take(back, "counter"); fired.length = 0; hurt(back, 5); hurt(back, 5); back.flush(); assert.deepEqual(fired, [["a", .8]]);
});
test("增傷卡：越戰越勇有上限、弒王、狂熱、先手、背水", () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`), worn = { hp: 5, maxHp: 10, def: {} };
  const snow = make(); take(snow, "snowball"); near(mult(snow, worn), 1); for (let i = 0; i < 100; i++) kill(snow); near(mult(snow, worn), 1.08); for (let i = 0; i < 900; i++) kill(snow); near(mult(snow, worn), 1.24); near(mult(snow, worn, { final: true }), 1);
  const king = make(); take(king, "slayer"); kill(king, { x: 0, y: 0, maxHp: 1, def: { boss: true } }); near(mult(king, worn), 1.08);
  const mad = make(); take(mad, "frenzy"); for (let i = 0; i < 8; i++) kill(mad); near(mult(mad, worn), 1.15); mad.time += 6; near(mult(mad, worn), 1);
  const first = make(); take(first, "opener"); near(mult(first, { hp: 10, maxHp: 10 }), 1.5); near(mult(first, worn), 1);
  const rage = make(); take(rage, "rage"); near(mult(rage, worn), 1); rage.hp = 40; near(mult(rage, worn), 1.3);
});
test("斬殺、屍爆、聚怪、收割、守護、致命保留；換成對戰就全部停用", () => {
  const mob = (hp, boss) => ({ x: 1, y: 1, hp, maxHp: 100, def: { boss } }), hit = (g, e, h = {}) => { for (const f of L.hit) f(g, e, 1, h); g.flush(); };
  const g = make(); take(g, "execute"); const weak = mob(5), strong = mob(50), boss = mob(5, true); hit(g, weak); hit(g, strong); hit(g, boss); assert.deepEqual([weak.hp <= 0, strong.took, boss.took], [true, undefined, undefined]);
  const b = make(); take(b, "blast"); const around = mob(90); b.enemies = [around]; kill(b, mob(0)); kill(b, mob(0)); b.flush(); assert.equal(around.took, 10);
  const pull = make(); take(pull, "gravity"); for (const f of L.tick) f(pull, .1); assert.ok(!pull.pulled); pull.enemies = [1, 2, 3, 4].map(() => mob(9)); for (const f of L.tick) f(pull, .1); assert.ok(pull.pulled);
  const h = make(); take(h, "harvest"); for (let i = 0; i < 30; i++) kill(h); assert.equal(h.healed, 3);
  const w = make(); take(w, "ward"); assert.deepEqual([hurt(w, 9), hurt(w, 9)], [0, 9]); w.time += 26; assert.equal(hurt(w, 9), 0);
  const s = make(); take(s, "guts"); s.hp = 5; assert.equal(hurt(s, 9), 0); assert.equal(s.hp, 30); assert.equal(hurt(s, 50), 50);
  w.pvp = {}; w.time += 99; assert.equal(hurt(w, 9), 9);
});
test("存讀檔接著算；壞資料不影響；自動挑卡另外記", () => {
  const game = make(); assert.deepEqual(C.captureRunCards(game), {}); take(game, "tally", 2); take(game, "link/b"); kill(game);
  const saved = JSON.parse(JSON.stringify(C.captureRunCards(game).battleCards)), next = make(); C.restoreRunCards(next, saved);
  assert.deepEqual(C.captureRunCards(next).battleCards, saved); assert.equal(next.stats.ext.rules.length, 2); assert.match(C.runCardTip(next), /殺意累積 II/); assert.match(C.runCardSlot(next), />3</);
  for (const bad of [null, 5, { ranks: { nope: 2, tally: "x", "link/a": 1 }, kills: -3 }]) { const g = make(); C.restoreRunCards(g, bad); assert.equal(C.runCardRanks(g).size, 0); }
  const plan = { chosen: [], equipped: ["a"], lit: ["a"] }; assert.equal(runStart({ runAuto: true }, plan).auto, false); assert.equal(runStart({ cardAuto: true }, plan).auto, true); assert.equal(autoCards({}), true);
});
