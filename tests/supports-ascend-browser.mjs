// 手機上真的嵌輔助寶石、選昇華：看得到說明、滿了會擋、重新整理後還在、進場真的生效。
import { strict as assert } from "node:assert";
import { openLab, openMore } from "./helpers/jobs-lab.mjs";
const lab = await openLab({ viewport: { width: 390, height: 844 } });
try {
  const page = await lab.person("gems"); page.setDefaultTimeout(10000);
  const open = async () => { await page.evaluate(() => jobsLab.enter(jobsLab.read() ?? Object.assign(jobsLab.hero("rune_knight", { third: 0 }), { equipped: {}, runSkills: ["third_ignition_break", "bash"] }))); await page.waitForFunction(() => jobsLab.plaza()); await page.evaluate(() => { jobsLab.openCharacter(); document.querySelector('[data-tab="talents"]')?.click(); }); };
  const saved = () => page.evaluate(() => { const c = jobsLab.read(); return { gems: c.starChart?.supports, main: c.starChart?.main, ascend: c.thirdJob.ascend }; });
  const wide = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  await open();

  // 昇華
  await page.locator(".third-tab").click();
  assert.equal(await page.locator(".sk-more[open]").count(), 0, "進階設定預設收合"); await openMore(page); assert.equal(await page.locator("[data-ascend]").count(), 4);
  for (const box of await page.locator("[data-ascend]").all()) assert.ok((await box.boundingBox()).height >= 44);
  await page.locator('[data-ascend="runes"]').click(); await page.locator('[data-ascend="spears"]').click();
  assert.deepEqual((await saved()).ascend, ["runes", "spears"]);
  assert.ok(await page.locator('[data-ascend="giant"]').isDisabled());
  assert.ok(await wide()); await page.locator(".third-ascend").scrollIntoViewIfNeeded(); await lab.shot(page, "ascend-phone");

  // 輔助寶石
  await page.locator(".star-tab").click(); await openMore(page);
  assert.equal(await page.locator("[data-gem]").count(), 13); assert.equal(await page.locator(".gem-slots > *").count(), 3);
  await page.locator('[data-open="main"]').click(); await page.locator('[data-main="third_ignition_break"]').click();
  for (const id of ["multi", "focus", "chain"]) await page.locator(`.gem-list [data-gem="${id}"]`).click();
  assert.deepEqual(await saved(), { gems: ["multi", "focus", "chain"], main: "third_ignition_break", ascend: ["runes", "spears"] });
  assert.ok(await page.locator('.gem-list [data-gem="wide"]').isDisabled()); assert.ok(await page.locator('.gem-list [data-gem="heavy"]').isDisabled());
  assert.ok(await wide()); await page.locator(".gem-slots").scrollIntoViewIfNeeded(); await lab.shot(page, "gems-phone");
  await page.locator('.gem-slots [data-gem="chain"]').click(); assert.deepEqual((await saved()).gems, ["multi", "focus"]);
  await page.locator('.gem-list [data-gem="heavy"]').click();
  // 星盤重置不會弄丟輔助
  await page.locator('[data-open="plans"]').click(); await page.locator("[data-plan]").first().click(); await page.locator('[data-act="reset"]').click();

  const before = await saved(); assert.deepEqual(before.gems, ["multi", "focus", "heavy"]);
  await page.waitForTimeout(800); await page.reload(); await page.waitForFunction(() => window.jobsLab && !document.querySelector("#sp-play")?.disabled, null, { timeout: 120000 });
  assert.deepEqual(await saved(), before);

  const fight = await page.evaluate(async () => {
    const L = jobsLab, id = "third_ignition_break", c = L.read(), out = {};
    const game = await L.battle(c, 6), look = () => { L.reset(game, [id]); const w = game.weapons.find(w => w.id === id); return { cd: w.finalCooldown(game), count: w.mod(game).count, r: w.radiusNow(game) }; };
    const on = look(); out.gems = [...game.stats.ext.gems.on]; out.ascend = game.stats.ext.rules.map(r => r[0]);
    // 流血真的扣血
    const bleed = supports => { c.starChart = { ...c.starChart, supports }; game.loadout = L.loadout(c); L.reset(game, [id]); const e = game.labMobs[0]; game.damageEnemy(e, 1000, { src: id, ...game.weapons.find(w => w.id === id).mod(game).hit }); const hp = e.hp; game.weapons.length = 1; for (let i = 0; i < 80; i++) { game.state = "playing"; game.updateEnemies(.05, .05); } return hp - e.hp; };
    out.bleeds = [bleed([]), bleed(["bleed"])];
    c.starChart = { ...c.starChart, supports: [] }; game.loadout = L.loadout(c); const off = look();
    out.change = [on.cd / off.cd > 1.4, on.count - off.count, on.r < off.r];
    return out;
  });
  console.log(JSON.stringify(fight));
  assert.deepEqual([fight.gems, fight.ascend, fight.change], [["multi", "focus", "heavy"], ["spread", "after"], [true, 2, true]]);
  assert.ok(fight.bleeds[1] > fight.bleeds[0]);
  assert.deepEqual(lab.errors, []); console.log("PASS supports and ascendancy");
} finally { await lab.close(); }
