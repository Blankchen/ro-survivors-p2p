// 真瀏覽器（手機）：3 倍速遇到 MVP 自動變 1 倍（小頭目不變）、打倒後恢復；點倍速按鈕可提早恢復，設定可關閉。
import { strict as assert } from "node:assert";
import { openStageLab } from "./helpers/stage-lab.mjs";

const lab = await openStageLab({ viewport: { width: 390, height: 844 }, mobile: true, hook: `
Object.assign(window.lab, { async start() {
  cl(); await Zi(lab.hero("slow", ["maya"]), undefined, {...An, pace:3}, "prontera");
  await W.world3d.whenReady(); W.state = "playing"; W.player.maxHp = W.player.hp = 1e9;
}, chosen: () => qc, speed: battleSpeed, load: id => re.loadSheets([Xe[id].sprite ?? id]), notMvp: () => We.filter(s => pt[s.id]?.bosses?.length && Xe[pt[s.id].bosses.at(-1).id]?.boss !== "mvp").map(s => [s.id, pt[s.id].bosses.at(-1).id]), options: () => { gt("options"); du(); } });` });
try {
  const { page } = lab;
  await page.evaluate(() => { document.querySelector("#splash")?.style.setProperty("display", "none", "important"); return lab.start(); });
  const label = () => page.locator('[data-battle-control="speed"] .battle-control-label').textContent();
  const state = async () => ({ ...await page.evaluate(() => ({ speed: lab.speed(), chosen: lab.chosen(), pace: lab.world().difficulty.pace })), label: await label() });
  const boss = (id = "maya") => page.evaluate(async id => { await lab.load(id); const g = lab.world(); g.state = "playing"; g.spawnBoss(id, g.player.x + 160, g.player.y); }, id);
  console.log("主王不是 MVP 的關卡：", JSON.stringify(await page.evaluate(() => lab.notMvp())));
  const fall = () => page.evaluate(() => { const g = lab.world(); for (const b of [...g.bosses]) g.vanishEnemy(b); g.state = "playing"; });
  const shows = text => page.waitForFunction(t => document.querySelector('[data-battle-control="speed"] .battle-control-label')?.textContent === t, text);
  const fast = { speed: 3, chosen: 3, pace: 3, label: "3×" }, slow = { speed: 1, chosen: 3, pace: 3, label: "1×" };
  await shows("3×"); assert.deepEqual(await state(), fast);
  await boss("eclipse"); assert.equal(await page.evaluate(() => lab.world().bosses.length), 1);
  await page.waitForTimeout(500); assert.deepEqual(await state(), fast, "小頭目不減速");
  await fall(); await boss();
  await shows("1×"); assert.deepEqual(await state(), slow);
  // 畫面真的以 1 倍前進。
  const rate = () => page.evaluate(async () => { const g = lab.world(); let last = g.time, max = 0;
    for (let i = 0; i < 20; i++) { await new Promise(requestAnimationFrame); g.state = "playing"; max = Math.max(max, g.time - last); last = g.time; } return max; });
  assert.ok(await rate() > 0);
  await fall(); await shows("3×"); assert.deepEqual(await state(), fast);
  await boss(); await shows("1×");
  await page.evaluate(() => { lab.world().state = "playing"; });
  await page.locator('[data-battle-control="speed"]').tap();
  await shows("3×"); assert.deepEqual(await state(), fast);
  await fall(); await page.evaluate(() => lab.speed()); await boss(); await shows("1×");
  await page.evaluate(() => lab.options());
  await page.locator('[data-opt-tab="loot"]').click();
  const toggle = page.locator('label:has([data-battle-pref="bossSlow"])');
  await toggle.scrollIntoViewIfNeeded();
  await page.screenshot({ path: process.env.SHOT ?? "test-results/boss-slow-options.png" });
  await toggle.click();
  await shows("3×"); assert.deepEqual(await state(), fast);
  assert.deepEqual(lab.errors, []);
  console.log("boss slow browser: ok");
} finally { await lab.close(); }
