// 章節：順序、解鎖與難度曲線。
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CHAPTERS, ORDER, chapterIndex, stageOpen, lockedBy, chapterProgress, recommendedScore, powerOf } from "../ro-survivors-frontend-2026-12-02/extensions/content/stages/chapters.js";
import { RETIRED, guestsOf } from "../ro-survivors-frontend-2026-12-02/extensions/content/stages/editions.js";
import { bossHpEase, damageEase, STARTER } from "../ro-survivors-frontend-2026-12-02/extensions/content/fairness.js";
import { progress } from "../ro-survivors-frontend-2026-12-02/extensions/content/progress.js";
const maps = JSON.parse(readFileSync(new URL("../ro-survivors-frontend-2026-12-02/extensions/content/data/stages-maps.json", import.meta.url), "utf8")).stages;
const beat = (...ids) => id => ids.includes(id), side = CHAPTERS.flatMap(c => c.side ?? []), skip = id => id === "prt_castle";

test("每張新關卡都只屬於一章，順序不早於它的前置關卡", () => {
  const all = [...ORDER, ...side];
  assert.equal(new Set(all).size, all.length);
  for (const stage of maps) {
    assert.equal(chapterIndex(stage.id) >= 0, !(stage.id in RETIRED), stage.id + " 在章節裡或已併掉，只能擇一");
    if (ORDER.includes(stage.id) && ORDER.includes(stage.after)) assert.ok(ORDER.indexOf(stage.after) < ORDER.indexOf(stage.id), stage.id);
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
  assert.ok(!stageOpen("bd1_ma_hosp", old));
});
test("支線要打完那一章，但不擋下一章；祭典不受章節限制", () => {
  assert.equal(lockedBy("c5f_lunar", beat("c5_sphinx")), "c5_rift"); assert.ok(stageOpen("c5f_lunar", beat("c5_rift"))); assert.ok(stageOpen("bd1_ma_fild", beat("c5_rift")));
  assert.ok(stageOpen("louyang", beat())); assert.equal(recommendedScore("louyang"), 0);
  assert.deepEqual(chapterProgress(0, beat("prontera", "sewer"), skip), { done: 2, total: 6 });
});
test("難度逐章提高：建議分數與傷害只升不降，前兩章另有新手段、第三章維持原本的規則", () => {
  const scores = ORDER.map(recommendedScore); assert.deepEqual(scores, [...scores].sort((a, b) => a - b));
  const dmg = CHAPTERS.slice(3).map(c => c.power.dmg); assert.deepEqual(dmg, [...dmg].sort((a, b) => a - b));
  for (const c of CHAPTERS.slice(0, 3)) for (const id of c.stages) assert.equal(powerOf(id), null);
  assert.equal(bossHpEase(165, "payon_cave"), STARTER.payon_cave.hp); assert.equal(bossHpEase(700, "c2_nif"), .6); assert.equal(damageEase(640, "c2_nif"), .65);
  for (const c of CHAPTERS.slice(3)) for (const id of [...c.stages, ...c.side ?? []]) { const power = powerOf(id); assert.equal(bossHpEase(700, id), power.mvp); assert.equal(bossHpEase(700, id, true), power.mini); assert.equal(damageEase(700, id), power.dmg); assert.ok(power.mini < power.mvp && power.dmg >= c.power.dmg); }
});
test("舊存檔打過併掉的關卡，進度不會倒退", () => {
  // 併掉之前的主線順序：打過任何一關，它前面還留著的關卡都要開著，再加下一關。
  const old = ["prontera", "sewer", "sunken", "byalan", "payon", "payon_cave", "prt_castle", "geffen", "goblin_camp", "goblin_throne", "pyramid", "orc_village", "labyrinth", "glast_heim", "geffen_dungeon", "clock_tower", "biolab_b1", "gl_knt01", "gl_prison1", "c2_glast", "c2_nif",
    "c3_amatsu", "c3_gefenia", "c3_thor", "c3_thanatos", "c4_juperos", "c4_kiel", "c4_biolab", "c4_biolab3", "c5_sograt", "c5_anthell", "c5_sphinx", "c5_rift", "bd1_ma_fild", "bd1_ma_buwaya", "bd1_ma_turtle", "bd1_ma_hosp", "bd1_ma_lake",
    "bd1_lava_f1", "bd1_lava_b", "bd1_marsh_f1", "bd1_marsh_b", "bd1_relic_f1", "bd1_relic_b", "bd1_phant_f1", "bd1_phant_b"];
  assert.deepEqual(old.filter(id => !(id in RETIRED)), [...ORDER]);
  old.forEach((id, i) => {
    const kept = old.slice(0, i + 2).filter(row => !(row in RETIRED)), open = ORDER.filter(row => stageOpen(row, beat(id)));
    for (const row of kept) assert.ok(open.includes(row), `${id} → ${row}`);
    assert.ok(open.length <= old.slice(0, i + 1).filter(row => !(row in RETIRED)).length + 1, id + " 不能多開");
  });
  for (const { into, same } of Object.values(RETIRED)) assert.ok(chapterIndex(into) >= 0 && (same || guestsOf(into).length));
});
