// 真瀏覽器：一轉、二轉、三轉各一個職業，選 A 招進場→重置→選 B 招進場，開場招式真的跟著換；重新整理後也一樣；進行中的那一場不變。
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";
const CASES = [["劍士（一轉）", { width: 1280, height: 720 }, 1], ["刺客（二轉）", { width: 390, height: 844 }, 2], ["十字斬首者（三轉）", { width: 1280, height: 720 }, 3]];
for (const [title, viewport, rank] of CASES) {
  const lab = await openLab({ viewport, ...viewport.width < 500 ? { mobile: true } : {} });
  try {
    const page = await lab.person("opening"); page.setDefaultTimeout(20000);
    await page.evaluate(async rank => {
      const c = jobsLab.hero("guillotine_cross", { third: rank === 3 ? 0 : false });
      if (rank === 1) Object.assign(c, { job: "swordsman", advancedJob: undefined, promotion: undefined, thirdJob: undefined, talents: { bash: 1 } }); if (rank === 2) Object.assign(c, { advancedJob: undefined, thirdJob: undefined });
      if (rank === 3) jobsLab.tree.switchTree(c, true);
      await jobsLab.enter(c);
    }, rank);
    const ready = () => page.waitForFunction(() => window.jobsLab && jobsLab.plaza() && document.querySelector("#loading").classList.contains("hidden"));
    await ready();
    const talents = async () => { await page.evaluate(() => { jobsLab.openCharacter(); document.querySelector('[data-tab="talents"]').click(); }); await page.locator("#cp-opening:not(.hidden)").waitFor(); };
    const line = () => page.locator("#cp-opening .opening-now").innerText(), order = () => page.evaluate(() => jobsLab.read().runOrder ?? []);
    const begin = async () => { await page.evaluate(() => jobsLab.launch("jobs-lab", "payon")); await page.locator("#loading").waitFor({ state: "hidden" }); return page.evaluate(() => { const g = jobsLab.world(); return { have: g.weapons.map(w => w.id).filter(id => id !== g.basicAttack), next: g.snapshot().battleCards?.locked ?? [] }; }); };
    const pick = async (at, not = "") => { await page.locator("#cp-opening [data-opening]").click(); await page.locator("#opening-popup").waitFor(); const id = await page.evaluate(([at, not]) => [...document.querySelectorAll("#opening-popup .opening-list li")].slice(at - 1).map(li => li.dataset.id).find(id => id !== not), [at, not]); await page.locator(`#opening-popup [data-first="${id}"]`).click(); await page.waitForTimeout(350); await lab.shot(page, `opening-${rank}-pick`); await page.locator("#opening-popup [data-done]").click(); await page.locator("#opening-popup").waitFor({ state: "detached" }); return id; };

    await talents(); assert.match(await line(), /系統推薦/); await page.waitForTimeout(350); await lab.shot(page, `opening-${rank}-talents`);
    const suggested = await begin(); assert.equal(suggested.have.length, 1);
    await talents(); const a = await pick(3); assert.match(await line(), /你選的/); assert.notEqual(a, suggested.have[0]);
    const one = await begin(); assert.deepEqual(one.have, [a], title); const running = JSON.stringify(one);

    // 重置：回到推薦並說清楚；進行中的那一場不變
    await talents();
    if (rank === 3) { await page.locator('[data-do="reset"]').click(); assert.deepEqual(await order(), [a], "重置星盤不動技能"); assert.match(await page.locator('[data-do="reset"]').innerText(), /重置星盤/); await page.locator("#cp-opening [data-pick]").click(); await page.locator('[data-do="kitback"]').click(); }
    else { await page.evaluate(() => document.querySelector("#cp-reset").offsetParent && document.querySelector("#cp-reset").click()); if (await page.locator('[data-act="reset"]').count()) { assert.ok(await page.locator('[data-act="reset"]').isVisible()); await page.evaluate(() => { const b = document.querySelector('[data-act="reset"]'); b.disabled = false; b.click(); }); } else await page.locator(".overlay:not(.hidden) button", { hasText: /^重置$|^重設$|^重新/ }).last().click(); }
    await page.waitForFunction(() => /系統推薦/.test(document.querySelector("#cp-opening .opening-now").innerText)); assert.deepEqual(await order(), []);
    assert.equal(await page.evaluate(() => { const g = jobsLab.world(); return g ? JSON.stringify({ have: g.weapons.map(w => w.id).filter(id => id !== g.basicAttack), next: g.snapshot().battleCards?.locked ?? [] }) : null; }) ?? running, running);
    assert.deepEqual((await begin()).have, suggested.have);

    await talents(); const b = await pick(2, a); assert.notEqual(b, a); const two = await begin(); assert.deepEqual(two.have, [b], title);
    await page.waitForTimeout(600); await page.reload(); await page.waitForFunction(() => window.jobsLab && !document.querySelector("#sp-play")?.disabled, null, { timeout: 120000 });
    assert.deepEqual(await order(), [b]); await page.evaluate(() => jobsLab.enter(jobsLab.read())); await ready(); const again = await begin(); assert.deepEqual([again.have, again.next], [two.have, two.next], "重新整理後一樣");

    // 出發畫面也看得到、改得了
    await page.evaluate(() => jobsLab.enter(jobsLab.read())); await ready(); await page.evaluate(() => jobsLab.captain()); await page.locator("#stg-opening").waitFor(); assert.doesNotMatch(await page.locator("#stg-opening").innerText(), /推薦/); await page.waitForTimeout(350); await lab.shot(page, `opening-${rank}-stages`);
    await page.locator("#stg-opening").click(); await page.locator("#opening-popup [data-auto]").click(); for (const el of await page.locator("#opening-popup button").all()) { const box = await el.boundingBox(); assert.ok(box.x >= 0 && box.x + box.width <= viewport.width && box.height >= 36, JSON.stringify(box)); } await page.keyboard.press("Escape"); assert.match(await page.locator("#stg-opening").innerText(), /推薦/); assert.ok(await page.locator("#stg-go").isVisible(), "Esc 只關這個視窗");
    assert.deepEqual(lab.errors, []); console.log("PASS", title, suggested.have[0], "→", a, "→ 重置 →", b);
  } catch (error) { if (lab.pages[0]) await lab.shot(lab.pages[0], `opening-${rank}-failed`); throw error; } finally { await lab.close(); }
}
