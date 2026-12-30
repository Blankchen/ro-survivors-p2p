// 真瀏覽器：本局素質（C）與本局傷害（K）開著時戰鬥照跑、可以移動、不擋角色與操作；升級選卡、暫停、倒下不會互相卡住；結算用同一套列表。
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";
for (const [size, viewport] of [["pc", { width: 1280, height: 720 }], ["phone", { width: 390, height: 844 }], ["land", { width: 844, height: 390 }]]) {
  const phone = size !== "pc", lab = await openLab({ viewport, ...phone ? { mobile: true } : {} });
  try {
    const page = await lab.person("panels"); page.setDefaultTimeout(20000);
    await page.evaluate(async () => { const c = jobsLab.hero("guillotine_cross", { third: 0 }); jobsLab.tree.switchTree(c, true); await jobsLab.enter(c); });
    await page.waitForFunction(() => jobsLab.plaza() && document.querySelector("#loading").classList.contains("hidden"));
    await page.evaluate(() => jobsLab.launch("jobs-lab", "payon")); await page.locator("#loading").waitFor({ state: "hidden" });
    await page.evaluate(() => { const g = jobsLab.world(); g.hurtPlayer = () => {}; g.gainExp = () => {}; g.dropPickup = () => {};
      const n = ["third_rolling_cutter", "third_cross_impact", "third_cross_ripper_slasher", "envenom", "throw_stone", "sand_attack", "bash", "magnum"]; n.forEach((id, i) => g.dmgLog.set(id, new Map([["", 90000 / (i + 1)], ["Golpe", 4000], ...i < 2 ? [["Sangrado", 12000]] : []]))); });
    const now = () => page.evaluate(() => { const g = jobsLab.world(); return { t: g.time, state: g.state, x: g.player.x, y: g.player.y }; });
    const box = sel => page.locator(sel).boundingBox(), apart = (a, b) => a.x + a.width <= b.x + 1 || b.x + b.width <= a.x + 1 || a.y + a.height <= b.y + 1 || b.y + b.height <= a.y + 1;
    // 畫面中央的角色與常駐按鈕都看得到
    const clear = async sel => { const b = await box(sel), who = { x: viewport.width / 2 - 24, y: viewport.height / 2 - 50, width: 48, height: 70 }; assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.width <= viewport.width && b.y + b.height <= viewport.height, `${size} ${sel} 超出畫面 ${JSON.stringify(b)}`); if (phone) assert.ok(apart(b, who), `${size} ${sel} 擋到角色 ${JSON.stringify(b)}`);
      for (const id of ["#skillbar", "#runitems", "#battle-controls", "#timer-box", "#basic-info", ".tc-pause", "#dps-toggle", "#minimap"]) if (await page.locator(id).first().isVisible()) { const o = await page.locator(id).first().boundingBox(); if (phone || id !== "#minimap") assert.ok(apart(b, o), `${size} ${sel} 蓋到 ${id} ${JSON.stringify([b, o])}`); } };
    const running = async what => { const a = await now(); await page.waitForTimeout(700); const b = await now(); assert.equal(b.state, "playing", what); assert.ok(b.t > a.t + .3 && b.t < a.t + 6, `${what} ${b.t - a.t}`); };
    const stats = () => phone ? page.locator("#run-stats-btn").click() : page.keyboard.press("c"), dps = () => phone ? page.locator("#dps-toggle").click() : page.keyboard.press("k");

    // 開場異象可能送一張戰場卡，先選掉再開始
    for (let i = 0; i < 60 && (await now()).t < 5.5; i++) { if ((await now()).state !== "playing") await page.keyboard.press("1"); await page.waitForTimeout(300); }
    await running("還沒開"); await stats(); await page.locator("#run-stats").waitFor(); await running("素質開著"); assert.doesNotMatch(await page.locator("#run-stats").innerText(), /暫停/); await lab.shot(page, `panel-${size}-stats`); await clear("#run-stats");
    { const a = await now(); if (!phone) { await page.keyboard.down("d"); await page.waitForTimeout(500); await page.keyboard.up("d"); } else await page.evaluate(async () => { const g = jobsLab.world(); g.touchMove.x = 1; await new Promise(r => setTimeout(r, 500)); g.touchMove.x = 0; }); const b = await now(); assert.ok(Math.hypot(b.x - a.x, b.y - a.y) > 20, "開著也能移動"); }
    // 數值跟著更新
    await page.evaluate(() => { const g = jobsLab.world(); window.was = document.querySelector("#run-stats .rs-body").innerText; g.stats = { ...g.stats, maxHp: g.stats.maxHp + 777, damageMult: g.stats.damageMult + 1 }; }); await page.waitForFunction(() => document.querySelector("#run-stats .rs-body").innerText !== window.was);

    // 傷害面板：手機兩個只開一個；電腦可以同時開
    await dps(); await page.locator("#dps").waitFor(); assert.equal(await page.locator("#run-stats").isVisible(), !phone); if (!phone) await stats();
    await running("傷害開著"); await page.waitForTimeout(600); await lab.shot(page, `panel-${size}-dps`); await clear("#dps");
    const rows = page.locator("#dps .dmg-row"); assert.equal(await rows.count(), ({ pc: 5, phone: 3, land: 2 })[size] + 1); assert.match(await rows.last().innerText(), /其他/);
    const shares = (await page.locator("#dps .dmg-share b").allInnerTexts()).map(parseFloat).reduce((a, b) => a + b, 0); assert.ok(Math.abs(shares - 100) < 3, `占比加起來 ${shares}`);
    assert.match(await page.locator("#dps .dmg-total").innerText(), /總傷害[\s\S]*每秒傷害/);
    if (phone) for (const el of await page.locator("#dps .dmg-row, #dps-toggle").all()) assert.ok((await el.boundingBox()).height >= 40);
    await rows.first().click(); assert.match(await page.locator("#dps .dmg-detail").innerText(), /流血|出血/); // 名稱與順序沒變時只換數字，不重畫整張
    { const kinds = () => page.evaluate(() => [...document.querySelectorAll("#dps .dmg-name, #dps .dmg-detail span")].map(el => el.textContent).join()); let kept = false; for (let i = 0; i < 6 && !kept; i++) { const had = await kinds(), keep = await rows.first().elementHandle(); await page.waitForTimeout(1200); if (had === await kinds()) { assert.ok(await keep.evaluate(el => el.isConnected)); kept = true; } } assert.ok(kept); } await rows.first().click();
    const listed = await page.evaluate(() => { const g = jobsLab.world(); let n = 0; for (const m of g.dmgLog.values()) for (const v of m.values()) n += v; return n; }); await rows.last().click(); assert.ok(await rows.count() >= 9); assert.ok(listed > 0); await page.locator("#dps [data-dmg-more]").click();

    // 三倍速：開關面板不快轉
    await page.evaluate(() => { document.querySelector("#battle-speed, #speed-btn"); }); await stats(); await running("三倍前"); await stats(); await running("關掉後不跳秒");
    // 開著時遇到升級選卡：選完繼續打，面板還在
    if (await page.locator("#run-stats").isHidden()) await stats(); await page.evaluate(() => { const g = jobsLab.world(); g.pendingLevelUps = 1; g.openLevelUp(); }); await page.locator("#picker:not(.hidden) .pk-card").first().waitFor(); await page.waitForTimeout(700); for (let i = 0; i < 12 && (await now()).state !== "playing"; i++) { await page.keyboard.press("1"); await page.waitForTimeout(300); } await running("選完卡"); assert.ok(await page.locator("#run-stats").isVisible());
    // 手動暫停照舊會停，關掉面板不會偷偷繼續
    await page.keyboard.press("Escape"); if (await page.locator("#run-stats").isVisible()) assert.fail("Esc 先關面板"); await page.keyboard.press("Escape"); await page.locator("#pause:not(.hidden)").waitFor(); { const a = await now(); await page.waitForTimeout(400); assert.equal((await now()).t, a.t); } await page.keyboard.press("Escape"); await page.waitForFunction(() => jobsLab.world().state === "playing");
    // 倒下：面板自己關，結算用同一套列表
    await stats(); await page.locator("#run-stats").waitFor(); await page.evaluate(() => { const g = jobsLab.world(); g.perksLeft.revive = 0; delete g.hurtPlayer; for (let i = 0; i < 400 && !g.player.dead && g.state === "playing"; i++) { g.hp = 1; g.hurtPlayer(1e9, null); g.step(1 / 60); } }); await page.locator("#gameover:not(.hidden) .go-dps .dmg-row").first().waitFor(); assert.equal(await page.locator("#run-stats").isVisible(), false);
    await page.locator(".go-dps .dmg-total").scrollIntoViewIfNeeded(); await page.waitForTimeout(500); await lab.shot(page, `panel-${size}-result`); assert.ok(await page.locator(".go-dps .dmg-row").count() >= 5); await page.locator(".go-dps .dmg-row").first().click(); assert.ok(await page.locator(".go-dps .dmg-detail").isVisible());
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.deepEqual(lab.errors, []); console.log("PASS", size);
  } catch (error) { if (lab.pages[0]) await lab.shot(lab.pages[0], `panel-${size}-failed`); throw error; } finally { await lab.close(); }
}
