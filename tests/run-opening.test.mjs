// 開場技能：指定的優先、沒指定照推薦、換成別招、提前、重置、整套流派帶著走。
import { strict as assert } from "node:assert";
import { test } from "node:test";
import * as O from "../ro-survivors-frontend-2026-12-02/extensions/content/run-opening.js";
import { cleanBuild, restoreBuild, snapshotBuild } from "../ro-survivors-frontend-2026-12-02/extensions/content/build-code.js";

const attack = id => id !== "aura", base = { pool: ["a", "b", "c", "d", "e", "aura"], start: ["aura", "a", "b", "c"], max: 4, attack };
test("沒指定照推薦，攻擊招排前面；指定的排最前面，會用的招都能選，格數不變", () => {
  assert.deepEqual(O.openingOrder(base), { own: [], list: ["a", "b", "c", "aura"], also: [] });
  assert.deepEqual(O.openingOrder(base, ["e"]).list, ["e", "a", "b", "c"]); assert.deepEqual(O.openingOrder(base, ["aura", "c"]).list, ["aura", "c", "a", "b"]);
  assert.deepEqual(O.openingOrder(base, ["gone", "c"]), { own: ["c"], list: ["c", "a", "b", "aura"], also: [] }, "已經不會用的不算");
  assert.deepEqual(O.openingOrder(base, ["e", "d", "c", "b", "a"]).list, ["e", "d", "c", "b"]);
});
test("天賦在開場送的招一定留著，指定別招時兩招都有", () => {
  const gift = { ...base, granted: ["b"] }; assert.deepEqual(O.openingOrder(gift).list, ["b", "a", "c", "aura"]);
  assert.deepEqual(O.openingOrder(gift, ["e"]), { own: ["e"], list: ["e", "b", "a", "c"], also: ["b"] }); assert.deepEqual(O.openingOrder(gift, ["e", "d", "c", "a"]).list, ["e", "d", "c", "b"]);
});
test("設為開場、提前一格；存檔只記指定的，清掉就不留欄位", () => {
  assert.deepEqual(O.openWith(["a", "b"], "b"), ["b", "a"]); assert.deepEqual(O.moveUp(["a", "b", "c", "d"], [], "c"), ["a", "c", "b"]); assert.deepEqual(O.moveUp(["a", "b"], ["a"], "a"), ["a"]);
  const c = {}; O.saveOrder(c, ["b", "b", 3]); assert.deepEqual(c, { runOrder: ["b"] }); O.saveOrder(c, []); assert.deepEqual(c, {}); assert.deepEqual(O.savedOrder({ runOrder: "x" }), []);
});
test("整套流派與分享碼帶著開場順序，沒有的就回到推薦", () => {
  const c = { runOrder: ["b", "a"] }, build = snapshotBuild(c); assert.deepEqual(build.open, ["b", "a"]);
  const other = { runOrder: ["z"] }; restoreBuild(other, build, en => en); assert.deepEqual(other.runOrder, ["b", "a"]); restoreBuild(other, {}, en => en); assert.equal(other.runOrder, undefined);
  assert.deepEqual(cleanBuild({ v: 1, j: "mage", s: [1, 1, 1, 1, 1, 1], k: { open: ["b", "a"] } }).k.open, ["b", "a"]);
});
