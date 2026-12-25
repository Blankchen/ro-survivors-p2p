// 真瀏覽器（電腦與手機尺寸）：出發前選滿技能，進場就帶著；升級自動選卡；重新整理後設定仍在。
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";

await Promise.all(Object.entries({ desktop: { width: 1180, height: 800 }, phone: { width: 390, height: 844 } }).map(async ([size, viewport]) => {
  const lab = await openLab({ viewport });
  try {
    const page = await lab.person(size);
    page.setDefaultTimeout(20000);
    await page.evaluate(async () => jobsLab.enter(jobsLab.hero("guillotine_cross", { third: 0 })));
    await page.waitForFunction(() => jobsLab.plaza() && document.querySelector("#loading").classList.contains("hidden"));
    const state = () => page.evaluate(() => { const g = jobsLab.world(); return { slots: [...g.slots], max: g.maxSkills, auto: g.autoPick, level: g.level, pending: g.pendingLevelUps, state: g.state, picker: !document.querySelector("#picker").classList.contains("hidden") }; });

    // 沒選過：照舊從空格子開始。
    await page.evaluate(() => jobsLab.launch("jobs-lab", "payon"));
    const plain = await state();
    assert.equal(plain.max, 7);
    assert.equal(plain.auto, false);
    await page.evaluate(async () => jobsLab.enter(jobsLab.read()));
    await page.waitForFunction(() => jobsLab.plaza() && document.querySelector("#loading").classList.contains("hidden"));

    await page.evaluate(() => jobsLab.captain());
    await page.locator("#stg-skills").click();
    await page.locator("#run-skills:not(.hidden)").waitFor();
    assert.match(await page.locator("#rs-body .tk-tile").first().getAttribute("data-skill"), /^t3|third/, "third-job skills come first");
    for (let i = 0; i < 9; i++) {
      const next = page.locator('#rs-body .tk-tile[aria-pressed="false"]:not([disabled])').first();
      if (!await next.count()) break;
      await next.click();
    }
    const full = await page.locator("#rs-body .tk-slot.on").count();
    assert.equal(full, 7);
    assert.equal(await page.locator('#rs-body .tk-tile[aria-pressed="false"]:not([disabled])').count(), 0, "a full set accepts no more");
    assert.ok(await page.locator("#rs-auto").isChecked());
    for (const id of ["#rs-close", "#rs-auto"]) { const b = await page.locator(id).boundingBox(); assert.ok(b.x >= 0 && b.x + b.width <= viewport.width && b.y + b.height <= viewport.height, id); }
    await lab.shot(page, `run-skills-${size}-1-choose`);
    // Esc 只關掉這個視窗，選關畫面還在。
    await page.keyboard.press("Escape");
    assert.ok(await page.locator("#run-skills").evaluate(e => e.classList.contains("hidden")));
    assert.match(await page.locator("#stg-skills").textContent(), /7\/7/);
    await page.waitForTimeout(300);
    await lab.shot(page, `run-skills-${size}-2-stages`);
    const go = await page.locator("#stg-go").boundingBox();
    assert.ok(go.x + go.width <= viewport.width);
    const chosen = await page.evaluate(() => jobsLab.read().runSkills);

    // 用真的「出發」按鈕進場。
    await page.locator("#stg-go").click();
    await page.getByRole("button", { name: "前往野外" }).click();
    await page.waitForFunction(() => jobsLab.world() && !jobsLab.plaza() && document.querySelector("#loading").classList.contains("hidden"));
    const begun = await state();
    assert.deepEqual([...begun.slots].sort(), [...chosen].sort());
    assert.equal(begun.auto, true);
    // 升級：不跳出選卡畫面，技能自動強化，格子不變。
    const ranks = () => page.evaluate(() => jobsLab.world().weapons.reduce((n, w) => n + w.rank, 0) + [...jobsLab.world().passiveRank.values()].reduce((a, b) => a + b, 0));
    const before = await ranks();
    await page.evaluate(() => { const g = jobsLab.world(); g.pendingLevelUps += 5; g.openLevelUp(); });
    await page.waitForFunction(() => jobsLab.world().pendingLevelUps === 0 && jobsLab.world().state === "playing");
    const after = await state();
    assert.equal(after.picker, false);
    assert.deepEqual(after.slots, begun.slots);
    assert.ok(await ranks() >= before + 5);
    await lab.shot(page, `run-skills-${size}-3-battle`);
    const bar = await page.evaluate(() => [...document.querySelectorAll(".skill-slot")].filter(e => e.offsetParent).map(e => { const r = e.getBoundingClientRect(); return [r.left, r.right]; }));
    assert.ok(bar.every(([l, r]) => l >= 0 && r <= viewport.width), JSON.stringify(bar));

    // 關掉自動：帶著技能，但升級自己選。
    await page.evaluate(() => { const c = jobsLab.read(); c.runAuto = false; jobsLab.save(c); });
    await page.evaluate(() => jobsLab.launch("jobs-lab", "payon"));
    assert.deepEqual([(await state()).slots.length, (await state()).auto], [7, false]);

    await page.reload();
    await page.waitForFunction(() => window.jobsLab && !document.querySelector("#sp-play")?.disabled, null, { timeout: 120000 });
    assert.deepEqual(await page.evaluate(() => [jobsLab.read().runSkills, jobsLab.read().runAuto]), [chosen, false]);
    // 二轉仍是 5 格。
    await page.evaluate(async () => { const c = jobsLab.hero("guillotine_cross", { third: false }); await jobsLab.enter(c); await jobsLab.launch("jobs-lab", "payon"); });
    assert.equal((await state()).max, 5);
    // 放逐：沒帶的整場不出現；帶著的停在 1 級，升級都給別招。不用掉戰鬥中的放逐次數。
    {
    const page = await lab.person(size + "-banish");
    page.setDefaultTimeout(20000);
    await page.evaluate(async () => jobsLab.enter(jobsLab.hero("guillotine_cross", { third: 0 })));
    await page.waitForFunction(() => jobsLab.plaza() && document.querySelector("#loading").classList.contains("hidden"));
    await page.evaluate(() => jobsLab.captain());
    await page.locator("#stg-skills").click();
    const tiles = page.locator("#rs-body .tk-tile[data-skill]"), ids = [];
    for (let i = 0; i < 4; i++) ids.push(await tiles.nth(i).getAttribute("data-skill"));
    await tiles.nth(0).click(); await tiles.nth(1).click();
    await page.locator('#rs-body [data-ban="true"]').click();
    for (const i of [0, 2, 3]) await tiles.nth(i).click();
    await tiles.nth(3).click();
    assert.equal(await page.locator("#rs-body .tk-tile.banned").count(), 1);
    assert.match(await page.locator("#rs-body .tk-tile.capped").innerText(), /只要 1 級/);
    await page.mouse.move(0, 0);
    await lab.shot(page, `run-skills-${size}-0-banish`);
    assert.deepEqual(await page.evaluate(() => [jobsLab.read().runSkills, jobsLab.read().runBans]), [[ids[0], ids[1]], [ids[0], ids[2]]]);
    await page.locator("#rs-close").click();
    assert.match(await page.locator("#stg-skills").textContent(), /2\/7 🚫2/);
    await page.evaluate(() => jobsLab.launch("jobs-lab", "payon"));
    const run = await page.evaluate(() => {
      const g = jobsLab.world(), seen = new Set(), rank = id => g.weapons.find(w => w.id === id)?.rank ?? g.passiveRank.get(id);
      for (let i = 0; i < 100; i++) for (const card of [...g.rollChoices(), ...g.freshChoices(), ...g.upgradeChoices()]) seen.add(card.id);
      const slots = [...g.slots];
      g.pendingLevelUps += 40; g.openLevelUp();
      return { seen: [...seen], slots, ranks: slots.map(rank), used: g.perksMax.banish - g.perksLeft.banish };
    });
    assert.deepEqual([...run.slots].sort(), ids.slice(0, 2).sort());
    assert.ok(!run.seen.includes(ids[0]) && !run.seen.includes(ids[2]) && run.seen.includes(ids[1]) && run.seen.includes(ids[3]), JSON.stringify(run));
    assert.equal(run.used, 0);
    await page.waitForFunction(() => jobsLab.world().pendingLevelUps === 0 && jobsLab.world().state === "playing");
    const after40 = await page.evaluate(ids => { const g = jobsLab.world(); return ids.map(id => g.weapons.find(w => w.id === id)?.rank ?? g.passiveRank.get(id) ?? 0); }, ids);
    console.log(size, "ranks after 40 level-ups", after40);
    assert.ok(after40[0] === 1 && after40[1] > 1 && after40[2] === 0, String(after40));
    }
    assert.deepEqual(lab.errors, []);
    console.log(size, "PASS", chosen.length);
  } catch (error) { if (lab.pages[0]) await lab.shot(lab.pages[0], `run-skills-${size}-failed`); throw error; } finally { await lab.close(); }
}));
