// 真瀏覽器（手機與電腦）：星盤頁挑帶進場的招式、開場只有一招、其他在場內學會也是三轉外觀、續玩不會一次全學會、改版前的進度續玩照舊帶齊。
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";
await Promise.all([["guillotine_cross", "blade", { width: 390, height: 844 }], ["warlock", "comet", { width: 1180, height: 800 }], ["kagerou", "kunai", { width: 1180, height: 800 }]].map(async ([job, route, viewport]) => {
  const lab = await openLab({ viewport }), free = job !== "kagerou"; // 影狼切回舊版星盤，點亮哪些就帶哪些
  try {
    const page = await lab.person("jobs"); page.setDefaultTimeout(20000);
    await page.evaluate(async ([job, route]) => {
      const { routeNodes } = await import(new URL("extensions/content/tree/chart.js", document.baseURI)), { wheelNodes } = await import(new URL("extensions/content/tree/wheel.js", document.baseURI)), c = jobsLab.hero(job, { third: 0 });
      jobsLab.tree.switchTree(c, true); if (job === "kagerou") jobsLab.tree.setClassic(c, true); if (!jobsLab.tree.setStars(c, job === "kagerou" ? routeNodes(job, route, 70) : wheelNodes(job, route, 70), route)) throw Error("route"); await jobsLab.enter(c);
    }, [job, route]);
    await page.waitForFunction(() => jobsLab.plaza() && document.querySelector("#loading").classList.contains("hidden"));
    const lit = () => page.evaluate(() => jobsLab.tree.lit(jobsLab.read()));
    if (free) {
      await page.evaluate(() => { jobsLab.openCharacter(); document.querySelector('[data-tab="talents"]').click(); });
      const was = await lit(), stars = await page.evaluate(() => jobsLab.read().thirdJob.tree.style.nodes); assert.equal(was.length, 6); assert.equal(await page.locator("#cp-opening .opening-chips li").count(), 6);
      await page.locator("#cp-opening").evaluate(el => el.scrollIntoView({ block: "center" })); await lab.shot(page, `kit-${job}-1-row`);
      await page.locator("#cp-opening [data-pick]").click(); assert.ok(await page.locator("[data-kit-row]").count() >= 20); assert.equal(await page.locator("[data-kit-row].on").count(), 6);
      assert.ok(await page.locator("[data-kit-row]:not(.on) [data-kit]").first().isDisabled(), "帶滿就不能再加");
      for (const img of await page.locator("[data-kit-row] img").all()) assert.ok(await img.evaluate(async i => { await i.decode().catch(() => {}); return i.naturalWidth > 0; }));
      assert.ok(!/undefined|NaN/.test(await page.locator(".tm").innerText()));
      // 拿下一招、換成另一招、換打法
      await page.locator(`[data-kit-row="${was[0]}"] [data-kit].on`).click(); assert.equal((await lit()).length, 5);
      const fresh = page.locator("[data-kit-row]:not(.on)").first(), id = await fresh.getAttribute("data-kit-row"); await fresh.locator("[data-kit]").nth(1).click();
      let now = await lit(); assert.equal(now.length, 6); assert.ok(now.includes(id) && !now.includes(was[0]));
      await page.locator(`[data-kit="${id}.a"]`).click(); assert.ok((await page.evaluate(() => jobsLab.read().thirdJob.tree.style.kit)).includes(id + ".a"));
      await page.locator(`[data-kit-row="${id}"]`).evaluate(el => el.scrollIntoView({ block: "center" })); await lab.shot(page, `kit-${job}-2-list`);
      for (const b of await page.locator("[data-kit]").all()) { const box = await b.boundingBox(); assert.ok(box.height >= 40 && box.x >= 0 && box.x + box.width <= viewport.width, JSON.stringify(box)); }
      assert.deepEqual(await page.evaluate(() => jobsLab.read().thirdJob.tree.style.nodes), stars, "換招不動星星");
      await page.locator('[data-do="kitback"]').click(); assert.deepEqual(await lit(), was); assert.ok(await page.locator('[data-do="kitback"]').isDisabled(), "已經是推薦的，沒東西可重置");
      await page.locator(`[data-kit-row="${was[0]}"] [data-kit].on`).click(); await page.locator(`[data-kit="${id}.a"]`).click(); await page.locator('[data-do="kit"]').click(); assert.equal(await page.locator("[data-kit-row]").count(), 0);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.ok((await lit()).includes(id));
    }
    const enter = () => page.evaluate(async () => { await jobsLab.launch("jobs-lab", "payon"); jobsLab.world().hurtPlayer = () => {}; }).then(() => page.locator("#loading").waitFor({ state: "hidden" }));
    const state = () => page.evaluate(() => { const g = jobsLab.world(); return { level: g.level, pending: g.pendingLevelUps, state: g.state, have: g.weapons.map(w => w.id).filter(id => id !== g.basicAttack), name: document.querySelector("#hud-name small").textContent, max: g.maxSkills, locked: g.snapshot().battleCards?.locked ?? [], ups: g.weapons.reduce((n, w) => n + w.rank, 0) }; });
    const kit = await lit(); await enter(); let now = await state(); const start = now;
    assert.equal(now.have.length, 1, "開場只有一招"); assert.deepEqual(new Set([...now.have, ...now.locked]), new Set(kit), "其他都還能學"); assert.equal(await page.locator("#skillbar .skill-slot.locked, .skill-slot.locked").count(), kit.length - 1); assert.deepEqual([now.pending, now.state, now.max], [0, "playing", kit.length]); assert.match(now.name, /十字斬首者|咒術士|影狼/);
    await page.waitForTimeout(1500); await lab.shot(page, `run-jobs-${job}-start`);
    await page.evaluate(() => { const g = jobsLab.world(); g.gainExp((g.expNext - g.exp) / g.stats.expMult + .01); }); await page.waitForTimeout(700);
    now = await state(); assert.deepEqual([now.level, now.pending], [2, 1]);
    const CARD = "#picker:not(.hidden) .pk-slot:not([aria-hidden]) .pk-card"; await page.locator(CARD).first().waitFor(); await page.waitForTimeout(700); await lab.shot(page, `run-jobs-${job}-learn`);
    for (let i = 0; i < 15 && (await state()).pending; i++) { await page.keyboard.press("1"); await page.waitForTimeout(300); }
    now = await state(); assert.deepEqual([now.have.length, now.locked.length, now.pending], [2, kit.length - 2, 0], "選一招學一招"); assert.deepEqual(now.have, [start.have[0], start.locked[0]]);
    await page.evaluate(() => { window.mid = JSON.parse(JSON.stringify(jobsLab.world().snapshot())); }); await enter();
    await page.evaluate(async () => { const { resumeRun } = await import(new URL("extensions/content/run-jobs.js", document.baseURI)); jobsLab.world().restore(window.mid); resumeRun(jobsLab.world()); });
    const mid = await state(); assert.deepEqual([mid.have, mid.locked], [now.have, now.locked], "續玩接著學，不會一次全學會");
    // 改版前存的進度：身上只有兩招一轉技能，續玩時換成現在帶的
    await page.evaluate(() => { const g = jobsLab.world(); window.kept = JSON.parse(JSON.stringify(g.snapshot())); }); await enter();
    await page.evaluate(async () => { const { resumeRun } = await import(new URL("extensions/content/run-jobs.js", document.baseURI)), own = Object.keys(window.kept).find(k => Array.isArray(window.kept[k]) && window.kept[k].some(w => w?.id && w.rank)); window.kept[own] = window.kept[own].slice(0, 2); delete window.kept.battleCards; jobsLab.world().restore(window.kept); resumeRun(jobsLab.world()); /* 進場流程續玩時會補招 */ });
    now = await state(); assert.deepEqual(new Set(now.have), new Set(kit), "續玩也帶齊"); assert.equal(now.level, 2);
    assert.deepEqual(lab.errors, []); console.log("PASS", job, now.have.join());
  } catch (error) { if (lab.pages[0]) await lab.shot(lab.pages[0], `run-jobs-${job}-failed`); throw error; } finally { await lab.close(); }
}));
