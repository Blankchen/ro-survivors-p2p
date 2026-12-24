// 每個三轉職業：隊友畫面會播完多段技能，而且不改動自己的戰鬥。
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fakeGame, loadJob, visualIsHarmless } from "./helpers/jobs-fake-game.mjs";
const { jobs } = JSON.parse(await readFile(new URL("../ro-survivors-frontend-2026-12-02/extensions/content/data/jobs.json", import.meta.url), "utf8"));
for (const id of Object.keys(jobs)) test(`${id} replays every stage of a party member's skill without side effects`, async () => {
  visualIsHarmless(await loadJob(id), assert);
});
test("later stages of a replayed skill are drawn", async () => {
  const job = await loadJob("warlock"), game = fakeGame(job, [[60, 0]]);
  game.cast("comet", true);
  const first = job.drawn.length;
  game.pass(3);
  assert.ok(job.drawn.length > first);
});
