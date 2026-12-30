// 燈籠節結束後：碎片與香照原價做回扭蛋，主持人只在還有東西可以處理時留著，沒收集到的不再列進清單。
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { INCENSE, INCENSE_ROW, LANTERN_BALLS, canMake, lanternLeft, makeBalls } from "../ro-survivors-frontend-2026-12-02/extensions/content/lantern-end.js";
import { PARTY_STAGES, validatePartyTrip, partyStageAllowed } from "../ro-survivors-frontend-2026-12-02/standalone-party-protocol.js";
import { QUICK_PARTY_STAGES } from "../ro-survivors-frontend-2026-12-02/standalone-town-quick-party.js";
const main = readFileSync(new URL("../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8");

test("編號與價格和主程式一致", () => {
  assert.ok(main.includes(`Fc=[${LANTERN_BALLS.map(b => b.ball)}]`)); assert.ok(main.includes(`vi=[${LANTERN_BALLS.map(b => b.fragment)}],ku=${INCENSE};`));
  assert.ok(main.includes(`incense:[${LANTERN_BALLS.map(b => b.cost)}]`));
});
test("碎片 20／10／5 換 1 顆，香 1 支換 1 顆蛇王扭蛋；不夠就不動", () => {
  LANTERN_BALLS.forEach(({ ball, fragment, cost }, row) => {
    const had = { [fragment]: cost * 2 + 1, 999: 3 }; assert.equal(canMake(had, row), 2);
    assert.deepEqual(makeBalls(had, row, 2), { [fragment]: 1, [ball]: 2, 999: 3 }); assert.equal(had[fragment], cost * 2 + 1, "原本的不動");
    for (const bad of [0, 3, -1, 1.5, NaN]) assert.equal(makeBalls(had, row, bad), null);
  });
  assert.deepEqual(makeBalls({ [INCENSE]: 3, [LANTERN_BALLS[2].ball]: 1 }, INCENSE_ROW, 3), { [INCENSE]: 0, [LANTERN_BALLS[2].ball]: 4 });
  assert.equal(makeBalls({}, 7, 1), null);
});
test("還有扭蛋、香或夠換一顆的碎片，主持人才留著", () => {
  assert.equal(lanternLeft({}), false); assert.equal(lanternLeft(undefined), false);
  for (const { ball, fragment, cost } of LANTERN_BALLS) { assert.equal(lanternLeft({ [ball]: 1 }), true); assert.equal(lanternLeft({ [fragment]: cost }), true); assert.equal(lanternLeft({ [fragment]: cost - 1 }), false); }
  assert.equal(lanternLeft({ [INCENSE]: 1 }), true); assert.equal(lanternLeft({ [INCENSE]: 0 }), false);
});
test("一直開、一直換也會有用完的一天", () => {
  let stock = { [INCENSE]: 20, [LANTERN_BALLS[0].fragment]: 400, [LANTERN_BALLS[1].fragment]: 200 }, opened = 0;
  while (lanternLeft(stock)) {
    LANTERN_BALLS.forEach(({ ball, fragment }) => { const n = stock[ball] ?? 0; opened += n; stock = { ...stock, [ball]: 0, [fragment]: (stock[fragment] ?? 0) + n }; }); // 最差的情況：每顆都抽到重複
    for (const row of [INCENSE_ROW, 0, 1, 2]) if (canMake(stock, row)) stock = makeBalls(stock, row, canMake(stock, row));
  }
  assert.ok(opened >= 60 && opened < 100, String(opened));
});
test("組隊與快速組隊都不能再選燈籠節，聖誕節照舊", () => {
  assert.ok(!PARTY_STAGES.includes("louyang") && !QUICK_PARTY_STAGES.includes("louyang") && !partyStageAllowed("louyang")); assert.ok(PARTY_STAGES.includes("xmas") && QUICK_PARTY_STAGES.includes("xmas"));
  assert.equal(validatePartyTrip({ stage: "louyang", diff: { count: 1, damage: 1, hp: 1, speed: 1, events: 1, pace: 1 } }), null);
});
test("主程式沒有其他地方可以進燈籠節", () => { assert.ok(!/launchSouthGateStage\([^)]*"louyang"/.test(main)); assert.match(main, /lanternHostStays\(\)&&ce\.addNpc\("festival"/); });
