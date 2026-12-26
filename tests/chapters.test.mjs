// 章節：順序、解鎖與難度曲線。
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CHAPTERS, ORDER, chapterIndex, stageOpen, lockedBy, chapterProgress, recommendedScore, powerOf } from "../ro-survivors-frontend-2026-12-02/extensions/content/stages/chapters.js";
import { bossHpEase, damageEase } from "../ro-survivors-frontend-2026-12-02/extensions/content/fairness.js";
import { progress } from "../ro-survivors-frontend-2026-12-02/extensions/content/progress.js";
const maps = JSON.parse(readFileSync(new URL("../ro-survivors-frontend-2026-12-02/extensions/content/data/stages-maps.json", import.meta.url), "utf8")).stages;
const beat = (...ids) => id => ids.includes(id), side = CHAPTERS.flatMap(c => c.side ?? []), skip = id => id === "prt_castle";

test("每張新關卡都只屬於一章，順序不早於它的前置關卡", () => {
  const all = [...ORDER, ...side];
  assert.equal(new Set(all).size, all.length);
  for (const stage of maps) {
    assert.ok(chapterIndex(stage.id) >= 0, stage.id);
    if (ORDER.includes(stage.id) && ORDER.includes(stage.after)) assert.equal(ORDER.indexOf(stage.after), ORDER.indexOf(stage.id) - 1, stage.id);
  }
});
test("新角色只有第一關，打贏一關開下一關，打完一章開下一章", () => {
  assert.equal(progress.openStages, false);
  assert.deepEqual(ORDER.filter(id => stageOpen(id, beat())), ["prontera"]);
  assert.ok(stageOpen("sewer", beat("prontera"))); assert.ok(!stageOpen("sunken", beat("prontera")));
  assert.equal(lockedBy("sunken", beat("prontera")), "sewer"); assert.equal(lockedBy("sewer", beat("prontera")), null);
  assert.ok(stageOpen("c4_juperos", beat("c3_thanatos"))); assert.ok(!stageOpen("c4_kiel", beat("c3_thanatos")));
});
test("純劇情關卡會跳過；舊存檔打過的最遠那關以前都開著", () => {
  assert.ok(!stageOpen("geffen", beat("payon_cave"))); assert.ok(stageOpen("geffen", beat("payon_cave"), skip));
  assert.equal(lockedBy("geffen", beat("payon"), skip), "payon_cave");
  const old = beat("c5_rift"); for (const id of ORDER.slice(0, ORDER.indexOf("c5_rift") + 2)) assert.ok(stageOpen(id, old), id);
  assert.ok(!stageOpen("bd1_ma_buwaya", old));
});
test("支線要打完那一章，但不擋下一章；祭典不受章節限制", () => {
  assert.equal(lockedBy("c4f_newyear", beat("c4_biolab")), "c4_biolab3"); assert.ok(stageOpen("c4f_newyear", beat("c4_biolab3"))); assert.ok(stageOpen("c5_sograt", beat("c4_biolab3")));
  assert.ok(stageOpen("louyang", beat())); assert.equal(recommendedScore("louyang"), 0);
  assert.deepEqual(chapterProgress(0, beat("prontera", "sewer"), skip), { done: 2, total: 6 });
});
test("難度逐章提高：建議分數與傷害只升不降，前三章維持原本的規則", () => {
  const scores = ORDER.map(recommendedScore); assert.deepEqual(scores, [...scores].sort((a, b) => a - b));
  const dmg = CHAPTERS.slice(3).map(c => c.power.dmg); assert.deepEqual(dmg, [...dmg].sort((a, b) => a - b));
  for (const c of CHAPTERS.slice(0, 3)) for (const id of c.stages) assert.equal(powerOf(id), null);
  assert.equal(bossHpEase(165, "payon_cave"), .2); assert.equal(bossHpEase(700, "c2_nif"), .6); assert.equal(damageEase(640, "c2_glast"), .65);
  for (const c of CHAPTERS.slice(3)) for (const id of [...c.stages, ...c.side ?? []]) { assert.equal(bossHpEase(700, id), c.power.mvp); assert.equal(bossHpEase(700, id, true), c.power.mini); assert.equal(damageEase(700, id), c.power.dmg); assert.ok(c.power.mini < c.power.mvp); }
});
