// 真瀏覽器（電腦與手機尺寸）：新角色從 Lv 1 開始，打關卡升級，依序二轉、三轉；早先補滿等的角色不會被降級。
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";

await Promise.all(Object.entries({ desktop: { width: 1180, height: 800 }, phone: { width: 390, height: 844 } }).map(async ([size, viewport]) => {
  const lab = await openLab({ viewport, rules: { openAll: false } });
  try {
    const page = await lab.person(size);
    await page.click("#sp-play");
    await page.locator("#charselect:not(.hidden)").waitFor();
    await page.locator("#charselect .char-slot.empty, #charselect .slot.empty, #btn-create, #btn-new").first().click({ timeout: 3000 }).catch(() => {});
    if (!await page.locator("#charcreate:not(.hidden)").count()) await page.locator("#charselect button").filter({ hasText: /建立|新角色|創/ }).first().click();
    await page.locator("#charcreate:not(.hidden)").waitFor();
    const names = await page.locator("#cc-jobs .job-btn").allInnerTexts();
    assert.equal(names.length, await page.evaluate(() => jobsLab.starters().length));
    assert.ok(!names.some(name => /盧恩騎士|咒術士/.test(name)), names.join("、"));
    await page.locator("#cc-jobs .job-btn").first().click();
    await page.fill("#cc-name", "Newbie");
    await lab.shot(page, `level-${size}-1-create`);
    await page.click("#cc-ok");
    await page.locator("#charselect:not(.hidden)").waitFor();
    const id = await page.evaluate(() => jobsLab.all().at(-1).id), hero = () => page.evaluate(id => jobsLab.all().find(c => c.id === id), id);
    const fresh = await hero();
    assert.deepEqual([fresh.level, fresh.jobLevel, fresh.thirdJob], [1, 1, undefined]);

    // 打一場：用實際錄到的普隆德拉一場經驗量（怪物 Lv 1～8），照結算流程升級。
    const after = await page.evaluate(async id => {
      const game = await jobsLab.battle(jobsLab.all().find(c => c.id === id), 12);
      for (const [i, exp] of [940, 866, 1175, 1170, 1260, 732, 1070, 1092].entries()) for (let n = 0; n < 40; n++) game.charExp.kill(i + 1, exp / 40);
      return { base: game.charExp.base, hero: jobsLab.settle(id, game) };
    }, id);
    assert.ok(after.base > 0 && after.hero.level > 1 && after.hero.level < 40 && after.hero.jobLevel > 1, JSON.stringify([after.base, after.hero.level, after.hero.jobLevel]));

    // Job 50 才能二轉；三轉要練滿並通過指定關卡，轉職後從 1 級開始練。
    const second = await page.evaluate(id => {
      const c = jobsLab.all().find(c => c.id === id);
      Object.assign(c, { level: 60, jobLevel: 50, stagesCleared: ["prontera", "sewer", "prt_castle"], glastRescued: true });
      jobsLab.promote(c, "knight"); jobsLab.save(c);
      return jobsLab.all().find(c => c.id === id);
    }, id);
    assert.equal(second.job, "knight");
    const open = async change => {
      await page.evaluate(([id, change]) => { const c = jobsLab.all().find(c => c.id === id); Object.assign(c, change); jobsLab.save(c); return jobsLab.enter(c); }, [id, change]);
      await page.waitForFunction(() => jobsLab.plaza());
      await page.evaluate(() => jobsLab.openCharacter());
      await page.locator('[data-tab="talents"]').first().click();
      await page.click(".third-tab");
    };
    await open({});
    assert.ok(await page.locator(".third-change").first().isDisabled());
    assert.ok(await page.locator(".third-needs li:not(.met)").count() >= 2);
    await lab.shot(page, `level-${size}-2-locked`);
    await open({ advancedJob: "lord_knight", jobLevel: 100, stagesCleared: ["prt_castle", "glast_heim", "geffen_dungeon"] });
    await page.locator(".third-change:not([disabled])").first().click();
    await page.click("#npc-options button.primary");
    await page.locator(".asc-core").waitFor();
    assert.match(await page.innerText(".asc-core"), /盧恩騎士/);
    assert.equal((await hero()).thirdJob.level, 1);
    const grown = await page.evaluate(id => jobsLab.settle(id, { charExp: { base: 0, job: 60000 } }), id);
    assert.ok(grown.thirdJob.level > 1 && grown.thirdJob.level < 70 && grown.jobLevel === 100, JSON.stringify(grown.thirdJob));
    await open({});
    const points = await page.evaluate(async id => { const chart = await import(new URL("extensions/content/star/chart.js", document.baseURI)), c = jobsLab.all().find(c => c.id === id), s = chart.starState(c), a = chart.ascendancy(c); return [s.points.fromLevel, s.points.total - s.points.fromLevel - s.points.fromBoss, s.left, a.total, a.left]; }, id);
    assert.ok(points[0] > 20 && points[0] < 45, JSON.stringify(points));
    assert.deepEqual(points.slice(1), [0, 0, Math.floor(8 * grown.thirdJob.level / 70), 0], "點數照等級給，推薦路線只花拿到的點數");
    await lab.shot(page, `level-${size}-3-third`);
    // 推薦屬性只用目前等級的點數。
    await page.locator('[data-tab="stats"]').first().click().catch(() => {});
    if (await page.locator("#cp-stat-reset-auto").isVisible()) await page.click("#cp-stat-reset-auto");
    assert.ok(await page.evaluate(id => jobsLab.statsLeft(jobsLab.all().find(c => c.id === id)) >= 0, id));

    // 已經是滿等的存檔照舊。
    const full = await page.evaluate(() => { const c = Object.assign(jobsLab.hero("rune_knight", { third: 0 }), { slot: 1, name: "Full" }); jobsLab.save(c); const s = jobsLab.all().find(h => h.id === c.id); return [s?.level, s.jobLevel, s.thirdJob.level, Object.keys(s.thirdJob.talents).length > 5]; });
    assert.deepEqual(full, [99, 100, 70, true]);
    assert.deepEqual(lab.errors, []);
    console.log(size, "PASS", `一場 ${after.hero.level} 級`);
  } finally { await lab.close(); }
}));
