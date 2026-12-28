// 天賦星盤（施法風格）、卡片標籤與套卡、MVP 卡不限張數、共鳴與王者套卡、套卡一鍵裝上。
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const at = name => import(`../ro-survivors-frontend-2026-12-02/extensions/content/${name}`);
const Y = await at("tree/styles.js"), K = await at("data/card-tags.js"), W = await at("tree/wheel.js"), G = await at("tree/chart.js"), S = await at("jobs/state.js"), { TREES, pointsAt } = await at("tree/data.js"), { planEquipment, planTagCards, applyPlan } = await at("auto-equip.js"), { exchangeCards } = await at("items/card-exchange.js");
const data = JSON.parse(readFileSync(new URL("../ro-survivors-frontend-2026-12-02/extensions/content/data/jobs.json", import.meta.url), "utf8")), jobs = ["guillotine_cross", "warlock"];
for (const id of jobs) S.registerJob(S.defineJob(id, data.jobs[id], data.layout, (await at(`jobs/${id}.js`)).default));
const zh = (en, tw) => tw, all = [...new Set(Y.TAGS.flatMap(K.taggedCards))];
const hero = tree => ({ job: "assassin", level: 99, jobLevel: 100, thirdJob: { id: "guillotine_cross", level: 70, exp: 0, talents: {}, tree } });

test("每張卡最多兩個標籤，九種都湊得到 6 張；MVP 卡都有核心效果", () => {
  assert.equal(Y.TAGS.length, 9);
  for (const id of all) { const list = K.tagsOf(id); assert.ok(list.length <= 2 && new Set(list).size === list.length && list.every(t => Y.TAGS.includes(t)), String(id)); if (K.isMvpCard(id)) assert.ok(Y.coreOf(id)); else assert.equal(Y.coreOf(id), null); }
  for (const tag of Y.TAGS) assert.ok(K.taggedCards(tag).filter(id => !K.isMvpCard(id)).length >= 12, tag);
  assert.deepEqual(K.tagsOf(-1), []);
});

test("套卡門檻 2／4／6，同名卡只算一張，副流派最多到 4，第三種不生效", () => {
  const only = tag => K.taggedCards(tag).filter(id => K.tagsOf(id).length === 1 && !K.isMvpCard(id)), stun = only("stun"), crit = only("crit"), area = only("area");
  assert.ok(stun.length >= 6 && crit.length >= 6 && area.length >= 2);
  assert.deepEqual(Y.cardSets(stun.slice(0, 1)).on, {}); assert.equal(Y.cardStyles(stun.slice(0, 1)), null);
  assert.deepEqual(Y.cardSets([stun[0], stun[0], stun[0]]).count.stun, 1);
  assert.deepEqual(Y.cardSets(stun.slice(0, 3)).on, { stun: [2] });
  assert.deepEqual(Y.cardSets(stun.slice(0, 6)).on, { stun: [2, 4, 6] });
  assert.deepEqual(Y.cardSets([...stun.slice(0, 6), ...crit.slice(0, 6)], "crit").on, { crit: [2, 4, 6], stun: [2, 4] });
  assert.deepEqual(Object.keys(Y.cardSets([...stun.slice(0, 4), ...crit.slice(0, 3), ...area.slice(0, 2)]).on), ["stun", "crit"]);
});

test("每種風格的星星、套卡、核心都有說明，6 張一定有代價或大改變", () => {
  for (const tag of Y.TAGS) { const style = Y.STYLES[tag];
    for (const part of [style.a, style.b, style.k, style.set[2], style.set[4], style.set[6], style.core, style.pair]) for (const text of [zh, en => en]) { const lines = Y.linesOf(part, text); assert.ok(lines.length && lines.every(l => l && !/undefined|NaN/.test(l)), `${tag}: ${lines}`); } }
});

test("天賦星盤：每顆星都走得到、不重疊，各流派推薦點法剛好用完點數", () => {
  const size = { start: 30, core: 20, mote: 11, big: 18, key: 22 };
  for (const id of jobs) {
    const graph = W.wheelGraph(id), seen = new Set(["start"]), todo = ["start"], nodes = [...graph.nodes.values()];
    while (todo.length) for (const next of graph.links.get(todo.pop())) if (!seen.has(next)) { seen.add(next); todo.push(next); }
    assert.equal(seen.size, nodes.length);
    for (const [i, a] of nodes.entries()) { assert.ok(a.x > 20 && a.y > 20 && a.x < graph.width - 20 && a.y < graph.height - 20); for (const b of nodes.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > size[a.type] + size[b.type], `${a.id} 疊到 ${b.id}`); }
    for (const { key } of TREES[id].routes) for (const level of [1, 35, 70]) { const s = G.makeState(id, level, W.wheelNodes(id, key, level), graph); assert.equal(s.spent, pointsAt(level), `${id} ${key} ${level}`); }
  }
  assert.equal(W.wheelGraph("no_such_job"), null);
});

