// 手機上真的選流派：三張卡、選了星盤與天賦收起來、技能都帶得上、重新整理後還在、進場生效、換得回去。加 desktop 用電腦版寬度。
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";
const phone = !process.argv.includes("desktop"), lab = await openLab({ viewport: phone ? { width: 390, height: 844 } : { width: 1180, height: 800 } });
const run = async (job, keys) => {
  const page = await lab.person(job); page.setDefaultTimeout(10000);
  const open = async () => { await page.evaluate(job => jobsLab.enter(jobsLab.read() ?? Object.assign(jobsLab.hero(job, { third: 0 }))), job); await page.waitForFunction(() => jobsLab.plaza()); await page.evaluate(() => { jobsLab.openCharacter(); document.querySelector('[data-tab="talents"]')?.click(); }); await page.locator(".third-tab").click(); };
  const saved = () => page.evaluate(() => { const c = jobsLab.read(); return { style: c.thirdJob.style ?? null, talents: c.thirdJob.talents, run: c.runSkills ?? [] }; });
  await open();
  const before = await saved();
  assert.equal(await page.locator("[data-style]").count(), 3); assert.ok(await page.locator(".tree-board").count() >= 1);
  for (const key of keys) {
    await page.locator(`[data-style="${key}"]`).click();
    const now = await saved(); assert.equal(now.style, key); assert.deepEqual(now.talents, before.talents);
    assert.equal(await page.locator(".tree-board").count(), 0); assert.equal(await page.locator("[data-ascend]").count(), 0);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const box = await page.locator(`[data-style="${key}"]`).boundingBox(); assert.ok(box.height >= 40);
    await page.waitForTimeout(500); await page.locator(".third-styles").evaluate(el => el.scrollIntoView()); await lab.shot(page, `style-${key}-${phone ? "phone" : "desktop"}`);
    // 星盤頁籤整個收起來；七招都已經會，開場技能裡換得到
    assert.equal(await page.locator(".star-tab").count(), 0);
    assert.deepEqual(await page.evaluate(() => { const c = jobsLab.read(), pool = jobsLab.pool(c); return [c.runSkills.length, c.runSkills.filter(id => !pool.includes(id))]; }), [7, []]);
  }
  await page.waitForTimeout(800); const last = await saved(); await page.reload(); await page.waitForFunction(() => window.jobsLab && !document.querySelector("#sp-play")?.disabled, null, { timeout: 120000 });
  assert.deepEqual(await saved(), last); await open();
  await page.locator('[data-style=""]').click(); assert.deepEqual(await saved(), before); assert.equal(await page.locator(".star-tab").count(), 1); assert.ok(await page.locator(".tree-board").count() >= 1);
  await page.locator(`[data-style="${keys[0]}"]`).click();
  const fight = await page.evaluate(async () => { const c = jobsLab.read(), g = await jobsLab.battle(c, 6); jobsLab.reset(g, c.runSkills); jobsLab.run(g, 15); const top = [...g.dmgLog].map(([k, p]) => [k, [...p.values()].reduce((a, b) => a + b, 0)]).sort((a, b) => b[1] - a[1])[0][0]; return { top, main: c.runSkills[0], rules: g.stats.ext.ascend.length, gems: !!g.stats.ext.gems, star: !!g.stats.ext.star }; });
  console.log(job, JSON.stringify(fight)); assert.ok(fight.rules >= 2); assert.ok(!fight.gems && !fight.star && fight.top.startsWith("third_"));
};
try {
  await Promise.all([run("guillotine_cross", ["blade", "execute", "venom"]), run("warlock", ["comet", "sphere", "frost"])]);
  assert.deepEqual(lab.errors, []); console.log("PASS styles");
} finally { await lab.close(); }
