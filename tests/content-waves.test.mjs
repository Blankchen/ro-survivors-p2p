// 打得越久越難：過關前的時間階段、過關後的波次、提早叫主王、倒下少掉的東西、存檔與星盤點亮。
import { strict as assert } from "node:assert";
import test from "node:test";
import { applyLevel } from "../ro-survivors-frontend-2026-12-02/extensions/content/items/difficulty.js";
import { validateBattleData } from "../ro-survivors-frontend-2026-12-02/standalone-party-protocol.js";
import { pressureOf, pressureOn } from "../ro-survivors-frontend-2026-12-02/extensions/content/fairness.js";
import { growthOf, lightOf, litGains, lightView, powerOf, FULL, FLOOR } from "../ro-survivors-frontend-2026-12-02/extensions/content/tree/light.js";
import { atRisk, bossMoves, callBoss, callShare, canCall, canStay, captureWaves, clearedNow, eliteGap, enterWave, GAP, hasWaves, mobPool, restoreWaves, settleSaved, settleWaves, startWaves, waveLines, waveRelic, waveScale, waveShare } from "../ro-survivors-frontend-2026-12-02/extensions/content/stages/waves.js";

const LATE_STAGE = "clock_tower", EARLY_STAGE = "payon";
function run(extra = {}) {
  const game = {
    stageId: LATE_STAGE, difficulty: applyLevel({ level: 0, waves: 1 }), time: 0, hostLag: 0, level: 1, player: { dead: false }, bosses: [], nextBoss: 0,
    closeAt: -1, lootUntil: -1, waveNo: 0, waves: null, runLoot: [], runCards: [], runEggs: [], runJewels: [], runBalls: [],
    script: { bosses: [{ id: "a", t: 180 }, { id: "b", t: 360 }, { id: "m", t: 540 }], runLength: 720, waveTwin: "twin" },
    setDifficulty(diff) { this.difficulty = diff; }, ...extra,
  };
  startWaves(game, { known: true });
  return game;
}
const clear = game => { game.nextBoss = game.script.bosses.length; clearedNow(game); game.closeAt = game.lootUntil = game.time + 15; };

