import test from "node:test";
import { strict as assert } from "node:assert";
import * as uses from "../ro-survivors-frontend-2026-12-02/extensions/content/items/card-uses.js";

const stash = (cards, worn = []) => ({ cards, inventory: [{ cards: worn }] });
const total = cards => Object.values(cards).reduce((a, b) => a + b, 0);
const high = uses.wagerOf("high"), low = uses.wagerOf("low");

test("每種卡至少留一張，鑲在裝備上的算留著的那張", () => {
  assert.deepEqual([...uses.spareCards(stash({ 1: 3, 2: 1, 3: 2 }, [3, null]))], [[1, 2], [3, 2]]);
  assert.equal(uses.affordable(stash({ 1: 3 }), [1, 1, 1]), false);
  assert.deepEqual([...uses.spareCards(stash({ 1: 3, 2: 5 }), id => id === 1).keys()], [1]);
});

test("自動放入只放小怪卡，先放最多的，不動已選的，也不放排除的", () => {
  const box = stash({ 1: 6, 2: 3, 3: 9, 4: 9 }), rule = { small: id => id !== 3, skip: new Set([4]) };
  const list = uses.autoFill(box, [2], 8, rule);
  assert.equal(list[0], 2);
  assert.ok(!list.includes(3) && !list.includes(4));
  assert.equal(list.length, 7); // 1 有 5 張、2 有 2 張
  assert.ok(uses.affordable(box, list));
  assert.deepEqual(uses.autoFill(box, list, 3, rule), list);
});

test("贏了花全部，輸了退一半，退的從最珍貴的開始", () => {
  const box = stash({ 1: 6, 2: 5, 3: 2 }), picked = [1, 1, 1, 1, 2, 2, 2, 3], rank = id => id;
  const won = uses.settleSummon(box, high, picked, true, undefined, rank), lost = uses.settleSummon(box, high, picked, false, undefined, rank);
  assert.equal(total(box.cards) - total(won.cards), 8);
  assert.equal(total(box.cards) - total(lost.cards), 4);
  assert.deepEqual(lost.spent, [1, 1, 1, 1]);
  assert.deepEqual(uses.WAGERS.map(row => [row.cards, row.refund]), [[3, 1], [5, 2], [8, 4]]);
  assert.deepEqual(box.cards, { 1: 6, 2: 5, 3: 2 });
});

test("同一次召喚結算兩次，或卡已經在別的地方花掉，都不會再扣也不給獎勵", () => {
  const box = stash({ 1: 4 }), picked = [1, 1, 1], first = uses.settleSummon(box, low, picked, true);
  assert.deepEqual(first.cards, { 1: 1 });
  assert.equal(uses.settleSummon({ ...box, cards: first.cards }, low, picked, true), null);
  assert.equal(uses.settleSummon(box, low, [1, 1], true), null);
  assert.equal(uses.settleSummon(box, low, picked, true, id => id !== 1), null);
});

test("轉蛋每次淨少 9 張，機率照表", () => {
  const pools = { small: [10, 11], mini: [20], mvp: [30] }, box = stash({ 1: 11 });
  const result = uses.gacha(box, Array(10).fill(1), pools, undefined, () => .99);
  assert.equal(result.id, 30);
  assert.equal(total(result.cards), total(box.cards) - 9);
  assert.equal(uses.gacha(stash({ 1: 10 }), Array(10).fill(1), pools), null);
  assert.equal(uses.gacha(box, Array(9).fill(1), pools), null);
  assert.equal(uses.GACHA.odds.reduce((sum, [, p]) => sum + p, 0).toFixed(6), "1.000000");
  const count = { small: 0, mini: 0, mvp: 0 }, n = 40000;
  for (let i = 0; i < n; i++) count[uses.drawCard(pools).kind]++;
  for (const [key, p] of uses.GACHA.odds) assert.ok(Math.abs(count[key] / n - p) < .01, `${key} ${count[key] / n}`);
  assert.equal(uses.drawCard({ small: [1], mini: [], mvp: [] }, () => .999).kind, "small");
});

test("抽到的卡全部再拿去轉，或小頭目卡再拿去召喚，都會越來越少", () => {
  const pools = { small: Array.from({ length: 40 }, (_, i) => i + 1), mini: [101, 102], mvp: [201] };
  let cards = Object.fromEntries(pools.small.map(id => [id, 26])), draws = 0; // 多餘的有 1000 張
  for (;;) {
    const box = stash(cards), picked = [...uses.spareCards(box)].flatMap(([id, n]) => Array(n).fill(id)).slice(0, 10);
    const result = uses.gacha(box, picked, pools);
    if (!result) break;
    cards = result.cards; draws++;
  }
  assert.ok(draws >= 100 && draws <= 112, `1000 張最多轉 111 次左右，實際 ${draws}`);
  for (const wager of uses.WAGERS) assert.ok(wager.mini / wager.cards < .02, "召喚平均拿回的卡不到花掉的 2%");
});
