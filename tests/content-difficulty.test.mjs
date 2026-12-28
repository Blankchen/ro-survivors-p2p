// 進場難度四級：倍率逐級上升、怪物數量不變、戰利品與 MVP 機率照表，簡單與舊存檔照原樣。
import { strict as assert } from "node:assert";
import test from "node:test";
import { LEVELS, MVP_LEVEL_MAX, applyLevel, checksOf, chosenLevel, levelMvpRate, levelOf, topGear } from "../ro-survivors-frontend-2026-12-02/extensions/content/items/difficulty.js";
import { PARTY_DEFAULT_TRIP, validatePartyTrip } from "../ro-survivors-frontend-2026-12-02/standalone-party-protocol.js";

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ${b}`);
test("四級只加強怪物，不加數量與事件", () => {
  assert.deepEqual(LEVELS.map(row => row.zh), ["普通", "困難", "惡夢", "地獄"]);
  assert.deepEqual(LEVELS.map(row => row.loot), [1, 1.3, 1.6, 2]);
  assert.deepEqual(LEVELS.map(row => checksOf(row.foe)), [0, 1, 3, 4]);
  for (const row of LEVELS) assert.deepEqual([row.foe.count, row.foe.events], [1, 1], row.key);
  for (let i = 1; i < LEVELS.length; i++) for (const key of ["damage", "hp", "speed"]) assert.ok(LEVELS[i].foe[key] >= LEVELS[i - 1].foe[key], key);
  for (let i = 1; i < LEVELS.length; i++) assert.ok(LEVELS[i].foe.damage > LEVELS[i - 1].foe.damage && LEVELS[i].gs > LEVELS[i - 1].gs);
  assert.ok(LEVELS[3].boss.hp > 1 && LEVELS[3].boss.dmg > 1);
});
test("展開難度級，簡單一律是普通級，壞掉的數值不採用", () => {
  const hell = applyLevel({ level: 3, count: 3, events: 2, pace: 3, bank: 1 });
  assert.deepEqual([hell.count, hell.events, hell.damage, hell.caster, hell.pace, hell.bank], [1, 1, LEVELS[3].foe.damage, 1, 3, 1]);
  const easy = applyLevel({ level: 3, easy: 1 });
  assert.deepEqual([easy.level, easy.damage, checksOf(easy)], [0, 1, 0]);
  for (const level of [-1, 4, 1.5, "2", null]) assert.equal("level" in applyLevel({ level, hp: 2 }), false);
  const old = { count: 2, hp: 2, bossUp: 1 };
  assert.deepEqual(applyLevel({ ...old }), old, "沒有分級的舊對局照原本的欄位");
  assert.equal(levelOf(old), null);
  assert.equal(chosenLevel({ count: 3, bossUp: 1 }).level, 0, "以前存的拉桿從普通開始");
  assert.equal(chosenLevel({ level: 2 }).level, 2);
});
test("MVP 卡片照倍率、最高 25%，傳說以上逐級提高", () => {
  near(levelMvpRate(1, { level: 0 }), .05); near(levelMvpRate(7, { level: 3 }), .22);
  assert.equal(levelMvpRate(8, { level: 3 }, 2), MVP_LEVEL_MAX);
  near(topGear(0), .25); assert.ok(topGear(1) < topGear(3) && topGear(3) < topGear(4) && topGear(4) < .4);
});
test("組隊提案帶得出難度級", () => {
  const diff = PARTY_DEFAULT_TRIP.diff;
  assert.equal(validatePartyTrip({ stage: "geffen", diff: { ...diff, level: 2 } }).diff.level, 2);
  assert.equal(validatePartyTrip({ stage: "geffen", diff: { ...diff, level: 2, easy: 1 } }).diff.level, 0);
  assert.equal(validatePartyTrip({ stage: "geffen", diff }).diff.level, undefined);
  for (const level of [4, -1, "1", null]) assert.equal(validatePartyTrip({ stage: "geffen", diff: { ...diff, level } }), null);
  for (const row of LEVELS) assert.ok(validatePartyTrip({ stage: "geffen", diff: { ...applyLevel({ ...diff, level: LEVELS.indexOf(row) }) } }), `${row.key} 的倍率要在組隊上限內`);
});
