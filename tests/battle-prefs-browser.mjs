// ⚙ 設定「掉落」分頁：電腦與手機尺寸下改設定後，掉落展示、自動賣出與自動選取都照設定，下一場沿用。
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const repo = fileURLToPath(new URL("../", import.meta.url));
const artifacts = new URL("../test-results/battle-prefs/", import.meta.url);
await mkdir(artifacts, { recursive: true });
const server = spawn(process.env.PYTHON ?? "python3", ["serve_local.py", "--no-browser", "--port", "0"], { cwd: repo });
const url = await new Promise((resolve, reject) => {
  let output = "";
  const timeout = setTimeout(() => reject(new Error("Local server did not start")), 10000);
  server.stdout.on("data", data => {
    const match = (output += data).match(/http:\/\/127\.0\.0\.1:\d+\//);
    if (match) { clearTimeout(timeout); resolve(match[0]); }
  });
  server.once("error", reject);
});
const hook = `
window.__prefs={world:()=>W,speed:v=>oW(v),openOptions:()=>{gt("options");du()},
 sold:()=>W.runLoot.map(item=>[item.quality,!!item.autoSold]),
 async start(){
  cl();Gt.hide();Es.ticker.stop();
  const c={...OI('swordsman'),id:'prefs-test',name:'掉落設定測試',slot:0,job:'swordsman',
   look:{gender:'m',hair:1,hairColor:0,cloth:0},record:II(),createdAt:Date.now(),level:60,jobLevel:50};
  io(c);await Zi(st(c.id),undefined,{...An,pace:1},'prontera');
  await W.world3d.whenReady();yt.update();
 }};
`;
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH, args: ["--use-angle=swiftshader"] });
try {
  for (const [name, options] of Object.entries({
    desktop: { viewport: { width: 1280, height: 800 } },
    phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  })) {
    const context = await browser.newContext({ ...options, locale: "zh-TW", serviceWorkers: "block" });
    const page = await context.newPage(), errors = [];
    page.on("pageerror", error => errors.push(error.stack));
    await page.route("**/build/main-B5fPZH1M.js*", async route => {
      const response = await route.fetch();
      await route.fulfill({ response, body: await response.text() + hook });
    });
    await page.goto(url);
    await page.waitForFunction(() => window.__prefs, null, { timeout: 60000 });
    await page.evaluate(() => document.querySelector("#splash")?.style.setProperty("display", "none", "important"));
    await page.evaluate(() => window.__prefs.openOptions());
    await page.locator('[data-opt-tab="loot"]').click();
    const pref = key => page.locator(`[data-battle-pref="${key}"]`);
    await pref("revealFrom").selectOption("4");
    await pref("autoSell").selectOption("3");
    for (const key of ["autoChest", "autoDeity"]) await page.locator(`label:has([data-battle-pref="${key}"])`).click();
    const box = await page.locator(".options-window").evaluate(el => ({ right: el.getBoundingClientRect().right, over: el.scrollWidth - el.clientWidth }));
    assert.ok(box.right <= options.viewport.width && box.over <= 1, `${name}: options window overflows ${JSON.stringify(box)}`);
    await page.screenshot({ path: fileURLToPath(new URL(`${name}-options.png`, artifacts)) });
    await page.locator("#opt-close").click();

    for (const round of [1, 2]) {
      await page.evaluate(() => window.__prefs.start());
      const run = await page.evaluate(() => {
        const w = window.__prefs.world();
        w.state = "playing";
        const low = [];
        for (const quality of [0, 3]) { w.collect({ kind: "loot", ref: 2311, quality }); low.push(w.state); }
        return { low, sold: window.__prefs.sold(), auto: [w.autoPick, w.autoChest, w.autoDeity], toasts: document.querySelectorAll("#toasts .toast").length };
      });
      assert.deepEqual(run.low, ["playing", "playing"], `${name} ${round}: low quality gear paused the fight`);
      assert.deepEqual(run.sold, [[0, true], [3, true]]);
      assert.deepEqual(run.auto, [false, true, true]);
      assert.ok(run.toasts > 0);
      assert.equal(await page.evaluate(() => { const w = window.__prefs.world(); w.collect({ kind: "loot", ref: 2311, quality: 4 }); return w.state; }), "reveal");
      await page.locator("#drop-reveal").waitFor({ state: "visible" });
      assert.deepEqual((await page.evaluate(() => window.__prefs.sold())).at(-1), [4, false]);
      await page.locator("#drop-reveal").waitFor({ state: "hidden" });
    }
    // 掉落畫面的停留時間跟著倍速縮短：1× 4.2 秒、3× 1.4 秒。
    for (const [speed, least, most] of [[1, 3900, 5200], [3, 1200, 2400]]) {
      const shown = await page.evaluate(async speed => {
        const w = window.__prefs.world(); w.state = "playing"; window.__prefs.speed(speed);
        const begun = performance.now();
        w.collect({ kind: "loot", ref: 2311, quality: 4 });
        if (w.state !== "reveal") throw Error("no reveal");
        while (w.state === "reveal") await new Promise(resolve => setTimeout(resolve, 20));
        return performance.now() - begun;
      }, speed);
      assert.ok(shown > least && shown < most, `${name} ${speed}x: reveal lasted ${Math.round(shown)} ms`);
    }
    // 戰鬥中改設定立刻生效；「預設值」把這一頁還原。
    await page.evaluate(() => window.__prefs.openOptions());
    await page.locator('label:has([data-battle-pref="revealOther"])').click();
    assert.equal(await page.evaluate(() => { const w = window.__prefs.world(); w.state = "playing"; w.collect({ kind: "card", ref: 4003, quality: 4 }); return w.state; }), "playing");
    await page.locator("#opt-defaults").click();
    assert.equal(await pref("revealFrom").inputValue(), "0");
    assert.deepEqual(await page.evaluate(() => { const w = window.__prefs.world(); return [w.autoSell, w.autoChest]; }), [null, false]);
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`${name} passed`);
  }
} finally {
  await browser.close();
  server.kill();
}