test("改用天賦星盤不動舊配點，換回去原封不動，兩邊各記各的", () => {
  const old = G.routeNodes("guillotine_cross", "execute", 70), c = hero({ v: 1, on: true, nodes: old });
  assert.ok(S.treeState(c).wheel); assert.deepEqual(c.thirdJob.tree.nodes, old);
  assert.ok(S.setStars(c, W.wheelNodes("guillotine_cross", "venom", 70), "venom")); const mine = [...S.chartState(c).owned].sort();
  assert.deepEqual(c.thirdJob.tree.nodes, old);
  assert.ok(S.setClassic(c, true)); assert.ok(!S.treeState(c).wheel); assert.deepEqual([...S.treeState(c).owned].filter(id => id !== "start").sort(), [...old].sort());
  assert.equal(S.setClassic(c, true), false); assert.ok(S.setClassic(c, false)); assert.deepEqual([...S.chartState(c).owned].sort(), mine); assert.equal(S.chartState(c).path, "venom");
});

const slots = ["weapon", "armor", "shoes"], kit = { slots, define: id => ({ slot: id, wtype: "x" }), usable: () => true, fits: (slot, def) => def.slot === slot, twoHanded: () => false, score: item => item.cards.filter(Boolean).length, cardFits: () => true, cardScore: () => 1, unique: () => false, tagsOf: K.tagsOf };
const total = c => { const n = { ...c.cards }; for (const item of c.inventory) for (const id of item.cards) if (id) n[id] = (n[id] ?? 0) + 1; return n; };
const dressed = cards => ({ equipped: { weapon: "u1", armor: "u2", shoes: "u3" }, cards, inventory: slots.map((itemId, i) => ({ uid: `u${i + 1}`, itemId, cards: [null, null, null, null] })) });

test("套卡一鍵裝上：主流派湊 6、副流派湊 4，MVP 卡也算進去，張數不多不少", () => {
  const mvps = all.filter(K.isMvpCard).slice(0, 5), c = dressed(Object.fromEntries([...K.taggedCards("stun").slice(0, 9), ...K.taggedCards("crit").slice(0, 9), ...mvps].map(id => [id, 2]))), before = total(c);
  const plan = planTagCards(c, ["stun", "crit"], kit), worn = Object.values(plan.cards).flat().filter(Boolean);
  assert.equal(worn.length, 12);
  const { count } = Y.cardSets(worn, "stun"); assert.ok(count.stun >= 6 && count.crit >= 4, JSON.stringify(count));
  applyPlan(c, plan); assert.deepEqual(total(c), before);
});

test("一鍵裝備不限 MVP 卡張數，全身都能是 MVP", () => {
  const c = dressed(Object.fromEntries(all.filter(K.isMvpCard).slice(0, 12).map(id => [id, 1]))), worn = Object.values(planEquipment(c, kit).cards).flat().filter(Boolean);
  assert.equal(worn.length, 12); assert.ok(worn.every(K.isMvpCard));
});

test("MVP 卡：每種風格的核心各算一次，同風格兩張共鳴，3／6／9 張不同的起王者套卡", () => {
  const main = tag => all.filter(id => K.isMvpCard(id) && K.tagsOf(id)[0] === tag), apply = cards => { const stats = new Proxy({ ext: {} }, { get: (o, k) => o[k] ?? 0 }); Y.cardStyles(cards)?.(stats); return stats; };
  const [c1, c2, c3] = main("crit"), [s1] = main("summon"), one = apply([c1]), same = apply([c1, c2]), mixed = apply([c1, s1]);
  assert.deepEqual(one.ext.cardTags.mvp, ["crit"]); assert.equal(one.ext.style.critRush, undefined); assert.deepEqual(apply([c1, c1]).ext.style, one.ext.style, "同一張不算兩張");
  assert.equal(same.ext.style.critRush, Y.STYLES.crit.pair.fx.critRush); assert.deepEqual(apply([c1, c2, c3]).ext.style.critFourth, 1, "核心只算一次");
  assert.equal(mixed.ext.style.critFourth, 1); assert.equal(mixed.ext.style.spirit, 3); assert.deepEqual(mixed.ext.cardTags.mvp, ["crit", "summon"]);
  const every = all.filter(K.isMvpCard), steps = n => Y.mvpSet(Y.cardSets(every.slice(0, n)).mvps).steps; assert.deepEqual([2, 3, 6, 8, 9, 30].map(steps), [[], [3], [3, 6], [3, 6], [3, 6, 9], [3, 6, 9]]); assert.equal(apply(every.slice(0, 9)).ext.style.royal, 2); assert.equal(apply(every.slice(0, 8)).ext.style.royal, undefined);
  assert.equal(Y.mvpSet(every).cores.length, new Set(every.map(id => K.tagsOf(id)[0])).size);
  for (const part of Object.values(Y.KINGS)) for (const text of [zh, en => en]) assert.ok(Y.linesOf(part, text).every(l => l && !/undefined|NaN/.test(l)));
});

