// 打開就是角色列表：第一次直接建立角色並進遊戲，之後略過首頁、選好上次玩的角色；存檔按鈕收進選單。
import { strict as assert } from "node:assert";
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { serve } from "./helpers/stage-lab.mjs";

const out = new URL("../test-results/", import.meta.url);
await mkdir(out, { recursive: true });
const server = await serve(), browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"], executablePath: process.env.CHROME_PATH });
const main = await readFile(new URL("../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8");
const hook = `;window.quick = { plaza:()=>ce, list:()=>Tn().map(c=>c.name), add(name, slot) { io({...OI("mage"),id:"x"+slot,slot,name,job:"mage",look:{gender:"f",hair:2,hairColor:0,cloth:0},record:II(),createdAt:Date.now(),level:30,jobLevel:10}); } };`;
const errors = [];
const shown = (page, id) => page.waitForFunction(id => !document.getElementById(id).classList.contains("hidden"), id);
async function run(name, options) {
  const context = await browser.newContext({ ...options, locale: "zh-TW", serviceWorkers: "block" });
  const page = await context.newPage();
  page.setDefaultTimeout(45000);
  page.on("pageerror", e => errors.push(`${name}: ${e.stack}`));
  await page.route(/^https:/, r => r.abort());
  await page.route("**/build/main-B5fPZH1M.js", r => r.fulfill({ contentType: "text/javascript", body: main + hook }));
  const shot = file => page.screenshot({ path: fileURLToPath(new URL(`quick-${name}-${file}.png`, out)) });
  const press = selector => options.hasTouch ? page.tap(selector) : page.click(selector);
  await page.goto(server.url + "?roster=1");
  await page.waitForFunction(() => window.quick && !document.querySelector("#sp-play").disabled);
  assert.equal(await page.locator("#splash").evaluate(e => e.matches(".menu, .hidden")), false, "Without characters the title stays");
  await press("#sp-play");
  await shown(page, "charcreate");
  await page.click("#cc-cancel");
  await shown(page, "charselect");
  assert.ok(await page.locator("#charcreate").evaluate(e => e.classList.contains("hidden")), "Cancel returns to the roster");
  await press("#btn-create");
  await page.fill("#cc-name", "新手阿波");
  await press("#cc-ok");
  await page.waitForFunction(() => window.quick.plaza() && document.getElementById("loading").classList.contains("hidden"));
  assert.deepEqual(await page.evaluate(() => quick.list()), ["新手阿波"]);
  // 加上別的角色後重新打開：略過首頁，選的是上次玩的那位。
  await page.evaluate(() => { quick.add("別人", 1); });
  await page.reload();
  await shown(page, "charselect");
  await page.waitForFunction(() => document.querySelectorAll("#slots .slot:not(.empty)").length === 2);
  await page.waitForTimeout(1200);
  assert.match(await page.innerText("#slots .slot.selected"), /新手阿波/);
  assert.ok(await page.locator("#save-export").isHidden());
  await shot("roster");
  if (options.hasTouch) {
    assert.ok(await page.locator(".phone-save").isVisible(), "Not backed up yet");
    await page.tap(".phone-more");
  } else await page.click("#save-toggle");
  await page.locator("#save-export").waitFor();
  await shot("saves");
  if (options.hasTouch) await page.tap(".phone-dismiss"); else await page.click("#save-toggle");
  await page.locator("#save-export").waitFor({ state: "hidden" });
  // 換成另一位來玩，下次就預選那一位。
  await page.locator("#slots .slot", { hasText: "別人" }).click();
  await press("#btn-play");
  await page.waitForFunction(() => window.quick.plaza() && document.getElementById("loading").classList.contains("hidden"));
  await page.evaluate(() => localStorage.setItem("ro-survivors.drive.v1", '{"used":true,"tries":2}'));
  await page.reload();
  await shown(page, "charselect");
  assert.ok(await page.locator(".phone-save").evaluateAll(list => list.every(e => !e.checkVisibility())));
  await page.waitForFunction(() => /別人/.test(document.querySelector("#slots .slot.selected")?.innerText));
  // 房號連線從世界頻道進得去；離開可回首頁。
  await press("#world-button");
  await press('#world-panel [data-tab="rooms"]');
  await press("#world-code");
  await page.locator("#mesh-form").waitFor();
  await press("#mesh-close");
  await page.locator("#pb-exit").click();
  await page.waitForFunction(() => document.getElementById("splash").matches(":not(.menu, .hidden)"));
  await context.close();
  console.log(name, "ok");
}
try {
  await Promise.all([run("phone", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), run("desktop", { viewport: { width: 1280, height: 800 } })]);
  assert.deepEqual(errors, []);
  console.log("quick start browser: ok");
} finally { await browser.close(); server.close(); }