test("只有一般遠征有波次，舊對局、每週、無限塔、節慶照原本", () => {
  assert.ok(hasWaves(run()));
  for (const extra of [{ difficulty: applyLevel({ level: 3 }) }, { challenge: {} }, { endless: {} }, { isStory: true }, { raid: {} }, { script: { bosses: [{ id: "m", t: 1 }], season: true } }, { script: { bosses: [{ id: "m", t: 1 }], arena: true } }]) assert.equal(hasWaves(run(extra)), false);
  assert.equal(settleWaves(run({ difficulty: applyLevel({ level: 3 }) }), true), null);
});
test("第三章起越晚越難：混怪、菁英變多、小頭目多一招、主王換打法；第一二章不變", () => {
  const game = run(), mix = ["mix"], own = ["own"], mini = { def: { boss: "mini" } }, mvp = { def: { boss: "mvp" } };
  assert.deepEqual([mobPool(game, mix, own), eliteGap(game), bossMoves(game, mini).extra], [own, 1, false]);
  game.time = 180; assert.equal(mobPool(game, mix, own), mix); assert.ok(eliteGap(game) < 1);
  game.time = 360; assert.equal(bossMoves(game, mini).extra, true);
  assert.equal(bossMoves(game, { ...mini, bornAt: 180 }).extra, false, "早出場的小頭目不會中途變");
  assert.equal(bossMoves(run({ stageId: "c4_kiel" }), mvp).form, true); assert.equal(bossMoves(game, mvp).form, false, "第三章的主王照原本");
  const early = run({ stageId: EARLY_STAGE, time: 500 });
  assert.deepEqual([mobPool(early, mix, own), eliteGap(early), bossMoves(early, mini).extra, bossMoves(early, mvp).form], [mix, 1, false, false]);
});
test("留下後逐波變強，第 3 波多一隻主王，第 4 波起再強五成", () => {
  const game = run({ time: 560 }); clear(game);
  assert.ok(canStay(game));
  const seen = [];
  for (let n = 1; n <= 5; n++) {
    enterWave(game, n);
    seen.push([game.difficulty.level, game.script.bosses.map(b => b.id).join()]);
    assert.deepEqual([game.nextBoss, game.closeAt, game.script.bosses[0].t], [0, -1, game.time + GAP]);
    assert.ok(game.script.runLength > game.script.bosses[0].t, "時間到的流星雨不會提早下");
    game.time += 110; clear(game);
  }
  assert.deepEqual(seen, [[1, "m"], [2, "m"], [3, "twin,m"], [3, "twin,m"], [3, "twin,m"]]);
  assert.deepEqual([3, 4, 5].map(waveScale), [1, 1.5, 1.5 ** 2]);
  assert.equal(game.script.climbLength, 720, "原本隨時間長的血量不受延長影響");
});
test("後面的波一定比前面強，提早叫主王也不會比較好打", () => {
  const enemy = { def: { boss: null } }, at = (wave, time) => pressureOn(Object.assign(run({ time, difficulty: applyLevel({ level: Math.min(wave, 3), waves: 1 }) }), { waveNo: wave }), enemy);
  for (let n = 1; n < 3; n++) assert.ok(at(n + 1, 600).damage > at(n, 600).damage && at(n + 1, 600).hp > at(n, 600).hp);
  assert.deepEqual(at(1, 200), at(1, 900));
  assert.ok(pressureOf(run()));
});
test("在某一波倒下只少掉那一波撿到的，仍算過關", () => {
  const game = run({ time: 560, runLoot: [1, 2], runCards: [9] }); clear(game);
  enterWave(game, 1); game.runLoot.push(3); clear(game); game.runLoot.push(4);
  enterWave(game, 2); game.runLoot.push(5, 6); game.runCards.push(8);
  assert.equal(atRisk(game), 3);
  assert.deepEqual(settleWaves(game, false), { win: true, banked: 1, lost: 3, fell: true });
  assert.deepEqual([game.runLoot, game.runCards, game.difficulty.level], [[1, 2, 3, 4], [9], 1]);
});
test("打完頭目、還在撿東西時結束，算撐過那一波；還沒過關倒下就是沒過關", () => {
  const game = run({ time: 560 }); clear(game); enterWave(game, 1); game.runLoot.push(1); clear(game);
  assert.deepEqual(settleWaves(game, false), { win: true, banked: 1, lost: 0, fell: false });
  assert.deepEqual(settleWaves(run({ runLoot: [1] }), false), { win: false, banked: 0, lost: 0, fell: false });
  const left = run({ time: 560 }); clear(left); assert.deepEqual(settleWaves(left, true), { win: true, banked: 0, lost: 0, fell: false });
});
test("提早叫主王：打贏過、3 分鐘後、升到門檻、場上沒有頭目，經驗與掉落照時間打折", () => {
  const ready = extra => run({ time: 270, level: 35, nextBoss: 1, ...extra });
  assert.ok(canCall(ready()));
  for (const extra of [{ time: 100 }, { level: 29 }, { bosses: [{ dead: false }] }, { time: 530 }, { player: { dead: true } }, { nextBoss: 3 }, { coop: { replica: true } }]) assert.equal(canCall(ready(extra)), false, JSON.stringify(extra));
  const fresh = ready(); fresh.waves.known = false; assert.equal(canCall(fresh), false, "第一次打的關卡不能叫");
  const game = ready(), mvp = { def: { boss: "mvp" } }; callBoss(game);
  assert.deepEqual([game.script.bosses.map(b => b.id), game.nextBoss, canCall(game)], [["m"], 0, false]);
  assert.deepEqual([callShare(game, mvp), callShare(game, { def: { boss: null } })], [.5, 1]);
  clear(game); enterWave(game, 1); assert.equal(callShare(game, mvp), 1, "之後的波照給");
});
test("獎勵：波數越多通貨石越多，聖物從第 2 波開始", () => {
  assert.deepEqual([0, 1, 5].map(waveShare), [1, 1.2, 2]);
  assert.deepEqual([waveRelic(0), waveRelic(1)], [0, 0]);
  assert.ok(waveRelic(2) > 0 && waveRelic(3) > waveRelic(2) && waveRelic(6) < 1);
  const zh = (en, text) => text;
  for (let n = 1; n < 5; n++) assert.ok(waveLines(n, zh, { tier: 5, twin: "波利" }).drops.length > 0);
  assert.match(waveLines(4, zh, { tier: 5 }).play.at(-1), /再強 50%/);
});
test("存檔讀回同一波、同樣的頭目與冒險中的東西，壞掉的存檔不採用", () => {
  const game = run({ time: 560, runLoot: [1] }); clear(game); enterWave(game, 3); game.runLoot.push(2);
  const saved = JSON.parse(JSON.stringify({ difficulty: game.difficulty, ...captureWaves(game) }));
  const back = run({ time: game.time, runLoot: [1, 2] }); restoreWaves(back, saved);
  assert.deepEqual([back.waveNo, back.waves, back.script.bosses, back.script.runLength], [3, game.waves, game.script.bosses, game.script.runLength]);
  assert.equal(settleWaves(Object.assign(back, { difficulty: saved.difficulty }), false).lost, 1);
  const bad = run(); restoreWaves(bad, { difficulty: saved.difficulty, waves: { ...saved.waves, marks: null } }); assert.equal(bad.waveNo, 0);
  const old = run({ waves: null }); restoreWaves(old, { difficulty: { level: 2 }, waves: saved.waves }); assert.equal(old.waveNo, 0, "舊對局沒有波次");
});
test("放棄存檔裡的對局：過關後照過關入帳，正在打的那一波不算", () => {
  const game = run({ time: 560, runLoot: [1] }); clear(game); enterWave(game, 1); clear(game); enterWave(game, 2); game.runLoot.push(2);
  const save = () => JSON.parse(JSON.stringify({ difficulty: game.difficulty, closeAt: game.closeAt, runLoot: game.runLoot, runCards: [], ...captureWaves(game) }));
  let done = settleSaved(save()); assert.deepEqual([done.win, done.run.runLoot, done.run.difficulty.level], [true, [1], 1]);
  clear(game); done = settleSaved(save()); assert.deepEqual([done.run.runLoot, done.run.difficulty.level], [[1, 2], 2]);
  const old = { difficulty: { level: 3 }, runLoot: [1] }; assert.deepEqual(settleSaved(old), { run: old, win: false });
  assert.equal(settleSaved(JSON.parse(JSON.stringify({ difficulty: run().difficulty, runLoot: [1], ...captureWaves(run()) }))).win, false);
});
test("星盤第三章起在場內依序點亮，沒點星的升級幾乎不變強", () => {
  const game = run(), full = { spent: 30, points: 30 }, none = { spent: 0, points: 30 };
  assert.equal(lightOf(game), 0); game.level = FULL; assert.equal(lightOf(game), 1);
  assert.deepEqual([litGains([1, 2, 3, 4], 0), litGains([1, 2, 3, 4], .5), litGains([1, 2, 3, 4], 1)], [[], [1, 2], [1, 2, 3, 4]]);
  assert.deepEqual([growthOf(game, full), growthOf(game, none), growthOf(game, undefined)], [1, FLOOR, 1]);
  assert.deepEqual([powerOf(run(), none), +powerOf(game, none).toFixed(6), powerOf(game, full)], [1, FLOOR, 1], "沒點星的越後面打折越多");
  assert.deepEqual(lightView(game, full), { lit: 30, all: 30 });
  for (const extra of [{ stageId: EARLY_STAGE }, { challenge: {} }, { difficulty: applyLevel({ level: 2 }) }]) assert.deepEqual([lightOf(run(extra)), growthOf(run(extra), none)], [1, 1]);
});
test("組隊的波次訊息只收合理的內容", () => {
  for (const ok of [{ n: 1 }, { n: 0, called: 240 }, { n: -1, secs: 20 }]) assert.ok(validateBattleData({ k: "wave", ...ok }), JSON.stringify(ok));
  for (const bad of [{}, { n: 1.5 }, { n: -2 }, { n: -1 }, { n: -1, secs: 900 }, { n: 0, called: -1 }, { n: "1" }]) assert.ok(!validateBattleData({ k: "wave", ...bad }), JSON.stringify(bad));
});
