// 廣場與南門都沒有武器商人、郵差；初始武器與收藏商店改在礦石商人的「購買」頁。
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";
const lab = await openLab({ viewport: { width: 390, height: 844 } });
try {
  const page = await lab.person("shop"); page.setDefaultTimeout(15000);
  const id = await page.evaluate(async () => { const c = Object.assign(jobsLab.hero("rune_knight", { third: 0 }), { equipped: {} }), s = jobsLab.stash(); s.kafra = 50000; jobsLab.saveStash(s); await jobsLab.enter(c); return c.id; });
  await page.waitForFunction(() => jobsLab.lobby()?.npcs.some(n => n.id === "tower"));
  const names = () => page.evaluate(() => jobsLab.lobby().npcs.map(n => n.id).sort());
  const plaza = await names(); console.log("plaza", plaza.join());
  for (const gone of ["armory", "postman"]) assert.ok(!plaza.includes(gone));
  for (const kept of ["vendor", "smith", "jeweler", "librarian", "presets", "captain"]) assert.ok(plaza.includes(kept), kept);

  const shop = async shot => {
    await page.evaluate(() => jobsLab.lobby().npcs.find(n => n.id === "vendor").onTalk());
    await page.locator('#shop [data-shop="buy"]').click();
    const before = await page.evaluate(() => [jobsLab.stash().kafra, jobsLab.stash().inventory.length]);
    await page.locator("[data-starter-shop]").scrollIntoViewIfNeeded(); await lab.shot(page, `${shot}-buy`);
    await page.locator("[data-starter-shop]").click(); await page.locator("#npc-text [data-weapon]").first().click();
    const after = await page.evaluate(() => [jobsLab.stash().kafra, jobsLab.stash().inventory.length]);
    assert.equal(after[1], before[1] + 1); assert.ok(after[0] < before[0]);
    assert.equal((await page.locator("#shop-kafra").textContent()).replace(/\D/g, ""), String(after[0]), "底下商店的點數跟著更新");
    await lab.shot(page, `${shot}-starter`);
    await page.locator("[data-standalone-collection]").click(); await page.waitForTimeout(300);
    assert.equal(await page.locator("#npc-text [data-weapon]").count(), 0); await lab.shot(page, `${shot}-collection`);
    for (let i = 0; i < 3 && await page.locator("#npc-dialog:not(.hidden)").count(); i++) await page.locator("#npc-options button").last().click();
    assert.equal(await page.locator("#npc-dialog:not(.hidden)").count(), 0);
    await page.locator("#shop-close").click();
  };
  await shop("merchant-plaza");
  await page.evaluate(id => jobsLab.southGate(id), id);
  await page.waitForFunction(() => document.querySelector("#south-gate-town") && jobsLab.lobby()?.npcs.some(n => n.id === "xmas"), null, { timeout: 60000 });
  await page.waitForFunction(() => document.querySelector("#loading").classList.contains("hidden"));
  const gate = await names(); console.log("gate", gate.join());
  assert.deepEqual(gate.filter(n => n !== "event"), ["captain", "chronicle", "festival", "jeweler", "librarian", "petkeeper", "presets", "smith", "stylist", "vendor", "xmas"]);
  await lab.shot(page, "merchant-gate"); await shop("merchant-gate");
  assert.deepEqual(lab.errors, []); console.log("PASS town merchant");
} finally { await lab.close(); }
