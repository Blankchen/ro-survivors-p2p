// 星盤珠寶：手機上打贏一場掉珠寶、結算看得到，到星盤嵌上、換、拿下，能力值真的變；重新整理後還在。
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";

const lab = await openLab({ viewport: { width: 390, height: 844 } });
try {
  const page = await lab.person("jewel");
  const ready = () => page.waitForFunction(() => window.jobsLab && !document.querySelector("#sp-play")?.disabled, null, { timeout: 120000 });
  const fits = async name => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}：不可左右捲動`);
  const tab = async () => {
    await page.evaluate(() => window.jobsLab.enter(window.jobsLab.read() ?? window.jobsLab.hero("rune_knight", { third: 0 })));
    await page.waitForFunction(() => window.jobsLab.plaza());
    await page.evaluate(() => { window.jobsLab.openCharacter(); document.querySelector('[data-tab="talents"]')?.click(); });
    await page.locator(".star-tab").click();
    await page.locator('[data-mode="chart"]').click();
  };
  const owned = () => page.evaluate(() => Object.entries(window.jobsLab.stash().materials).filter(([id]) => id.startsWith("star_jewel_")));
  const saved = () => page.evaluate(() => window.jobsLab.read().starChart), stats = () => page.evaluate(() => { const s = window.jobsLab.stats(window.jobsLab.read()); delete s.ext; return JSON.stringify(s); });

  // 打輸不掉；第一次打贏一定掉一顆，結算畫面有寫。
  const finish = win => page.evaluate(async win => {
    const L = window.jobsLab; if (!L.read()) L.save(L.hero("rune_knight", { third: 0 }));
    const game = await L.battle(L.read(), 1);
    game.time = 300; game.state = "over"; game.events.onGameOver(win);
  }, win);
  await finish(false); await page.waitForSelector("#go-stats .go-box"); assert.deepEqual(await owned(), []);
  await finish(true); await page.waitForSelector(".go-jewel");
  assert.equal((await owned()).length, 1);
  assert.match(await page.locator(".go-jewel").innerText(), /獲得星盤珠寶[\s\S]*珠寶（1）[\s\S]*星位/);
  await page.locator(".go-jewel").scrollIntoViewIfNeeded(); await fits("結算");
  await lab.shot(page, "jewel-drop");

  await page.reload(); await ready();
  await page.evaluate(() => { const L = window.jobsLab, s = L.stash(); Object.assign(s.materials, { star_jewel_focus: 6, star_jewel_stone: 3, star_jewel_leap: 1, star_jewel_void: 1, star_jewel_prism: 0, star_jewel_moon: 0, star_jewel_swift: 0, star_jewel_bright: 0 }); L.saveStash(s); });
  await tab();
  const act = name => page.locator(`[data-act="${name}"]`).click(), node = id => page.locator(`[data-node="${id}"]`).click(), detail = () => page.locator(".star-detail").innerText();
  await node("swordsman.o"); await act("take");
  assert.equal(await page.locator(".star-node.near").count(), 12, "選到星位時圈出範圍");
  assert.match(await detail(), /還沒嵌珠寶/);
  const before = await stats();
  await page.locator('[data-open="jewels"]').click();
  assert.equal(await page.locator("[data-jewel]").count(), 8);
  assert.equal(await page.locator("[data-jewel]:not([disabled])").count(), 4, "沒打到的不能選");
  for (const box of await page.locator("[data-jewel]").all()) assert.ok((await box.boundingBox()).height >= 44);
  await fits("珠寶清單"); await page.waitForTimeout(300); await lab.shot(page, "jewel-list");
  await page.locator('[data-jewel="stone"]').click();
  assert.deepEqual((await saved()).jewels, { "swordsman.o": "stone" });
  assert.notEqual(await stats(), before);
  assert.match(await detail(), /磐石珠寶 ★★☆/);
  await node("swordsman.b4"); assert.match(await detail(), /◆ 磐石珠寶/);
  await node("swordsman.o"); await page.waitForTimeout(300); await lab.shot(page, "jewel-set");

  // 重新整理還在；換成躍星後不用連線，拿下時熄掉，可以復原。
  await page.waitForTimeout(800); await page.reload(); await ready(); await tab();
  assert.deepEqual((await saved()).jewels, { "swordsman.o": "stone" });
  await node("swordsman.o"); await page.locator('[data-open="jewels"]').click(); await page.locator('[data-jewel="leap"]').click();
  const far = await page.evaluate(() => window.jobsLab.read().starChart.nodes.includes("swordsman.n1")) ? "swordsman.k2" : "swordsman.k1";
  await node(far); assert.match(await detail(), /花 1 點/); await act("take");
  assert.ok((await saved()).nodes.includes(far));
  await node("swordsman.o"); await page.locator('[data-open="jewels"]').click(); await page.locator('[data-jewel=""]').click();
  assert.equal(await page.locator(`[data-node="${far}"].on`).count(), 0);
  await act("undo");
  assert.equal(await page.locator(`[data-node="${far}"].on`).count(), 1);
  assert.deepEqual((await saved()).jewels, { "swordsman.o": "leap" });
  assert.equal((await owned()).find(([id]) => id === "star_jewel_leap")[1], 1, "嵌著不會消耗");

  // 帶著珠寶進場打得起來。
  assert.ok(await page.evaluate(async () => { const L = window.jobsLab, game = await L.battle(L.read(), 3); L.run(game, 5); return game.stats.ext.star.levels && game.time > 0; }));
  assert.deepEqual(lab.errors, []);
  console.log("PASS star jewels");
} finally { await lab.close(); }
