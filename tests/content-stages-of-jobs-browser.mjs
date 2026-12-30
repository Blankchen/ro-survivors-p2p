// 轉職分段：新角色照職業等級一轉→二轉→進階二轉→三轉，直接轉職不會跳過章節；分段以前的角色維持原樣。
//   node tests/content-stages-of-jobs-browser.mjs
import { strict as assert } from "node:assert";
import { openStageLab } from "./helpers/stage-lab.mjs";

const lab = await openStageLab({ hook: `
Object.assign(progress, { skipStory: true, gates: false, openAll: false });
import { STAGED_SINCE } from "../extensions/content/progress.js";
import { CAPS } from "../extensions/content/board/board.js";
window.staged = {
  since: STAGED_SINCE,
  make(createdAt, extra = {}) { io({ ...OI("swordsman", false), id: "staged", slot: 0, name: "Staged", job: "swordsman", look: { gender: "m", hair: 1, hairColor: 0, cloth: 0 }, record: II(), createdAt, ...extra }); js(); },
  set(change) { const c = st("staged"); Object.assign(c, change); io(c); },
  open() { lab.hide(); LG("staged", { onBack() {}, backLabel: "back", onAdvance: stage => aW("staged", stage, () => this.open(), true) }); document.querySelector('[data-tab="talents"]').click(); },
  read() { const c = st("staged"), beaten = c.mvpsDefeated ?? []; return { job: c.job, advanced: c.advancedJob, third: c.thirdJob?.id, level: c.jobLevel, dark: beaten.includes("dark_lord"), stars: thirdJobs.chartState(c).points,
    open: ["prontera", "sewer", "geffen", "glast_heim", "geffen_dungeon", "c3_amatsu"].filter(id => expeditionStageRequirements(c, We.findIndex(s => s.id === id)).unlocked) }; },
  third() { const c = st("staged"), def = thirdJobs.thirdOptions(c)[0]; const ok = thirdJobs.changeToThird(c, def, { cap: h => Wi(h), stageName: Th }); if (ok) io(c); return ok; }, CAPS,
  clear(ids) { this.set({ mvpsDefeated: ids.map(id => We.find(s => s.id === id).mvp.id) }); },
};` });
try {
  const { page } = lab, read = () => page.evaluate(() => staged.read()), set = change => page.evaluate(c => staged.set(c), change);
  const open = () => page.evaluate(() => staged.open()), button = page.locator('.job-advance [data-do="advance"]');
  // 選職業、再選通關獎勵；卡片一直在動，用數字鍵選到視窗關掉為止。
  const choose = async done => {
    for (let i = 0; i < 40; i++) {
      if (await page.evaluate(done) && !await page.locator("#picker").isVisible()) return;
      if (await page.locator("#picker").isVisible()) await page.keyboard.press("1");
      await page.waitForTimeout(500);
    }
    throw Error("轉職沒有完成");
  };
  const since = await page.evaluate(() => staged.since), caps = await page.evaluate(() => staged.CAPS);

  // 新角色：Lv 1 不能轉職，點數照等級給；裝備分數 0 也能照順序進場。
  await page.evaluate(at => staged.make(at), since);
  let now = await read();
  assert.deepEqual([now.job, now.open], ["swordsman", ["prontera"]]);
  assert.ok(now.stars < 3, `${now.stars}`);
  await open(); await button.waitFor();
  assert.equal(await button.isDisabled(), true);
  assert.match(await page.locator(".job-advance").innerText(), /Job Lv 50/);

  // Job 50 → 二轉；打完第一章才有第二章。
  await set({ jobLevel: 50 });
  await page.evaluate(() => staged.clear(["prontera", "sewer", "sunken", "byalan", "payon", "payon_cave"]));
  await open(); await button.click();
  await choose(() => staged.read().job !== "swordsman");
  now = await read();
  assert.ok(["knight", "crusader"].includes(now.job), now.job);
  assert.ok(now.open.includes("geffen") && !now.open.includes("glast_heim"), now.open.join());
  assert.equal(await page.evaluate(() => staged.third()), false, "二轉不能直接三轉");

  // 二轉練到 50 → 進階二轉；不算打過古城，後面的章節還是鎖著。
  await set({ jobLevel: 50 });
  await open(); await button.click();
  await choose(() => staged.read().advanced);
  now = await read();
  assert.equal(now.dark, false);
  assert.ok(!now.open.includes("geffen_dungeon"), now.open.join());

  // 職業等級 100 才能三轉。
  await set({ jobLevel: 99 });
  assert.equal(await page.evaluate(() => staged.third()), false);
  await set({ jobLevel: 100 });
  assert.equal(await page.evaluate(() => staged.third()), true);
  now = await read();
  assert.ok(now.third && now.stars >= caps[2] && now.stars < caps[3], `${now.third} ${now.stars}`);

  // 分段以前的角色：低等三轉保留，星盤點數照三轉等級給。
  await page.evaluate(at => staged.make(at, { job: "knight", promotion: "knight", advancedJob: "lord_knight", glastRescued: true, jobLevel: 5, level: 8, thirdJob: { id: "rune_knight", level: 1, exp: 0, talents: {} } }), since - 1);
  now = await read();
  assert.deepEqual([now.job, now.advanced, now.third, now.stars], ["knight", "lord_knight", "rune_knight", caps[2]]);
  assert.deepEqual(lab.errors, []);
  console.log("PASS");
} catch (error) { await lab.page.screenshot({ path: "test-results/staged-failed.png" }).catch(() => {}); throw error; } finally { await lab.close(); }
