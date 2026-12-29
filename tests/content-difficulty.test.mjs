// 進場難度四級：倍率逐級上升、怪物數量不變、戰利品與 MVP 機率照表，簡單與舊存檔照原樣。
import { strict as assert } from "node:assert";
import test from "node:test";
import { LEVELS, MVP_LEVEL_MAX, applyLevel, beatenLevel, checksOf, chosenLevel, dropLines, levelMvpRate, levelOf, lootStep, openLevel, playLines, primeOdds, recordLevel, topGear, validLevels } from "../ro-survivors-frontend-2026-12-02/extensions/content/items/difficulty.js";
import { PARTY_DEFAULT_TRIP, validatePartyTrip } from "../ro-survivors-frontend-2026-12-02/standalone-party-protocol.js";

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ${b}`);
test("四級只加強怪物，不加數量與事件", () => {
  assert.deepEqual(LEVELS.map(row => row.zh), ["普通", "困難", "惡夢", "地獄"]);
  assert.deepEqual(LEVELS.map(row => row.loot), [1, 1.3, 1.6, 2]);
  assert.deepEqual(LEVELS.map((_, level) => checksOf({ level })), [0, 1, 3, 4]);
  for (const row of LEVELS) assert.deepEqual([row.foe.count, row.foe.events], [1, 1], row.key);
  for (let i = 1; i < LEVELS.length; i++) for (const key of ["damage", "hp", "speed"]) assert.ok(LEVELS[i].foe[key] >= LEVELS[i - 1].foe[key], key);
  for (let i = 1; i < LEVELS.length; i++) assert.ok(LEVELS[i].foe.damage > LEVELS[i - 1].foe.damage && LEVELS[i].gs > LEVELS[i - 1].gs);
  assert.deepEqual(LEVELS.map(({ foe }) => [foe.bossUp, foe.revenge, foe.totem, foe.caster]), [[0, 0, 0, 0], [1, 0, 0, 0], [1, 0, 0, 0], [1, 0, 0, 0]], "不再用復仇、圖騰、薩滿");
  assert.deepEqual(LEVELS.map(row => [row.form, row.twin]), [[false, false], [false, false], [true, false], [true, true]]);
});
test("展開難度級，簡單一律是普通級，壞掉的數值不採用", () => {
  const hell = applyLevel({ level: 3, count: 3, events: 2, pace: 3, bank: 1 });
  assert.deepEqual([hell.count, hell.events, hell.damage, hell.caster, hell.pace, hell.bank], [1, 1, LEVELS[3].foe.damage, 0, 3, 1]);
  const easy = applyLevel({ level: 3, easy: 1 });
  assert.deepEqual([easy.level, easy.damage, checksOf(easy)], [0, 1, 0]);
  for (const level of [-1, 4, 1.5, "2", null]) assert.equal("level" in applyLevel({ level, hp: 2 }), false);
  const old = { count: 2, hp: 2, bossUp: 1 };
  assert.deepEqual(applyLevel({ ...old }), old, "沒有分級的舊對局照原本的欄位");
  assert.equal(levelOf(old), null);
  assert.deepEqual([checksOf({ bossUp: 1, totem: 1 }), lootStep(old), primeOdds(old)], [2, 0, { chance: .05, twice: 0 }], "舊對局的品質照原本勾的項目，掉落照普通");
  assert.equal(chosenLevel({ count: 3, bossUp: 1 }).level, 0, "以前存的拉桿從普通開始");
  assert.equal(chosenLevel({ level: 2 }).level, 2);
});
test("MVP 卡片照倍率、最高 25%，傳說以上逐級提高", () => {
  near(levelMvpRate(1, { level: 0 }), .05); near(levelMvpRate(7, { level: 3 }), .22);
  assert.equal(levelMvpRate(8, { level: 3 }, 2), MVP_LEVEL_MAX);
  near(topGear(0), .25); assert.ok(topGear(1) < topGear(3) && topGear(3) < topGear(4) && topGear(4) < .4);
});
test("每一級都有上一級沒有的戰利品，普通不變", () => {
  assert.deepEqual([0, 1, 2, 3].map(level => lootStep({ level })), [0, 1, 1, 1]);
  assert.deepEqual([0, 1, 2, 3].map(level => primeOdds({ level }).chance), [.05, .05, .15, .15]);
  assert.deepEqual(LEVELS.map(row => row.twice > 0), [false, false, false, true]);
  assert.deepEqual(LEVELS.map(row => row.relic > 0), [false, false, true, true]);
  const zh = (en, text) => text, drops = LEVELS.map(row => dropLines(row, zh, 7)), plays = LEVELS.map(row => playLines(row, zh, "波利"));
  assert.deepEqual([drops[0], plays[0]], [[], []]);
  for (const lines of [drops, plays]) for (let i = 1; i < 4; i++) assert.ok(lines[i].length > lines[i - 1].length, `${LEVELS[i].zh} 要多出東西`);
  assert.match(drops[1][0], /第 8 階/); assert.match(plays[3].at(-1), /加上波利/);
  assert.equal(playLines(LEVELS[3], zh, null).length, 2, "本來就有兩隻的關卡不寫");
});
test("逐級解鎖，每關第一次打贏地獄只算一次", () => {
  assert.deepEqual([beatenLevel({}, "payon", false), beatenLevel(undefined, "payon", true), openLevel({}, "payon", false), openLevel({}, "payon", true)], [-1, 0, 0, 1]);
  let levels = {}, before = -1;
  for (const [level, opened, first] of [[0, 1, false], [1, 2, false], [2, 3, false], [3, null, true], [3, null, false], [1, null, false]]) {
    const done = recordLevel(levels, "payon", { level }, before);
    assert.deepEqual([done.opened, done.first], [opened, first], `${level}`);
    levels = done.levels; before = beatenLevel(levels, "payon", true);
  }
  assert.deepEqual(levels, { payon: 3 }); assert.equal(openLevel(levels, "payon", true), 3);
  assert.deepEqual(recordLevel({}, "payon", { level: 0, easy: 1 }, -1), { levels: { payon: -1 }, first: false, opened: null }, "簡單打贏不開困難");
  assert.equal(openLevel({ payon: -1 }, "payon", true), 0);
  assert.equal(recordLevel({}, "payon", { hp: 2 }, 0), null);
  assert.ok(validLevels({ payon: 3, geffen: -1 }));
  for (const bad of [null, [], { payon: 4 }, { payon: "3" }, { "<b>": 1 }]) assert.equal(validLevels(bad), false);
});
test("組隊提案帶得出難度級", () => {
  const diff = PARTY_DEFAULT_TRIP.diff;
  assert.equal(validatePartyTrip({ stage: "geffen", diff: { ...diff, level: 2 } }).diff.level, 2);
  assert.equal(validatePartyTrip({ stage: "geffen", diff: { ...diff, level: 2, easy: 1 } }).diff.level, 0);
  assert.equal(validatePartyTrip({ stage: "geffen", diff }).diff.level, undefined);
  for (const level of [4, -1, "1", null]) assert.equal(validatePartyTrip({ stage: "geffen", diff: { ...diff, level } }), null);
  for (const row of LEVELS) assert.ok(validatePartyTrip({ stage: "geffen", diff: { ...applyLevel({ ...diff, level: LEVELS.indexOf(row) }) } }), `${row.key} 的倍率要在組隊上限內`);
});
