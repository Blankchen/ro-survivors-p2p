// 世界頻道：聊天、歷史、封鎖、公開房間；真瀏覽器＋本機中繼站。
import { strict as assert } from "node:assert";
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { serve } from "./helpers/stage-lab.mjs";
import { startRelay } from "./fixtures/nostr-relay.mjs";

const out = new URL("../test-results/", import.meta.url);
await mkdir(out, { recursive: true });
const server = await serve(), relay = await startRelay(), browsers = [], errors = [];
const main = await readFile(new URL("../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8");
const hook = `
window.worldTest = { world:()=>W, async plaza(name) {
  Gt.hide(); io({...OI("swordsman"),id:"w",slot:0,name,job:"swordsman",look:{gender:"m",hair:1,hairColor:0,cloth:0},record:II(),createdAt:Date.now(),level:20,jobLevel:10}); await os("w");
}, async battle() { cl(); await Zi(st("w"),undefined,{...An,pace:1},"prontera"); await W.world3d.whenReady(); } };`;
async function person(name, viewport = { width: 390, height: 844 }) {
  const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"], executablePath: process.env.CHROME_PATH });
  browsers.push(browser);
  const context = await browser.newContext({ serviceWorkers: "block", locale: "zh-TW", bypassCSP: true, viewport, isMobile: viewport.width < 600, hasTouch: viewport.width < 600 });
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  page.on("pageerror", e => { errors.push(name + ": " + e.message); console.error(name, e.stack); });
  page.on("console", m => { if (/\[world\]|\[mesh\]|\[extensions\]/.test(m.text())) console.warn(name, m.text().slice(0, 300)); });
  await page.route(/^https:/, r => r.abort());
  await page.route("**/extensions/mesh/config.js", r => r.fulfill({ contentType: "text/javascript", body: `export default { appId: "world-test", relays: ["${relay.url}"], turn: [] };` }));
  await page.route("**/extensions/world/config.js", r => r.fulfill({ contentType: "text/javascript", body: `export default { topic: "world-test", relays: ["${relay.url}"] };` }));
  await page.route("**/build/main-B5fPZH1M.js", r => r.fulfill({ contentType: "text/javascript", body: main + hook }));
  await page.goto(server.url);
  await ready(page);
  return page;
}
const ready = page => page.waitForFunction(() => window.worldTest && document.querySelector("#world-button") && !document.querySelector("#sp-play")?.disabled);
const shot = (page, name) => page.screenshot({ path: fileURLToPath(new URL(`world-${name}.png`, out)) });
const open = async page => { await page.click("#world-button"); await page.waitForFunction(() => /約 \d+ 人在線/.test(document.querySelector("#world-status").textContent)); };
const tab = (page, name) => page.click(`#world-panel [data-tab="${name}"]`);
const say = async (page, text) => { await page.fill("#world-input", text); await page.press("#world-input", "Enter"); };
const sees = (page, text) => page.waitForFunction(t => document.querySelector("#world-log").innerText.includes(t), text);
try {
  const [a, b] = await Promise.all([person("a"), person("b", { width: 1280, height: 800 })]);
  await shot(a, "1-title");
  await open(a);
  await a.evaluate(() => { window.keys = 0; window.addEventListener("keydown", () => window.keys++); });
  await say(a, "有人要一起打王嗎？");
  await sees(a, "有人要一起打王嗎？");
  assert.equal(await a.evaluate(() => window.keys), 0, "Typing never reaches the game");
  assert.equal(await a.inputValue("#world-input"), "");
  await b.waitForFunction(() => document.querySelector("#world-button b").textContent === "1");
  await open(b);
  await sees(b, "有人要一起打王嗎？");
  assert.ok(await b.locator("#world-button b").isHidden());
  await a.waitForFunction(() => document.querySelector("#world-status").textContent.includes("約 2 人"));
  await say(a, "快來 evil.com");
  await a.waitForFunction(() => /網址/.test(document.querySelector("#world-note").textContent));
  await say(b, "<img src=x onerror=alert(1)>好啊");
  await sees(a, "<img src=x onerror=alert(1)>好啊");
  await shot(a, "2-chat"); await shot(b, "2-chat-desktop");

  // 公開房間：開房、列出、加入、人數更新。
  await tab(a, "rooms");
  await a.fill("#world-title", "打首領缺2");
  await a.click("#world-open button");
  await shot(a, "3-ask");
  await a.click("#world-ask [data-yes]");
  await a.locator("#mesh-room").waitFor();
  assert.match(await a.innerText("#mesh-status"), /公開房間 1\/8/);
  await shot(a, "4-room");
  await tab(b, "rooms");
  await b.locator("#world-list [data-code]").waitFor();
  assert.match(await b.innerText("#world-list"), /打首領缺2[\s\S]*1\/8 人/);
  await shot(b, "5-rooms-desktop");
  await b.click("#world-list [data-code]");
  await b.click("#world-ask [data-yes]");
  for (const p of [a, b]) await p.waitForFunction(() => /公開房間 2\/8/.test(document.querySelector("#mesh-status").textContent));

  // 晚來的人：看得到之前的對話與房間；在廣場加入不必重新載入網頁。
  const c = await person("c");
  await c.evaluate(() => worldTest.plaza("小波利"));
  await c.waitForFunction(() => document.documentElement.dataset.worldAt === "town");
  await c.waitForTimeout(1500);
  await shot(c, "6-plaza");
  await open(c);
  await sees(c, "有人要一起打王嗎？");
  await say(c, "我也要");
  await b.click("#mesh-done"); await b.click("#world-button"); await tab(b, "chat");
  await sees(b, "小波利");
  await tab(c, "rooms");
  await c.locator("#world-list [data-code]:enabled").waitFor();
  await shot(c, "7-plaza-rooms");
  await c.click("#world-list [data-code]");
  await c.evaluate(() => { window.samePage = true; });
  await c.click("#world-ask [data-yes]");
  for (const p of [a, b, c]) await p.waitForFunction(() => /公開房間 3\/8/.test(document.querySelector("#mesh-status").textContent));
  assert.equal(await c.evaluate(() => window.samePage), true, "Joining from the plaza keeps the page");

  // 主機離開後由別人接手，房間仍列在清單上。
  const d = await person("d");
  await a.context().browser().close();
  await d.evaluate(() => worldTest.plaza("戰士"));
  await open(d); await tab(d, "rooms");
  await d.waitForFunction(() => /2\/8 人/.test(document.querySelector("#world-list").innerText), null, { timeout: 90000 });
  await d.click("#world-close");
  await d.evaluate(() => worldTest.battle());
  await d.waitForFunction(() => document.documentElement.dataset.worldAt === "battle");
  await shot(d, "8-battle");
  await open(d);
  assert.ok(await d.locator("#world-open").isHidden());
  await tab(d, "chat"); await shot(d, "9-battle-chat");

  // 封鎖後看不到這個人的訊息，重新整理仍有效。
  await d.locator("#world-log .who", { hasText: "小波利" }).click();
  await d.click("#world-ask [data-more]");
  await d.waitForFunction(() => !document.querySelector("#world-log").innerText.includes("小波利"));
  await d.reload(); await ready(d); await open(d);
  await sees(d, "有人要一起打王嗎？");
  assert.doesNotMatch(await d.innerText("#world-log"), /小波利/);
  await d.locator("#world-auto").click();
  await d.waitForFunction(() => document.querySelector("#world-status").textContent === "未連線");
  assert.deepEqual(errors, []);
  console.log("world browser: ok");
} finally {
  for (const browser of browsers) await browser.close().catch(() => {});
  relay.close(); server.close();
}
