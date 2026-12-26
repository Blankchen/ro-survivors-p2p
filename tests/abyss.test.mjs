// 深淵：層數決定題目、腳本減半、跳層與每 5 層的聖物、存檔檢查。
import assert from "node:assert/strict";
import test from "node:test";
import { LINE, STAGES, UNLOCK, abyssChallenge, abyssScript, climb, floorOf, isFloor, lootOf, nextFloor, settle, validRecord } from "../ro-survivors-frontend-2026-12-02/extensions/content/challenge/abyss.js";
import { RULES } from "../ro-survivors-frontend-2026-12-02/extensions/content/challenge/weekly.js";
import { ORDER } from "../ro-survivors-frontend-2026-12-02/extensions/content/stages/chapters.js";
import { isRetired } from "../ro-survivors-frontend-2026-12-02/extensions/content/stages/editions.js";

const floors = Array.from({ length: 200 }, (_, i) => i + 1);

test("每一層都固定，地圖不連續重複，一輪內各出現一次", () => {
  for (const n of floors) {
    assert.deepEqual(floorOf(n), floorOf(n));
    assert.notEqual(floorOf(n).stage, floorOf(n + 1).stage, `${n}`);
  }
  for (let round = 0; round < 8; round++) assert.deepEqual(STAGES.map((_, i) => floorOf(round * STAGES.length + i + 1).stage).sort(), [...STAGES].sort());
});

test("用到的關卡都還在選單裡，最後一章打完才開放", () => {
  for (const id of STAGES) assert.ok(ORDER.includes(id) && !isRetired(id), id);
  assert.equal(ORDER.at(-1), UNLOCK);
});

test("5 的倍數層是雙王，條件越往上越多、不互斥", () => {
  for (const n of floors) {
    const { stage, twin, rules } = floorOf(n), groups = rules.map(id => RULES[id].group);
    assert.equal(!!twin, n % 5 === 0, `${n}`);
    assert.notEqual(twin, stage);
    assert.equal(rules.length + (twin ? 1 : 0), Math.min(4, Math.floor(n / 5)), `${n}`);
    assert.equal(new Set(groups).size, groups.length, `${n}: ${rules}`);
  }
});

test("怪物一層比一層強，且不受抽到哪張圖影響", () => {
  const at = (n, mvpHp, damage) => abyssChallenge(n, floorOf(n).stage, { mvpHp, damage });
  assert.ok(Math.abs(at(1, 3e6).bossHp * 3e6 - LINE.mvpHp) < 1);
  for (const n of floors.slice(0, 60)) {
    const a = at(n, 1e6, 1), b = at(n, 5e6, 2);
    assert.ok(Math.abs(a.bossHp * 1e6 / (b.bossHp * 5e6) - 1) < 1e-9);
    assert.ok(Math.abs(a.mobDamage / (b.mobDamage * 2) - 1) < 1e-9);
    assert.ok(at(n + 1, 1e6, 1).mobHp > a.mobHp && at(n + 1, 1e6, 1).mobDamage > a.mobDamage);
    assert.equal(a.timed, true);
  }
  assert.equal(abyssChallenge(1, "prontera", { mvpHp: 1 }), null);
  for (const bad of [0, -1, 1.5, "1", undefined, 1000]) { assert.equal(isFloor(bad), false); assert.equal(abyssChallenge(bad, floorOf(1).stage, { mvpHp: 1 }), null); }
});

test("腳本時間減半、經驗加倍，不改到原本的關卡", () => {
  const script = { runLength: 600, waves: [{ from: 0, to: 300, perSecond: 2, pool: ["a"] }], bosses: [{ id: "x", t: 200 }, { id: "y", t: 600 }], guests: [1], bossHp: { y: 1000 } };
  const before = structuredClone(script), monsters = { y: { level: 90, hp: 9, damage: 5, exp: 7 } };
  const solo = abyssScript(script, null, monsters), twin = abyssScript(script, "z", monsters);
  assert.deepEqual(script, before);
  assert.equal(solo.runLength, 300); assert.equal(solo.gemExp, 2); assert.equal(solo.guests, undefined);
  assert.deepEqual(solo.waves[0], { from: 0, to: 150, perSecond: 2.5, pool: ["a"] });
  assert.deepEqual(solo.bosses, [{ id: "x", t: 100 }, { id: "y", t: 300 }]);
  assert.deepEqual(twin.bosses.map(b => b.id), ["x", "z", "y"]);
  assert.deepEqual(twin.bossStats.z, { level: 90, damage: 5, exp: 7, hp: 950 });
});

test("越快打贏跳越多層；每突破 5 層送一件，同一層不重複送", () => {
  assert.deepEqual([1, .6, .59, .3, .29, 0].map(climb), [3, 3, 2, 2, 1, 1]);
  assert.equal(nextFloor(undefined), 1);
  let record, relics = 0;
  for (let i = 0; i < 12; i++) { const r = settle(record, nextFloor(record), 1, "A"); record = r.record; relics += r.relics; }
  assert.deepEqual(record, { best: 34, next: 37, name: "A" });
  assert.equal(relics, 6);
  const again = settle(record, 10, 1, "B");
  assert.equal(again.relics, 0); assert.equal(again.improved, false); assert.deepEqual(again.record, record);
  assert.equal(settle({ best: 998, next: 999, name: "A" }, 999, 1, "A").record.next, 999);
  assert.ok(lootOf(1) === 1 && lootOf(11) === 2 && lootOf(500) === 5);
});

test("存檔檢查", () => {
  assert.ok(validRecord({ best: 0, next: 1, name: "" }));
  for (const bad of [null, 1, {}, { best: -1, next: 1, name: "" }, { best: 1, next: 0, name: "" }, { best: 1, next: 2, name: 3 }, { best: 1e9, next: 2, name: "" }]) assert.equal(validRecord(bad), false);
});
