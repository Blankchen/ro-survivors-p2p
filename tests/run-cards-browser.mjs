// 真瀏覽器（手機與電腦）：星盤職業升級時自動強化，每 4 級跳出戰場卡；重抽、放逐、挑卡、HUD 說明、續玩、自動選技能。
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";

// 畫面會先放一張隱藏的複本暖身動畫，不算在內。
const SLOT = "#picker:not(.hidden) .pk-slot:not([aria-hidden])", CARD = SLOT + " .pk-card";

await Promise.all(Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1180, height: 800 } }).map(async ([size, viewport]) => {
  const lab = await openLab({ viewport });
  try {
    const page = await lab.person(size);
    page.setDefaultTimeout(20000);
    await page.evaluate(async () => {
      const { routeNodes } = await import(new URL("extensions/content/tree/chart.js", document.baseURI));
      const c = jobsLab.hero("guillotine_cross", { third: 0 });
      jobsLab.tree.switchTree(c, true); if (!jobsLab.tree.setStars(c, routeNodes("guillotine_cross", "blade", 70))) throw Error("route");
      c.runAuto = true; // 舊的自動選卡設定不影響戰場卡
      await jobsLab.enter(c);
    });
    await page.waitForFunction(() => jobsLab.plaza() && document.querySelector("#loading").classList.contains("hidden"));
    await page.evaluate(() => jobsLab.launch("jobs-lab", "payon"));
    await page.locator("#loading").waitFor({ state: "hidden" });
    const state = () => page.evaluate(() => { const g = jobsLab.world(); g.hurtPlayer = () => {}; return { level: g.level, pending: g.pendingLevelUps, state: g.state, auto: g.autoPick, ups: g.weapons.reduce((n, w) => n + w.rank, 0), perks: { ...g.perksLeft }, rules: g.stats.ext.rules.length, cards: g.snapshot().battleCards?.ranks ?? {} }; });
    // 開場先選兩招一轉技能（run-jobs-browser.mjs 專門測），這裡直接選掉。
    for (let i = 0; i < 2; i++) { await page.waitForFunction(n => jobsLab.world().state === "levelup" && jobsLab.world().pendingLevelUps === n, 2 - i); await page.waitForTimeout(700); while (await page.evaluate(n => jobsLab.world().pendingLevelUps === n, 2 - i)) { await page.keyboard.press("1"); await page.waitForTimeout(300); } }
    await page.locator("#picker").waitFor({ state: "hidden" });
    const levels = n => page.evaluate(n => { const g = jobsLab.world(); for (let i = 0; i < n; i++) g.gainExp((g.expNext - g.exp) / g.stats.expMult + .01); }, n);
    const start = await state(); assert.equal(start.auto, false);
    await levels(1); await page.waitForTimeout(1500);
    let now = await state(); assert.deepEqual([now.level, now.pending, now.state, now.ups], [2, 0, "playing", start.ups + 1], "一般等級不停下來");

    await levels(1); await page.locator(CARD).first().waitFor();
    now = await state(); assert.deepEqual([now.level, now.pending, now.ups], [3, 1, start.ups + 1]);
    assert.equal(await page.locator(CARD).count(), 3, await page.locator("#pk-cards").innerText()); assert.match(await page.locator("#pk-sub").innerText(), /戰場卡/);
    await page.waitForTimeout(900); await lab.shot(page, `run-cards-${size}-1-pick`);
    assert.ok(await page.locator("#pk-hint").isVisible()); assert.match(await page.locator("#pk-hint").innerText(), /不再出現：這一場不會再抽到/);
    for (const img of await page.locator(SLOT + " .pk-art img").all()) assert.ok(await img.evaluate(i => i.naturalWidth > 0));
    for (const card of await page.locator(CARD).all()) { const b = await card.boundingBox(); assert.ok(b.x >= 0 && b.x + b.width <= viewport.width, JSON.stringify(b)); }
    const names = () => page.locator(SLOT + " .pk-name").allInnerTexts(), act = async label => { await page.locator(SLOT).first().getByRole("button", { name: label }).evaluate(b => b.click()); await page.waitForTimeout(700); };
    const first = await names(); await act("重抽"); const second = await names(); assert.notEqual(second[0], first[0]); assert.deepEqual(second.slice(1), first.slice(1));
    await act("不再出現"); const third = await names(); assert.notEqual(third[0], second[0]); assert.equal(third.length, 3);
    now = await state(); assert.deepEqual([start.perks.reroll_card - now.perks.reroll_card, start.perks.banish - now.perks.banish], [1, 1]);
    while ((await state()).pending) { await page.keyboard.press("1"); await page.waitForTimeout(300); }
    await page.locator("#picker").waitFor({ state: "hidden" });
    now = await state(); assert.equal(Object.values(now.cards).reduce((a, b) => a + b, 0), 1); assert.deepEqual([now.pending, now.state], [0, "playing"]);

    // 固定拿幾張看效果與說明
    await page.evaluate(had => { const g = jobsLab.world(); for (const id of ["tally", "tally", "blast", "ward"].slice(had ? 1 : 0)) g.applyCard({ id: "battle:" + id }); }, now.cards.tally);
    const slot = page.locator('#runitems [data-item="battle-cards"]'); await slot.waitFor(); await slot.hover();
    await page.locator("#skill-tip:not(.hidden)").waitFor(); assert.match(await page.locator("#skill-tip").innerText(), /殺意累積 II[\s\S]*每擊倒 40 隻/);
    const box = await slot.boundingBox(); assert.ok(box.x >= 0 && box.x + box.width <= viewport.width);
    await lab.shot(page, `run-cards-${size}-2-tip`);

    // 續玩：存檔後重新進場還在，戰鬥照跑
    const kept = (await state()).cards; await page.evaluate(() => { window.kept = JSON.parse(JSON.stringify(jobsLab.world().snapshot())); });
    await page.evaluate(async () => { await jobsLab.launch("jobs-lab", "payon"); jobsLab.world().restore(window.kept); });
    now = await state(); assert.deepEqual(now.cards, kept); assert.ok(now.rules > start.rules);

    // 預設自己挑；按「自動選技能」後這張和之後的都自動選，關掉又停下來。舊存檔角色上的設定不理。
        await levels(4); await page.locator(CARD).first().waitFor(); await page.waitForTimeout(600); await lab.shot(page, `run-cards-${size}-3-auto`);
    await page.locator("#pk-bar").getByRole("button", { name: "自動選技能" }).click(); await page.waitForFunction(() => !jobsLab.world().pendingLevelUps && jobsLab.world().state === "playing");
    await levels(8); await page.waitForFunction(() => !jobsLab.world().pendingLevelUps && jobsLab.world().state === "playing"); assert.equal((await state()).auto, true);
    await page.evaluate(() => { const p = JSON.parse(localStorage.getItem("ro-survivors:battle-prefs")); if (p.autoPick !== true) throw Error("沒有記住"); localStorage.setItem("ro-survivors:battle-prefs", JSON.stringify({ ...p, autoPick: false })); });
    await page.evaluate(() => { const c = jobsLab.read(); c.cardAuto = c.runAuto = true; jobsLab.save(c); return jobsLab.launch("jobs-lab", "payon"); }); now = await state(); assert.deepEqual([now.auto, now.pending, now.cards], [false, 2, {}], "新的一場從頭開始，開場兩招自己選");
    for (let i = 0; i < 2; i++) { await page.locator(CARD).first().waitFor(); await page.waitForTimeout(700); while (await page.evaluate(n => jobsLab.world().pendingLevelUps === n, 2 - i)) { await page.keyboard.press("1"); await page.waitForTimeout(300); } }
    await page.locator("#picker").waitFor({ state: "hidden" });
    // 隊員的等級由隊長送來：一次跳 10 級，只剩該挑的那幾張（3、7、11 級的戰場卡、5 級的一轉進化、9 級的選流派與二轉招式）
    const party = await page.evaluate(() => { const g = jobsLab.world(), ups = () => g.weapons.reduce((n, w) => n + w.rank, 0), before = ups(); g.netEcon(11, 0, 1e6, 0, 0); return [g.pendingLevelUps, ups() - before]; });
    assert.deepEqual(party, [6, 5]);
    // 對戰與公會戰維持原本的卡
    assert.ok(await page.evaluate(() => { const g = jobsLab.world(); g.guildWar = {}; const ok = g.rollChoices().every(c => !c.id.startsWith("battle:")); g.guildWar = null; return ok; }));
    assert.deepEqual(lab.errors, []); console.log("PASS", size, first.join(), JSON.stringify(now.perks));
  } catch (error) { if (lab.pages[0]) await lab.shot(lab.pages[0], `run-cards-${size}-failed`); throw error; } finally { await lab.close(); }
}));
