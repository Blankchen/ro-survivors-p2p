// 套裝總覽：件數、缺件、生效階段的計算，並和實戰的判定一致。
import assert from "node:assert/strict";
import test from "node:test";
import { SETS } from "../ro-survivors-frontend-2026-12-02/extensions/content/data/sets-rules.js";
import { liveSets, overview, overviewHtml } from "../ro-survivors-frontend-2026-12-02/extensions/content/sets/overview.js";
import { fromAlbum, membersOf, resolve } from "../ro-survivors-frontend-2026-12-02/extensions/content/sets/resolve.js";

const all = SETS, FIVE = SETS.find(s => s.id === "gear_ifrit"), ANGEL = SETS.find(s => s.id === "gear_angel");
const own = (gear = [], cards = []) => ({ gear: new Set(gear), cards: new Set(cards) });
const find = (rows, id) => rows.find(row => row.set.id === id);
const states = row => row.slots.map(slot => slot.state);
const live = row => row.tiers.filter(t => t.live).map(t => t.tier.n);

test("counts worn, stored and missing pieces of a gear set", () => {
  const [a, b, c, d, e] = FIVE.pieces.map(p => p[0]);
  const row = find(overview(all, own([a, b]), own([a, b, c])), FIVE.id);
  assert.deepEqual([row.count, row.total, row.ready], [2, 5, 3]);
  assert.deepEqual(states(row), ["worn", "worn", "bag", "missing", "missing"]);
  assert.deepEqual(live(row), [2]);
  assert.deepEqual(live(find(overview(all, own([a, b, c, d, e]), own()), FIVE.id)), [2, 3, 4, 5]);
});

test("a slot with alternatives counts once, whichever piece is there", () => {
  const set = SETS.find(s => s.id === "s1"), [first, second] = set.pieces[0];
  const row = find(overview(all, own([], [first, second]), own()), "s1");
  assert.deepEqual([row.count, row.slots[0].state], [1, "worn"]);
  assert.equal(find(overview(all, own([], [second]), own()), "s1").slots[0].state, "worn");
});

test("pairs need both cards; one worn and one stored is ready but not active", () => {
  const set = SETS.find(s => s.pairs), [a, b] = set.pairs[0];
  const half = find(overview(all, own([], [a]), own()), set.id), stored = find(overview(all, own([], [a]), own([], [b])), set.id);
  assert.deepEqual([half.count, half.slots[0].state], [0, "missing"]);
  assert.deepEqual(half.slots[0].items.map(i => i.state), ["worn", "missing"]);
  assert.deepEqual([stored.count, stored.ready, stored.slots[0].state], [0, 1, "bag"]);
  assert.deepEqual(live(find(overview(all, own([], [a, b]), own()), set.id)), [1]);
});

test("groups count the best single group, not cards spread over groups", () => {
  const set = SETS.find(s => s.groups), [x, y] = set.groups;
  const spread = x.a.find(id => ![...y.a, ...y.b, ...x.b].includes(id));
  const other = set.groups[2].a[0];
  assert.equal(find(overview(all, own([], [spread, other].filter(Boolean)), own()), set.id).count, 1);
  const full = find(overview(all, own([], [x.a[0], x.b[0]]), own()), set.id);
  assert.deepEqual([full.count, full.total, live(full)], [2, 2, [2]]);
});

test("a tier that needs a certain card stays off without it, and replaced tiers are not shown as active", () => {
  const set = SETS.find(s => s.need), ids = set.pieces.map(p => p[0]), needed = set.need[7];
  assert.deepEqual(live(find(overview(all, own([], ids.filter(id => id !== needed)), own()), set.id)), [4]);
  assert.deepEqual(live(find(overview(all, own([], ids), own()), set.id)), [7]);
});

test("a set made of MVP cards counts the album once one of them is worn", () => {
  const set = SETS.find(fromAlbum), ids = set.pieces.map(p => p[0]), album = { ...own([], ids), album: new Set(ids) };
  assert.equal(find(overview(all, own(), album), set.id).count, 0);
  const row = find(overview(all, own([], [ids[0]]), album), set.id);
  assert.deepEqual([row.count, states(row)[1], row.slots[1].items[0].state], [ids.length, "worn", "album"]);
  const fight = resolve({ specials: {}, sets: all }, [{ item: 0, cards: [ids[0]] }, { item: null, cards: [], album: ids }]);
  assert.equal(fight.sets.find(s => s.set === set).count, row.count);
});

test("active tiers match what battle uses, for every set", () => {
  for (const set of all) for (let n = 1; n <= membersOf(set).length; n++) {
    const ids = membersOf(set).slice(0, n), gear = set.kind === "gear";
    const fight = resolve({ specials: {}, sets: all }, [{ item: 0, cards: gear ? [] : ids }, ...(gear ? ids.map(item => ({ item, cards: [] })) : [])]);
    const rows = overview(all, gear ? own([0, ...ids]) : own([0], ids), own()), battle = fight?.sets.find(s => s.set === set);
    assert.deepEqual(find(rows, set.id).tiers.filter(t => t.live).map(t => t.tier), battle?.tiers ?? [], `${set.name} ${n}`);
    // 完全沒有效果時，實戰直接傳回 null，不列件數。
    if (battle) assert.equal(find(rows, set.id).count, battle.count);
    assert.equal(liveSets(rows), fight?.sets.filter(s => s.tiers.length).length ?? 0);
  }
});

test("active sets come first; the page lists every set and escapes names", () => {
  const ids = ANGEL.pieces.map(p => p[0]), rows = overview(all, own(ids), own());
  assert.equal(rows[0].set.id, ANGEL.id);
  const view = { t: (en, zh) => zh, esc: s => String(s).replace(/</g, "&lt;"), name: () => "<b>", icon: () => "", where: () => "來源" };
  const count = tab => (overviewHtml(rows, tab, view).match(/data-so-set=/g) ?? []).length;
  assert.equal(count("gear") + count("card"), all.length);
  assert.equal(count("mine"), rows.filter(r => r.ready).length);
  assert.ok(!overviewHtml(rows, "gear", view).includes("<b><b>"));
  assert.match(overviewHtml(overview(all, own(), own()), "mine", view), /還沒有任何套裝/);
});

test("wiki aliases without a real item are not listed; the piece itself still counts", () => {
  const known = (kind, id) => kind !== "gear" || id !== 2331;
  const slot = find(overview(all, own([2330]), own(), known), "gear_nightlord").slots.find(s => s.ids.includes(2330));
  assert.deepEqual([slot.ids, slot.items.map(i => i.id), slot.state], [[2330], [2330], "worn"]);
  // 整格都不認得時照樣列出，不會變成空格。
  assert.ok(overview(all, own(), own(), () => false).every(row => row.slots.every(s => s.items.length)));
});
