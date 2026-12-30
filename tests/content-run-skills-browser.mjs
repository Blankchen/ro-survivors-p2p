// 真瀏覽器（電腦與手機尺寸）：出發前沒有開場技能視窗；舊天賦在技能星圖帶著的招式都帶進場（開場一招，其他等著學），之前在角色上設定的放逐與自動選卡不再生效。
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";

await Promise.all(Object.entries({ desktop: { width: 1180, height: 800 }, phone: { width: 390, height: 844 } }).map(async ([size, viewport]) => {
  const lab = await openLab({ viewport });
  try {
    const page = await lab.person(size);
    page.setDefaultTimeout(20000);
    const plaza = () => page.waitForFunction(() => jobsLab.plaza() && document.querySelector("#loading").classList.contains("hidden"));
    const state = () => page.evaluate(() => { const g = jobsLab.world(); return { slots: [...g.slots, ...g.snapshot().battleCards?.locked ?? []], open: g.slots.length, max: g.maxSkills, auto: g.autoPick, pending: g.pendingLevelUps, state: g.state, banned: g.banished.size }; });
    await page.evaluate(async () => jobsLab.enter(jobsLab.hero("guillotine_cross", { third: 0 })));
    await plaza();
    await page.evaluate(() => jobsLab.captain());
    await page.locator("#stg-go").waitFor();
    assert.equal(await page.locator("#run-skills, #stg-skills, #cp-run-skills").count(), 0);
    await page.waitForTimeout(300); await lab.shot(page, `run-skills-${size}-1-stages`);
    const go = await page.locator("#stg-go").boundingBox(); assert.ok(go.x >= 0 && go.x + go.width <= viewport.width);

    // 什麼都沒帶：進場自動補滿，不從空格子開始。
    await page.evaluate(() => jobsLab.launch("jobs-lab", "payon"));
    const full = await state(); assert.equal(new Set(full.slots).size, full.max); assert.equal(full.open, 1); assert.deepEqual([full.auto, full.pending, full.state, full.banned], [false, 0, "playing", 0]);

    // 舊存檔：帶著的照樣帶，放逐與自動選卡的設定不理。
    const own = await page.evaluate(() => { const c = jobsLab.read(), own = jobsLab.pool(c).slice(0, 3); Object.assign(c, { runSkills: own, runBans: [own[0]], runAuto: true }); jobsLab.save(c); return own; });
    await page.evaluate(() => jobsLab.launch("jobs-lab", "payon"));
    let now = await state(); assert.ok(own.every(id => now.slots.includes(id))); assert.deepEqual([now.slots.length, now.auto, now.banned], [now.max, false, 0]);
    await page.evaluate(() => { const g = jobsLab.world(); g.pendingLevelUps += 1; g.openLevelUp(); });
    await page.locator("#picker:not(.hidden) .pk-card").first().waitFor(); await page.waitForTimeout(700);
    assert.equal(await page.locator("#picker").getByRole("button", { name: "自動選技能" }).count(), 1);
    await lab.shot(page, `run-skills-${size}-2-pick`);

    // 一轉看不到技能星圖，之前存的開場技能不會卡在身上。
    await page.evaluate(async () => { const c = { ...jobsLab.hero("guillotine_cross", { third: false }), job: "thief", advancedJob: undefined, runSkills: ["envenom"] }; await jobsLab.enter(c); await jobsLab.launch("jobs-lab", "payon"); });
    now = await state(); assert.ok(now.slots.length >= 3, "一轉也帶滿"); const star = await page.evaluate(async () => !!(await import(new URL("extensions/content/star/chart.js", document.baseURI))).starState(jobsLab.read()));
    assert.deepEqual(lab.errors, []);
    console.log(size, "PASS", JSON.stringify({ own, star }));
  } catch (error) { if (lab.pages[0]) await lab.shot(lab.pages[0], `run-skills-${size}-failed`); throw error; } finally { await lab.close(); }
}));
