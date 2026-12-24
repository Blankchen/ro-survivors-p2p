// 戰鬥右側的倍速、略過展示、自動選取會記住：下一場、重新整理後都沿用；傷害統計不會被按鈕條蓋住。
import { strict as assert } from "node:assert";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { openStageLab } from "./helpers/stage-lab.mjs";

const hook = `Object.assign(window.lab, { Nr, io, speed: () => qc, hud: () => yt, savedSkills });`;
const lab = await openStageLab({ hook }), { page } = lab;
const out = new URL("../test-results/", import.meta.url);
await mkdir(out, { recursive: true });
const control = key => page.locator(`[data-battle-control="${key}"]`);
const start = () => page.evaluate(async () => {
  const hero = lab.st("memory") ?? lab.hero("memory");
  await lab.Zi(lab.st(hero.id), undefined, lab.Nr(), "prontera");
  const w = lab.world(); await w.world3d.whenReady(); w.god = true; lab.hud().update();
});
const read = () => page.evaluate(() => { const w = lab.world(); return [lab.speed(), document.querySelector('[data-battle-control="compact"]').getAttribute("aria-pressed"), !!w.autoPick, !!w.autoChest, !!w.autoDeity]; });
try {
  await page.setViewportSize({ width: 1280, height: 800 });
  await start();
  assert.deepEqual(await read(), [1, "false", false, false, false]);
  await control("speed").click(); await control("speed").click();
  for (const key of ["compact", "autoPick", "autoChest", "autoDeity"]) await control(key).click();
  const on = [3, "true", true, true, true];
  assert.deepEqual(await read(), on);
  await start();
  assert.deepEqual(await read(), on, "下一場沿用");
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.lab && document.querySelector("#sp-play")?.disabled === false);
  await page.evaluate(() => document.querySelector("#splash")?.style.setProperty("display", "none", "important"));
  await start();
  assert.deepEqual(await read(), on, "重新整理後沿用");

  // 傷害統計：各種寬度都不和按鈕條重疊。
  await page.evaluate(() => { const w = lab.world(); w.dmgLog.set("bash", new Map([["", 123456]])); if (document.querySelector("#dps").classList.contains("hidden")) lab.hud().dps.toggle(); lab.hud().dps.next = 0; lab.hud().update(); });
  for (const [width, height] of [[1280, 800], [1920, 1080], [820, 700]]) {
    await page.setViewportSize({ width, height });
    const [dps, strip] = await page.evaluate(() => ["#dps", "#battle-controls"].map(id => { const r = document.querySelector(id).getBoundingClientRect(); return { left: r.left, right: r.right, width: r.width }; }));
    assert.ok(dps.width > 100 && dps.left >= 0 && dps.right <= strip.left, JSON.stringify({ width, dps, strip }));
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: fileURLToPath(new URL("battle-memory.png", out)) });

  // 關掉也會記住；有開場技能的角色，「自動幫我選卡」同步。
  await page.evaluate(() => { const c = lab.st("memory"); c.runSkills = ["bash"]; lab.io(c); });
  await start();
  assert.equal((await read())[2], true);
  await control("autoPick").click(); await control("autoChest").click(); await control("speed").click();
  await start();
  assert.deepEqual(await read(), [1, "true", false, false, true]);
  assert.deepEqual(lab.errors, []);
  console.log("PASS content-battle-memory");
} catch (error) { await page.screenshot({ path: fileURLToPath(new URL("battle-memory-failed.png", out)) }).catch(() => {}); throw error; } finally { await lab.close(); }
