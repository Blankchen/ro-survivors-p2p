// 各職業的傷害補正與頭目血量。
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const base = new URL("../ro-survivors-frontend-2026-12-02/extensions/content/", import.meta.url), at = path => import(new URL(path, base));
const { JOB_POWER, jobPower } = await at("jobs/balance.js"), state = await at("jobs/state.js"), { bossHpEase } = await at("fairness.js");
const data = JSON.parse(await readFile(new URL("data/jobs.json", base), "utf8"));
for (const [id, job] of Object.entries(data.jobs)) state.registerJob(state.defineJob(id, job, data.layout, (await at(`jobs/${id}.js`)).default));
const hero = (job, third) => ({ id: "t", job, level: 99, jobLevel: 100, ...third && { thirdJob: { id: third, level: 70, exp: 0, talents: {} } } });
test("每個三轉職業都有補正；一轉與對戰不調整", () => {
  assert.deepEqual(Object.keys(JOB_POWER).sort(), [...state.thirdDefs.keys()].sort());
  for (const [id, row] of Object.entries(JOB_POWER)) assert.equal(row.length, 1 + state.thirdDefs.get(id).branches.length, id);
  assert.equal(jobPower(hero("knight")), JOB_POWER.rune_knight[0]); assert.equal(jobPower(hero("swordsman")), 1);
  assert.equal(jobPower({ ...hero("knight"), level: 0 }) > .99, true); assert.equal(jobPower({ ...hero("knight"), pvpWeapon: 1 }), 1);
});
test("深淵之湖的三隻頭目血量減半", () => { assert.equal(bossHpEase(0, "abyss_03"), .5); assert.equal(bossHpEase(0, "abyss_03", true), .5); });
