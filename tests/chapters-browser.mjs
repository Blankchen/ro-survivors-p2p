// 手機上的章節畫面：鎖章、進度、建議裝備分數與配裝提醒；打贏一關會開下一關。
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";
const lab = await openLab({ viewport: { width: 390, height: 844 } });
try {
  const page = await lab.person("chapters"); page.setDefaultTimeout(15000);
  const enter = mvps => page.evaluate(async mvps => { await jobsLab.enter(Object.assign(jobsLab.hero("rune_knight", { third: 0 }), { equipped: {}, mvpsDefeated: mvps, runSkills: [] })); }, mvps);
  const mvp = await (await enter([]), page.evaluate(() => Object.fromEntries(jobsLab.menuList().map(r => [r[0], r[9]]))));
  const open = async () => { await page.waitForFunction(() => jobsLab.lobby()?.npcs.some(n => n.id === "tower")); await page.evaluate(() => jobsLab.captain()); await page.locator("#stages:not(.hidden)").waitFor(); };
  const cards = () => page.evaluate(() => [...document.querySelectorAll("#stg-list .stg-card")].map(c => [c.dataset.page, !c.classList.contains("locked")]));
  await open();
  const tabs = page.locator("#stg-pages button"); assert.equal(await tabs.count(), 8);
  assert.deepEqual(await tabs.evaluateAll(b => b.map(x => x.textContent.startsWith("🔒"))), [false, ...Array(7).fill(true)]);
  assert.equal((await cards()).filter(c => c[1]).length, 1); assert.match(await page.locator("#stg-gs").textContent(), /第 1 章 南門冒險.*0\/6/);
  await lab.shot(page, "chapters-new");
  await tabs.nth(4).click(); assert.ok(await page.locator("#stg-go").isDisabled()); assert.match(await page.locator(".stg-reqs").textContent(), /建議裝備分數 1500/);
  await page.locator("#stg-close").click();

  // 打到第四章：前三章全開、第四章開到第二關
  await enter([mvp.c3_amatsu]); await open();
  assert.deepEqual(await tabs.evaluateAll(b => b.map(x => x.textContent.startsWith("🔒"))), [false, false, false, false, true, true, true, true]);
  assert.match(await page.locator("#stg-gs").textContent(), /第 4 章 神魔祭典.*1\/4/);
  assert.equal((await cards()).filter(c => c[0] === "3" && c[1]).length, 2); assert.ok(await page.locator("#stg-go").isEnabled());
  assert.match(await page.locator(".stg-reqs").textContent(), /星盤還有 30 點.*還沒選主修技能/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.locator("#loading").waitFor({ state: "hidden" }); await lab.shot(page, "chapters-mid");
  assert.deepEqual(lab.errors, []); console.log("PASS chapters");
} finally { await lab.close(); }
