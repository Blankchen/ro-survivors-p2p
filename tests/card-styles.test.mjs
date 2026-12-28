// 天賦星盤（施法風格）、卡片標籤與套卡、MVP 核心限裝一張、套卡一鍵裝上。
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
    for (const part of [style.a, style.b, style.k, style.set[2], style.set[4], style.set[6], style.core]) for (const text of [zh, en => en]) { const lines = Y.linesOf(part, text); assert.ok(lines.length && lines.every(l => l && !/undefined|NaN/.test(l)), `${tag}: ${lines}`); } }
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

const slots = ["weapon", "armor", "shoes"], kit = { slots, define: id => ({ slot: id, wtype: "x" }), usable: () => true, fits: (slot, def) => def.slot === slot, twoHanded: () => false, score: item => item.cards.filter(Boolean).length, cardFits: () => true, cardScore: () => 1, unique: K.isMvpCard, group: id => K.isMvpCard(id) ? "mvp" : id, tagsOf: K.tagsOf };
const total = c => { const n = { ...c.cards }; for (const item of c.inventory) for (const id of item.cards) if (id) n[id] = (n[id] ?? 0) + 1; return n; };
const dressed = cards => ({ equipped: { weapon: "u1", armor: "u2", shoes: "u3" }, cards, inventory: slots.map((itemId, i) => ({ uid: `u${i + 1}`, itemId, cards: [null, null, null, null] })) });

test("套卡一鍵裝上：主流派湊 6、副流派湊 4，MVP 卡只放一張，張數不多不少", () => {
  const mvps = all.filter(K.isMvpCard).slice(0, 5), c = dressed(Object.fromEntries([...K.taggedCards("stun").slice(0, 9), ...K.taggedCards("crit").slice(0, 9), ...mvps].map(id => [id, 2]))), before = total(c);
  const plan = planTagCards(c, ["stun", "crit"], kit), worn = Object.values(plan.cards).flat().filter(Boolean);
  assert.equal(worn.length, 12); assert.ok(worn.filter(K.isMvpCard).length <= 1);
  const { count } = Y.cardSets(worn, "stun"); assert.ok(count.stun >= 6 && count.crit >= 4, JSON.stringify(count));
  applyPlan(c, plan); assert.deepEqual(total(c), before);
});

test("一鍵裝備也只放一張 MVP 卡", () => {
  const c = dressed(Object.fromEntries(all.filter(K.isMvpCard).slice(0, 12).map(id => [id, 3])));
  assert.equal(Object.values(planEquipment(c, kit).cards).flat().filter(Boolean).length, 1);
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
