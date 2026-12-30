import test from "node:test"; import assert from "node:assert/strict";
import * as B from "../ro-survivors-frontend-2026-12-02/extensions/content/board/board.js";
import { TREES } from "../ro-survivors-frontend-2026-12-02/extensions/content/tree/data.js";
const { nodes, links, edges } = B.boardGraph(), of = (type, ring) => [...nodes.values()].filter(n => n.type === type && (!ring || n.ring === ring)).length;
test("星盤的星數和設計一致，每顆都連得到", () => {
  const stars = [...nodes.values()].filter(n => n.type !== "start");
  console.log("星", stars.length, [1, 2, 3].map(r => stars.filter(n => n.ring === r).length), { small: of("small"), big: of("big"), key: of("key"), gem: of("gem") });
  assert.deepEqual([of("big"), of("key"), of("gem"), of("start")], [36, 20, 12, 9]);
  const seen = new Set(["thief"]), queue = ["thief"]; for (const id of queue) for (const n of links.get(id)) if (!seen.has(n)) { seen.add(n); queue.push(n); }
  assert.equal(seen.size, nodes.size); assert.ok(edges.every(([a, b]) => nodes.has(a) && nodes.has(b)));
  for (const n of nodes.values()) if (!["start", "gem"].includes(n.type)) assert.ok(n.gain || n.core, n.id);
});
test("點數：一轉 12、二轉 32、三轉 50，每級不倒退", () => {
  assert.deepEqual([B.pointsAt(1, 1), B.pointsAt(1, 50), B.pointsAt(2, 1), B.pointsAt(2, 100), B.pointsAt(3, 1), B.pointsAt(3, 70)], [1, 12, 12, 32, 32, 50]);
  for (const tier of [1, 2, 3]) for (let l = 1; l < B.LEVELS[tier]; l++) { assert.ok(B.pointsAt(tier, l + 1) - B.pointsAt(tier, l) <= 1 && B.pointsAt(tier, l + 1) >= B.pointsAt(tier, l)); const up = B.nextPoint(tier, l); if (up) assert.equal(B.pointsAt(tier, l + up), B.pointsAt(tier, l) + 1); }
});
test("每個職業每條推薦路線：各階段都點得滿、合規則、前段是後段的一部分", () => {
  for (const job of Object.keys(B.STARTS)) for (const r of TREES[job].routes) {
    const plan = B.boardRoute(job, r.key); assert.equal(plan.length, 50, `${job} ${r.key} ${plan.length}`);
    const start = B.STARTS[job] ?? B.JOBS.find(s => links.get(s).includes(plan[0]));
    for (const [tier, n, keys] of [[1, 12, 0], [2, 32, 1], [3, 50, 3]]) {
      const s = B.boardState({ job, tier, level: B.LEVELS[tier], nodes: plan, start }); assert.deepEqual(B.boardList(s), plan.slice(0, n), `${job} ${r.key} ${tier}`); assert.equal(s.left, 0);
      assert.ok([...s.owned].filter(id => nodes.get(id).type === "key").length <= keys);
    }
    if (process.env.SHOW) console.log(job, r.key, B.boardThemes(B.boardState({ job, tier: 3, level: 70, nodes: plan, start })).map(x => x.join("")).join(" "), "大", plan.filter(id => nodes.get(id).type === "big").length, "基石", plan.filter(id => nodes.get(id).type === "key").join());
  }
});
test("配點規則：圈數、基石上限、職業限定、衝突、退點會帶走斷掉的星", () => {
  const at = (tier, ids, job = "guillotine_cross") => B.boardState({ job, tier, level: B.LEVELS[tier], nodes: ids });
  const crit = ["1", "2", "3", "A", "4", "5", "6", "7", "B", "8", "9", "10", "C"].map(k => `crit.${k}`);
  assert.equal(at(1, crit).spent, 4); assert.equal(at(2, crit).spent, 9); assert.equal(at(3, crit).spent, 13);
  assert.equal(B.boardBlocked(at(1, crit), "crit.4"), "ring"); assert.equal(B.boardBlocked(at(3, crit), "crit.K"), null); assert.equal(B.boardBlocked(at(3, crit), "arrow.1"), "job");
  assert.equal(B.boardBlocked(at(3, []), "mage"), "start"); assert.equal(at(3, ["crit.2", "crit.3"]).spent, 0, "沒連到起點的不算");
  assert.equal(B.boardDrop(at(3, crit), "crit.A").length, 10);
  const s = at(2, [...crit.slice(0, 9), "out.2"]); assert.equal(B.boardBlocked(s, "edge.2"), null); assert.equal(B.boardBlocked(at(2, B.boardTake(s, "edge.2")), "edge.1"), "keys");
});
test("箭術基石只給法師三轉，兩顆不能一起點", () => {
  const full = { job: "warlock", tier: 3, level: 70 }; let s = B.boardState({ ...full, nodes: [] }); s = B.boardState({ ...full, nodes: B.boardTake(s, "arrow.1") });
  assert.ok(s.owned.has("arrow.1")); assert.equal(B.boardBlocked(s, "arrow.2"), "clash"); assert.deepEqual(B.boardCores(s.owned), ["conduit"]);
});
