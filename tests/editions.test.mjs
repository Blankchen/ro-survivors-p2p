// 併掉的關卡改成隨機輪替：誰出場、強度照哪一關、過關記在哪裡。
import test from "node:test";
import assert from "node:assert/strict";
import { RETIRED, buildEdition, creditedMvps, guestReady, guestsBeaten, guestsOf, pickEdition } from "../ro-survivors-frontend-2026-12-02/extensions/content/stages/editions.js";

const monsters = {
  a: { hp: 100, damage: 10, exp: 5, level: 9 }, b: { hp: 300, damage: 30, exp: 15, level: 9 }, x: { hp: 4000, damage: 40, exp: 20, level: 80 }, y: { hp: 4000, damage: 40, exp: 20, level: 80 }, s: { hp: 400, damage: 4, exp: 2, level: 80 },
  mini: { boss: "mini", hp: 1000, damage: 50, exp: 100, level: 20 }, king: { boss: "mvp", hp: 9000, damage: 90, exp: 900, level: 25 },
  m1: { boss: "mini", hp: 7e4, damage: 700, exp: 7e3, level: 90 }, m2: { boss: "mini", hp: 7e4, damage: 700, exp: 7e3, level: 90 }, lord: { boss: "mvp", hp: 9e5, damage: 900, exp: 9e3, level: 95 },
};
const host = { map: "here", runLength: 720, mobLevels: { a: 3 }, bossHp: { king: 20000 }, waves: [{ from: 0, to: 90, pool: ["a"], perSecond: 1 }, { from: 90, to: 720, pool: ["a", "b"], perSecond: 2 }], bosses: [{ id: "mini", t: 180 }, { id: "king", t: 720 }] };
const guest = { map: "there", throne: true, summons: ["s"], waves: [{ pool: ["x"] }, { pool: ["x"] }, { pool: ["x", "y"] }], bosses: [{ id: "m1", t: 100 }, { id: "m2", t: 300 }, { id: "lord", t: 540 }] };

test("換上另一批魔物，地圖、節奏與強度照原本那一關", () => {
  const e = buildEdition(host, guest, "g", monsters);
  assert.equal(e.map, "here"); assert.equal(e.edition, "g"); assert.equal(e.throne, undefined); assert.equal(e.mobLevels, undefined); assert.equal(e.base, host);
  assert.ok(!Object.keys(e).includes("base"));
  assert.deepEqual(e.waves.map(w => [w.from, w.perSecond, w.pool]), [[0, 1, ["x"]], [90, 2, ["x", "y"]]]);
  assert.deepEqual(e.bosses, [{ id: "m1", t: 100 }, { id: "m2", t: 300 }, { id: "lord", t: 720 }]);
  assert.deepEqual(e.bossStats.m1, { level: 20, damage: 50, exp: 100, hp: 950 }); assert.deepEqual(e.bossStats.lord, { level: 25, damage: 90, exp: 900, hp: 19000 });
  assert.deepEqual(e.mobStats, { x: { level: 80, hp: 200, damage: 20, exp: 10 }, y: { level: 80, hp: 200, damage: 20, exp: 10 }, s: { level: 80, hp: 20, damage: 2, exp: 1 } });
});
test("第一次一定是原班底；走到原本的位置才開始輪替", () => {
  assert.deepEqual(guestsOf("glast_heim"), ["c2_glast", "bd1_relic_f1"]); assert.deepEqual(guestsOf("prontera"), []);
  const beat = (...ids) => id => ids.includes(id), last = () => .999;
  assert.equal(pickEdition("glast_heim", { cleared: beat("glast_heim"), random: last }), null);
  assert.equal(pickEdition("glast_heim", { cleared: beat("gl_prison1"), random: last }), "c2_glast");
  assert.equal(pickEdition("glast_heim", { cleared: beat("bd1_marsh_b"), random: last }), "bd1_relic_f1");
  assert.equal(pickEdition("glast_heim", { cleared: beat("bd1_marsh_b"), random: () => 0 }), null);
  assert.ok(!guestReady("c4f_dongzhi", beat("c5_rift"))); assert.ok(guestReady("c4f_dongzhi", beat("c5f_frost")));
});
test("續玩照存檔，隊伍照這一場的代號，每位隊員都一樣", () => {
  assert.equal(pickEdition("glast_heim", { saved: { edition: "c2_glast" } }), "c2_glast");
  assert.equal(pickEdition("glast_heim", { saved: {} }), null); assert.equal(pickEdition("glast_heim", { saved: { edition: "c4_biolab3" } }), null);
  const runs = Array.from({ length: 300 }, (_, i) => pickEdition("glast_heim", { seed: "run-" + i }));
  assert.deepEqual(runs, runs.map((_, i) => pickEdition("glast_heim", { seed: "run-" + i, cleared: () => false, random: () => 0 })));
  for (const id of [null, "c2_glast", "bd1_relic_f1"]) assert.ok(runs.filter(run => run === id).length > 60, String(id));
});
test("打倒輪替來的主王，過關記在併入的那一關", () => {
  const scripts = { glast_heim: { bosses: [{ id: "mini" }, { id: "king" }] }, c2_glast: { bosses: [{ id: "m1" }, { id: "lord" }] }, prontera: { bosses: [{ id: "lord" }] } };
  assert.deepEqual(creditedMvps(["lord"], "glast_heim", scripts), ["king"]); assert.deepEqual(creditedMvps(["lord"], "prontera", scripts), ["lord"]);
  assert.deepEqual(creditedMvps(undefined, undefined, scripts), []); assert.deepEqual(guestsBeaten(["lord"], "glast_heim", scripts), ["c2_glast"]); assert.deepEqual(guestsBeaten(["king"], "glast_heim", scripts), []);
  assert.deepEqual(guestsOf("goblin_camp"), []); assert.deepEqual(guestsBeaten(["goblin_king"], "goblin_camp", { goblin_camp: { bosses: [{ id: "goblin_king" }] } }), ["goblin_throne"]);
  assert.equal(Object.keys(RETIRED).length, 12);
});