test("小怪卡群聚：每多一種 +10%、最多 +80%，重複的與小王、MVP 不算", () => {
  const small = all.filter(K.isSmallCard), other = all.filter(id => !K.isSmallCard(id)); assert.ok(small.length > 200 && all.filter(K.isMiniCard).length > 100); assert.ok(!all.some(id => K.isMvpCard(id) && K.isMiniCard(id)));
  const at = n => Math.round(Y.swarmBonus(small.slice(0, n)) * 100); assert.deepEqual([0, 1, 2, 5, 9, 20].map(at), [0, 0, 10, 40, 80, 80]);
  assert.equal(Y.swarmBonus([small[0], small[0], null, ...other.slice(0, 9)]), 0);
});

test("小王卡副官：只強化同風格的 MVP 核心，最多 3 張；代價不變，沒有 MVP 就沒作用", () => {
  const mvp = tag => all.find(id => K.isMvpCard(id) && K.tagsOf(id)[0] === tag), minis = tag => all.filter(id => K.isMiniCard(id) && K.tagsOf(id).includes(tag));
  for (const tag of Y.TAGS) { const list = minis(tag); assert.ok(list.length >= 3, `${tag} 的小王卡不到 3 張`); assert.equal(Y.aidesOf([...list, list[0]], tag), 3); assert.equal(Y.aidesOf([list[0], list[0]], tag), 1); for (const n of [1, 2, 3]) for (const text of [zh, en => en]) assert.ok(Y.linesOf(Y.aidedCore(tag, n), text).every(l => l && !/undefined|NaN/.test(l))); }
  assert.equal(Y.aidedCore("crit", 0), Y.STYLES.crit.core); assert.equal(Y.aidedCore("crit", 3).fx.critFourth, 1); assert.equal(Y.aidedCore("double", 3).fx.slow, Y.STYLES.double.core.fx.slow); assert.equal(Y.aidedCore("cast", 3).fx.power, Y.STYLES.cast.core.fx.power); assert.equal(Y.aidedCore("cast", 3).fx.castFree, .5); assert.equal(Y.aidedCore("summon", 3).fx.spirit, 5);
  const style = cards => { const stats = new Proxy({ ext: {} }, { get: (o, k) => o[k] ?? 0 }); Y.cardStyles(cards)?.(stats); return stats.ext.style ?? {}; }, m = mvp("counter"), one = minis("counter")[0];
  assert.ok(Math.abs(style([m, one]).riposte - Y.STYLES.counter.core.fx.riposte * 1.25) < 1e-9); assert.equal(style([one]).riposte, undefined);
});

test("一鍵裝卡先放指定的種類：群聚放滿不同的小怪卡，副官跟著 MVP 核心", () => {
  const small = all.filter(K.isSmallCard).slice(0, 10), rich = all.filter(K.isMvpCard).slice(0, 12), c = dressed(Object.fromEntries([...small, ...rich].map(id => [id, 2]))), before = total(c);
  const plan = planTagCards(c, [], { ...kit, first: [{ match: K.isSmallCard, goal: 9 }] }), worn = Object.values(plan.cards).flat(); assert.equal(new Set(worn.filter(K.isSmallCard)).size, 9); assert.equal(worn.filter(Boolean).length, 12);
  applyPlan(c, plan); assert.deepEqual(total(c), before);
});

test("換卡加了標籤也不改兌換規則", () => {
  const info = () => ({ tier: 1 }), [a, b] = K.taggedCards("area");
  assert.deepEqual(exchangeCards({ [a]: 4 }, new Set(), [a, a, a], b, info, () => true), { [a]: 1, [b]: 1 });
  assert.equal(exchangeCards({ [a]: 3 }, new Set(), [a, a, a], b, info, () => true), null);
});

test("全是 MVP 卡的套裝：戴一張、其餘放卡冊就算；一張都沒戴不算，其他套裝不看卡冊", async () => {
  const { resolve, fromAlbum } = await at("sets/resolve.js"), { SETS, CARD_SPECIALS } = await at("data/sets-rules.js"), rules = { sets: SETS, specials: CARD_SPECIALS };
  const whole = SETS.filter(fromAlbum), names = (worn, album) => (resolve(rules, [{ item: 1, cards: worn }, { item: null, cards: [], album }])?.sets ?? []).filter(s => s.tiers.length).map(s => s.set.id);
  assert.deepEqual(whole.map(s => s.name).sort(), ["五界巡禮", "南海三王"]);
  for (const set of whole) { const ids = set.pieces.map(p => p[0]); assert.ok(names([ids[0]], ids.slice(1)).includes(set.id)); assert.ok(!names([], ids).includes(set.id)); assert.ok(!names([ids[0]], []).includes(set.id)); }
  const other = SETS.find(s => s.id === "s1"), ids = other.pieces.map(p => p[0]); assert.ok(names(ids, []).includes("s1")); assert.ok(!names([ids[0]], ids).includes("s1"));
  for (const set of SETS.filter(s => s.kind === "card" && s.pieces && !fromAlbum(s))) { const mvp = set.pieces.filter(p => p.every(K.isMvpCard)).length; assert.ok(set.pieces.length - Math.max(0, mvp - 1) >= Math.max(...set.tiers.map(t => t.n)), `${set.name} 湊不滿`); }
});
