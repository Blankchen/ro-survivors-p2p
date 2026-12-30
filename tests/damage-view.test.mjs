// 本局傷害的整理：附加傷害併回那一招、總和不變；名次不會一直跳；前幾名以外收成「其他」。
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { foldRows, mergeDamage, steadyOrder } from "../ro-survivors-frontend-2026-12-02/standalone-damage-view.js";

const sum = list => list.reduce((n, x) => n + x.total, 0);
test("同一招的附加傷害併成一列，總和不變，細項由大到小", () => {
  const rows = [{ src: "bash", part: "", total: 100, max: 30, since: 5 }, { src: "bolt", part: "", total: 250, max: 90, since: 9 }, { src: "bash", part: "Card", total: 220.5, max: 40, since: 2 }];
  const groups = mergeDamage(rows); assert.deepEqual(groups.map(g => [g.key, g.total, g.max, g.since]), [["bash", 320.5, 40, 2], ["bolt", 250, 90, 9]]); assert.equal(sum(groups), sum(rows));
  assert.deepEqual(groups[0].parts.map(p => p.part), ["Card", ""]); for (const g of groups) assert.equal(sum(g.parts), g.total); assert.deepEqual(mergeDamage([]), []);
});
test("組隊的招式照人分開，不會把兩個人的同一招併在一起", () => {
  const groups = mergeDamage([{ src: "bash", who: "a", color: "red", total: 5 }, { src: "bash", who: "b", total: 9 }, { src: "bash", who: "a", total: 7 }]);
  assert.deepEqual(groups.map(g => [g.who, g.total, g.color]), [["a", 12, "red"], ["b", 9, undefined]]);
});
test("差距沒超過 8% 不換名次，超過就換；新的招排後面再往上比", () => {
  const g = (key, total) => ({ key, total }), keys = list => list.map(x => x.key);
  assert.deepEqual(keys(steadyOrder([g("b", 105), g("a", 100)], ["a", "b"])), ["a", "b"]); assert.deepEqual(keys(steadyOrder([g("b", 110), g("a", 100)], ["a", "b"])), ["b", "a"]);
  assert.deepEqual(keys(steadyOrder([g("c", 500), g("a", 100), g("b", 90)], ["a", "b"])), ["c", "a", "b"]); assert.deepEqual(keys(steadyOrder([g("a", 1)], ["gone", "a"])), ["a"]);
});
test("前五名各一列，其餘收起來；只多一個就直接列", () => {
  const list = n => Array.from({ length: n }, (_, i) => i);
  assert.deepEqual([foldRows(list(5), 5).rest, foldRows(list(6), 5).rest], [[], []]); assert.deepEqual([foldRows(list(9), 5).shown.length, foldRows(list(9), 5).rest.length], [5, 4]);
});
