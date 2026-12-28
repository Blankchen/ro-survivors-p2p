// 場內隨機事件：排程、五種事件的完成與錯過、魔氣、每場異象、契約、存讀檔、哪些模式沒有。
import { strict as assert } from "node:assert";
import { test } from "node:test";
import * as V from "../ro-survivors-frontend-2026-12-02/extensions/content/run-events.js";
import * as C from "../ro-survivors-frontend-2026-12-02/extensions/content/run-cards.js";

const text = (en, zh) => zh, L = () => ({ damageMult: [], hit: [], cast: [], kill: [], tick: [], hurt: [] }), E = L(), D = L();
let roll = null, seed = 7; const random = () => roll ?? (seed = seed * 16807 % 2147483647) / 2147483647;
V.installRunEvents(E, { text, random, gentle: game => game.easy === true });
C.installRunCards(D, { skills: new Proxy({}, { get: (_, id) => typeof id === "string" ? { name: id, icon: id, type: "nova", create() {} } : undefined }), text, icon: id => id, random });

function make(extra = {}) {
  const later = [], decals = [], game = { loadout: { lit: ["a"] }, weapons: [], state: "playing", time: 0, hp: 100, zeny: 0, pendingLevelUps: 0, mvpUntil: -1, lootUntil: -1, bosses: [], banished: new Set(), player: { x: 0, y: 0, dead: false }, enemies: [{ def: { id: "poring", speed: 1 } }], said: [], boxes: 0, opened: 0, stillTime: 0,
    events: { onAnnounce: t => game.said.push(t), onLoot() {} }, spawnable: () => true, zoneDecal: () => { const z = { setTint() {}, dispose() { z.gone = true; } }; decals.push(z); return z; }, world3d: { addBeam: () => ({}), removeBeam() { game.beamsOff = (game.beamsOff ?? 0) + 1; } },
    schedule: (t, fn) => later.push([game.time + t, fn]), chestCost: () => 30, dropPickup: kind => { if (kind === "chest") game.boxes++; }, healPlayer: n => { game.healed = (game.healed ?? 0) + n; }, hurtPlayer: n => { game.lost = (game.lost ?? 0) + n; }, vanishEnemy: e => { e.gone = true; }, takeChoice: list => list.splice(0, 1)[0],
    spawnElite: (id, x, y) => (game.elite = { def: { id }, x, y, hp: 10, maxHp: 10, damage: 1 }), spawnMinion: () => { game.minions = (game.minions ?? 0) + 1; return null; }, openLevelUp: () => { game.opened++; },
    recomputeStats() { game.stats = { maxHp: 100, damageMult: 0, haste: 0, zenyMult: 1, maxHpPct: 0, areaMult: 1, ext: {} }; C.applyRunCards(game, game.stats); V.applyRunEvents(game, game.stats); }, decals, ...extra };
  game.run = (seconds, dt = .1) => { for (let i = 0; i < seconds / dt - 1e-6; i++) { game.time += dt; for (const f of E.tick) f(game, dt); for (const row of later.splice(0)) row[0] <= game.time ? row[1]() : later.push(row); } };
  game.recomputeStats();
  return game;
}
const ready = (extra, omen = "gold") => { const g = make(extra); V.restoreRunEvents(g, { omen }); V.eventState(g).next = 1e9; return g; };
const stand = (g, i = 0) => Object.assign(g.player, { x: V.eventPoints(g)[i].x, y: V.eventPoints(g)[i].y });
const deal = (g, hit = {}) => E.damageMult.reduce((x, f) => x * f(g, {}, hit), 1), take = (g, from = {}) => E.hurt.reduce((d, f) => f(g, d, from), 100), near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);

test("一開場說明異象，約一分鐘內冒出第一件事，不會連續兩次一樣", () => {
  for (roll of [0, .3, .6, .99]) {
    const g = make(); g.run(5); assert.match(g.said[0], /本場異象/); assert.ok(!/undefined|NaN/.test(g.said[0])); const kinds = [];
    g.run(60); for (let i = 0; i < 500 && kinds.length < 4; i++) { const now = V.eventState(g).now; if (now && kinds.at(-1)?.now !== now) kinds.push({ now }); g.run(1); }
    assert.equal(kinds.length, 4); kinds.forEach((k, i) => i && assert.notEqual(k.now.kind, kinds[i - 1].now.kind));
  }
  roll = null;
});
test("祭壇：站一下就跳契約；守圈：離開圈子不算時間，守滿拿戰場卡", () => {
  const a = ready(); V.startEvent(a, "altar"); assert.equal(V.eventPoints(a).length, 1); a.run(5); assert.equal(a.pendingLevelUps, 0); stand(a); a.run(1.2); assert.equal(V.eventState(a).now, null); a.run(.2); assert.deepEqual([a.pendingLevelUps, a.opened], [1, 1]);
  const hand = C.rollRunCards(a); assert.equal(hand.length, 3); assert.ok(hand.every(C.isPactCard)); assert.ok(a.decals.every(z => z.gone));
  const h = ready(); V.startEvent(h, "hold"); stand(h); h.run(5); assert.ok(h.minions > 0); h.player.x += 999; h.run(3); assert.ok(V.eventState(h).now); assert.ok(V.eventView(h).progress > .5); h.player.x -= 999; h.run(3.3); assert.deepEqual([V.eventState(h).now, h.pendingLevelUps], [null, 1]);
});
test("星石撿齊四顆、打倒懸賞菁英：各兩個免費寶箱", () => {
  const s = ready(); V.startEvent(s, "shards"); for (let i = 4; i; i--) { assert.equal(V.eventPoints(s).length, i); stand(s); s.run(.1); } s.run(1); assert.deepEqual([s.boxes, s.zeny, V.eventState(s).done], [2, 60, 1]);
  const h = ready(); V.startEvent(h, "hunt"); assert.deepEqual([h.elite.maxHp, h.elite.speedMult], [60, 0]); h.run(3); h.elite.dead = true; h.run(1); assert.equal(h.boxes, 2);
  const order = L(); order.hurt.push(() => 0); V.installRunEvents(order, { text, random, gentle: game => game.easy === true }); assert.equal(order.hurt.length, 2); assert.equal(order.hurt[1](), 0, "加傷要排在免死之前");
  const empty = ready({ enemies: [] }); assert.equal(V.startEvent(empty, "hunt"), false);
});
test("錯過就多一層魔氣，最多六層；完成少一層；流星雨沒躲好不罰魔氣", () => {
  const g = ready(undefined, "meteors"); for (let i = 1; i <= 7; i++) { V.startEvent(g, "shards"); g.run(25); assert.equal(V.eventState(g).rage, Math.min(6, i)); V.eventState(g).next = 1e9; }
  near(take(g), 172); near(take(g, null), 100); near(deal(g), .64); near(deal(g, { final: true }), 1); assert.match(V.eventView(g).miasma, /魔氣 6/); assert.match(V.omenLine(g), /怪物傷害 \+72%/);
  V.startEvent(g, "altar"); stand(g); g.run(1.2); assert.equal(V.eventState(g).rage, 5);
  const e = ready(); V.startEvent(e, "hunt"); e.run(35); assert.ok(e.elite.gone); assert.equal(V.eventState(e).rage, 1);
});
test("流星雨：站著不動一直被砸、沒獎勵；一直跑就躲得掉，拿戰場卡；前面的關卡傷害較低", () => {
  roll = .9; const still = ready(); V.startEvent(still, "storm"); still.run(11); assert.ok(still.lost >= 100, `${still.lost}`); assert.deepEqual([still.pendingLevelUps, V.eventState(still).rage], [0, 0]);
  const easy = ready({ easy: true }); V.startEvent(easy, "storm"); easy.run(11); assert.ok(easy.lost < still.lost / 2);
  const run = ready(); V.startEvent(run, "storm"); for (let i = 0; i < 110; i++) { run.player.x += 18; run.run(.1); } assert.equal(run.lost, undefined); assert.equal(run.pendingLevelUps, 1); assert.ok(run.decals.every(z => z.gone)); roll = null;
});
test("異象的好處與代價；契約有得有失、只立一次；貪婪讓事件多一箱", () => {
  for (const omen of Object.keys(V.OMENS)) { const g = ready(undefined, omen); assert.ok(!/undefined|NaN/.test(V.omenLine(g))); near(deal(g), V.OMENS[omen].deal ?? 1); near(take(g), 100 * (V.OMENS[omen].take ?? 1)); }
  near(ready(undefined, "thin").stats.haste, .15); const insight = make(); roll = .8; insight.run(5); assert.equal(V.eventState(insight).omen, "insight"); assert.equal(insight.pendingLevelUps, 1); roll = null;
  const g = ready(); C.offerPact(g); let hand = C.rollRunCards(g); assert.equal(hand.at(-1).id, "battle:pact/leave"); for (const c of hand) { const v = C.runCardView(g, c); assert.ok(v.icon && v.name && v.lines[0] && !/undefined|NaN/.test(JSON.stringify(v))); }
  C.takeRunCard(g, { id: "battle:pact/glass" }); near(g.stats.maxHpPct, -.35); near(g.stats.ext.style.power, .4); assert.ok(!C.rollRunCards(g, 99).some(C.isPactCard), "平常升級不會抽到契約");
  C.offerPact(g); hand = C.rollRunCards(g); assert.ok(!hand.some(c => c.id.endsWith("glass"))); C.takeRunCard(g, hand.at(-1)); assert.equal(g.healed, 30); assert.equal(C.runCardRanks(g).size, 1);
  C.takeRunCard(g, { id: "battle:pact/greed" }); V.startEvent(g, "shards"); for (let i = 0; i < 4; i++) { stand(g); g.run(.1); } g.run(2); assert.equal(g.boxes, 3);
  { const z = ready(); C.takeRunCard(z, { id: "battle:pact/gamble" }); let sum = 0, low = 9, high = 0; for (let i = 0; i < 4000; i++) { const x = D.damageMult[0](z, { hp: 1, maxHp: 2, x: 0, y: 0, def: {} }, { src: "a" }); sum += x; low = Math.min(low, x); high = Math.max(high, x); } assert.ok(low >= .3 && high <= 2 && Math.abs(sum / 4000 - 1.15) < .05, `${low} ${sum / 4000} ${high}`); }
  g.stillTime = 2; C.takeRunCard(g, { id: "battle:pact/rush" }); near(D.damageMult[0](g, { hp: 1, maxHp: 2, x: 0, y: 0, def: {} }, { src: "a" }), .65);
});
test("事蹟選項：開場多挑卡與寶箱、契約多一張、事件等更久、魔氣上限降低；續玩不重複給", () => {
  const g = make({ perksMax: { opener: 2, supply: 2, altar: 1, linger: 3, calm: 2 } }); g.run(6); const first = V.eventState(g).omen === "insight" ? 3 : 2; assert.deepEqual([g.pendingLevelUps, g.boxes], [first, 2]); g.run(6); assert.equal(g.pendingLevelUps, first);
  const next = make({ perksMax: g.perksMax }); V.restoreRunEvents(next, V.captureRunEvents(g).runEvents); next.run(6); assert.deepEqual([next.pendingLevelUps, next.boxes], [0, 0]);
  const e = ready({ perksMax: g.perksMax }); C.offerPact(e); assert.equal(C.rollRunCards(e).length, 4);
  V.startEvent(e, "altar"); near(V.eventState(e).now.until, 26 * 1.6); V.eventState(e).now = null; V.startEvent(e, "storm"); near(V.eventState(e).now.until, 10); V.eventState(e).now = null;
  for (let i = 0; i < 6; i++) { V.startEvent(e, "shards"); e.run(40); V.eventState(e).next = 1e9; } assert.equal(V.eventState(e).rage, 4);
});
test("存讀檔：異象、魔氣、契約都接著；壞資料與別的模式不受影響；MVP 出場時不冒事件", () => {
  const g = ready(undefined, "blood"); V.startEvent(g, "shards"); g.run(25); C.takeRunCard(g, { id: "battle:pact/giant" }); C.offerPact(g);
  const saved = JSON.parse(JSON.stringify({ ...V.captureRunEvents(g), ...C.captureRunCards(g) })), next = make({ pendingLevelUps: 1 }); C.restoreRunCards(next, saved.battleCards); V.restoreRunEvents(next, saved.runEvents);
  assert.deepEqual([V.eventState(next).omen, V.eventState(next).rage, C.hasPact(next, "giant")], ["blood", 1, true]); assert.ok(C.rollRunCards(next).every(C.isPactCard)); next.run(3); assert.equal(next.said.length, 0);
  for (const bad of [null, 5, {}, { omen: "nope" }, { omen: "toString" }]) { const g = make(); V.restoreRunEvents(g, bad); assert.equal(V.eventState(g)?.omen ?? null, null); }
  for (const mode of ["pvp", "guildWar", "endless", "wbRun", "raid", "isStory", "isSkillTest", "coop"]) { const g = make({ [mode]: {} }); g.run(90); assert.equal(g.said.length, 0, mode); assert.equal(V.eventView(g), null); assert.equal(take(g), 100); }
  const boss = make({ mvpUntil: 300 }); boss.run(120); assert.equal(V.eventState(boss).now, null);
});
test("守住陣地：在圈子附近擊倒怪物會加快，離太遠或還沒進圈不算", () => {
  const g = ready(); V.startEvent(g, "hold"); const p = V.eventPoints(g)[0], kill = far => E.kill.forEach(f => f(g, { x: p.x + far, y: p.y, def: {} }));
  kill(0); assert.equal(V.eventView(g).progress, 0);
  stand(g); g.run(1); const a = V.eventView(g).progress; g.player.x += 999; kill(250); const b = V.eventView(g).progress; assert.ok(b > a); kill(400); assert.equal(V.eventView(g).progress, b);
  for (let i = 0; i < 12; i++) kill(200); g.run(.2); assert.deepEqual([V.eventState(g).now, g.pendingLevelUps], [null, 1]);
});
test("招式光圈：小圈照舊，大圈調暗且同時最多三圈", async () => {
  const S = await import("../ro-survivors-frontend-2026-12-02/extensions/content/jobs/soft-ring.js"), seen = [], ring = S.softRing((g, at, size, color) => seen.push([size, color])), g = { time: 0 };
  for (let i = 0; i < 6; i++) ring(g, {}, 60, 0xffffff); assert.equal(seen.length, 6); assert.equal(seen[0][1], 0xffffff);
  for (let i = 0; i < 6; i++) ring(g, {}, 200, 0xffffff, 400); assert.equal(seen.length, 9); assert.equal(seen[8][1], S.dim(0xffffff)); g.time = 1; ring(g, {}, 200); assert.equal(seen.length, 10);
});
test("自動選契約：沒設定不動手；離開；挑代價最小的", () => {
  const id = key => C.autoPact(hand, key)?.id.split("pact/")[1], g = ready(); V.startEvent(g, "altar"); stand(g); g.run(1.2); const rolled = C.rollRunCards(g), of = key => ({ ...rolled[0], id: rolled[0].id.replace(/pact\/.*/, `pact/${key}`) });
  let hand = [of("glass"), of("greed"), of("leave")]; assert.deepEqual([C.autoPact(hand, undefined), C.autoPact(hand, 0), id(1), id(2)], [null, null, "leave", "greed"]);
  hand = [of("leave")]; assert.equal(id(2), "leave"); assert.ok(C.autoPact(rolled, 2)); assert.equal(C.MILD_PACTS.length, 6);
});
