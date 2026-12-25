// 兩位玩家用真瀏覽器交易：上架、購買、改內容、成交、複製品擋下、對方斷線後退回。本機中繼站。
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
window.tradeTest = { read:()=>Pt(), write:s=>Yo(s), roster(name){ io({...OI("swordsman"),id:"w",slot:0,name,job:"swordsman",look:{gender:"m",hair:1,hairColor:0,cloth:0},record:II(),createdAt:Date.now(),level:20,jobLevel:10}); },
  async plaza() { Gt.hide(); await os("w"); }, async battle() { cl(); await Zi(st("w"),undefined,{...An,pace:1},"prontera"); },
  gear(uid) { const id=Number(Object.keys(Ae).find(id=>!Ae[id].starter&&Ae[id].slot==="weapon"&&ig(Number(id),3)>0)); return {uid,itemId:id,cards:Array(ig(id,3)).fill(null),quality:3,refine:4,affixes:Sh(3,3,id,"swordsman"),ilvl:20,tier:3}; },
  card:()=>Number(Object.keys(Zt)[0]) };`;
async function person(name, viewport) {
  const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"], executablePath: process.env.CHROME_PATH });
  browsers.push(browser);
  const context = await browser.newContext({ serviceWorkers: "block", locale: "zh-TW", bypassCSP: true, viewport, isMobile: viewport.width < 600, hasTouch: viewport.width < 600 });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  page.on("pageerror", e => { errors.push(name + ": " + e.message); console.error(name, e.stack); });
  page.on("console", m => { if (/\[world\]|\[trade\]|\[extensions\]/.test(m.text())) { errors.push(m.text()); console.warn(name, m.text().slice(0, 300)); } });
  await page.route(/^https:/, r => r.abort());
  await page.route("**/extensions/world/config.js", r => r.fulfill({ contentType: "text/javascript", body: `export default { topic: "trade-test", relays: ["${relay.url}"] };` }));
  await page.route("**/build/main-B5fPZH1M.js", r => r.fulfill({ contentType: "text/javascript", body: main + hook }));
  await page.goto(server.url);
  await ready(page);
  return page;
}
const ready = page => page.waitForFunction(() => window.tradeTest && document.querySelector("#world-button") && !document.querySelector("#sp-play")?.disabled);
const shot = (page, name) => page.screenshot({ path: fileURLToPath(new URL(`trade-${name}.png`, out)) });
const market = async page => {
  if (await page.locator("#world-panel").isHidden()) await page.click("#world-button");
  await page.waitForFunction(() => /人在線/.test(document.querySelector("#world-status").textContent));
  await page.click('#world-panel [data-tab="market"]');
};
const toast = (page, text) => page.waitForFunction(t => !document.querySelector("#world-toast").hidden && document.querySelector("#world-toast").textContent.includes(t), text);
const bag = page => page.evaluate(() => tradeTest.read());
const list = async (page, uid, price) => {
  await market(page);
  await page.click("#world-sell-add");
  await page.selectOption("#world-sell-item", uid);
  await page.fill("#world-sell-price", String(price));
  await page.click("#world-sell .primary");
};
const settled = page => page.waitForFunction(() => /OK|確認/.test(document.querySelector("#tr-my-state").textContent) && /OK|確認/.test(document.querySelector("#tr-their-state").textContent));
async function buy(buyer, seller, uid) {
  await market(buyer);
  await buyer.click(`[data-buy="${uid}"]`);
  await seller.locator("#world-ask").waitFor();
  await shot(seller, "2-asked");
  await seller.click("#world-ask [data-yes]");
  for (const page of [buyer, seller]) await page.locator("#trade").waitFor();
  await buyer.locator("#tr-theirs-items [data-uid]").first().waitFor();
}
try {
  const [a, b] = await Promise.all([person("a", { width: 390, height: 844 }), person("b", { width: 1280, height: 800 })]);
  await a.evaluate(() => { tradeTest.roster("賣家"); const s = tradeTest.read(); s.inventory.push(tradeTest.gear("sword1")); s.cards[tradeTest.card()] = 2; tradeTest.write(s); });
  await b.evaluate(() => { tradeTest.roster("買家"); const s = tradeTest.read(); s.kafra = 5000; tradeTest.write(s); });
  const old = await a.evaluate(() => JSON.stringify(tradeTest.read()));
  await Promise.all([a, b].map(page => page.evaluate(() => tradeTest.plaza())));
  for (const page of [a, b]) await page.waitForFunction(() => document.documentElement.dataset.worldAt === "town");
  await list(a, "sword1", 1200);
  await shot(a, "1-selling");
  await market(b);
  await b.locator('[data-buy="sword1"]').waitFor();
  await b.locator(".goods", { hasText: "1,200" }).click();
  await shot(b, "1-market");
  await buy(b, a, "sword1");
  await a.waitForFunction(() => document.querySelector("#tr-their-kafra").textContent.includes("1") && document.querySelector("#tr-mine-items [data-uid]"));
  await a.fill("#tr-input", "算你便宜"); await a.press("#tr-input", "Enter");
  await b.waitForFunction(() => document.querySelector("#tr-log").textContent.includes("算你便宜"));
  await b.click("#tr-lock");
  await a.waitForFunction(() => /OK/.test(document.querySelector("#tr-their-state").textContent));
  // 買家按 OK 之後賣家又加東西：買家的 OK 失效。
  await a.click('#tr-filters [data-f="cards"]');
  await a.locator("#tr-inv [data-card]").first().click();
  await shot(a, "3-detail");
  if (await a.locator("#npc-dialog").isVisible()) await a.locator("#npc-options .primary").click();
  await b.locator("#tr-theirs-items [data-card]").waitFor();
  await b.waitForFunction(() => !document.querySelector("#tr-my-state").textContent);
  await shot(a, "3-window"); await shot(b, "3-window-desktop");
  await a.click("#tr-lock"); await b.click("#tr-lock");
  await Promise.all([settled(a), settled(b)]);
  await a.click("#tr-confirm"); await b.click("#tr-confirm");
  await Promise.all([toast(a, "交易完成"), toast(b, "交易完成")]);
  await shot(b, "4-done");
  const [sold, bought] = [await bag(a), await bag(b)], card = await a.evaluate(() => tradeTest.card()), before = JSON.parse(old);
  assert.ok(!sold.inventory.some(item => item.uid === "sword1"));
  assert.equal(sold.kafra - before.kafra, 1200); assert.equal(bought.kafra, 3800);
  assert.equal(sold.cards[card], 1); assert.equal(bought.cards[card], 1);
  const got = bought.inventory.find(item => item.hands === 1), source = before.inventory.find(item => item.uid === "sword1");
  for (const key of ["itemId", "quality", "refine", "affixes", "ilvl", "tier", "cards"]) assert.deepEqual(got[key], source[key], key);
  await market(a);
  assert.match(await a.innerText("#world-market"), /我要賣（0\/4）[\s\S]*我的交易紀錄（1）/);

  // 重新整理後轉手紀錄還在；賣家還原舊存檔再賣同一件會被擋。
  await b.reload(); await ready(b);
  assert.equal((await bag(b)).inventory.find(item => item.uid === got.uid).hands, 1);
  await b.evaluate(() => tradeTest.plaza());
  await a.evaluate(text => tradeTest.write(JSON.parse(text)), old);
  await a.click('#world-panel [data-tab="chat"]');
  await list(a, "sword1", 10);
  await market(b); await b.locator('[data-buy="sword1"]').waitFor();
  await buy(b, a, "sword1");
  await b.waitForFunction(() => document.querySelector("#tr-note").textContent.includes("賣給別人過"));
  await b.click("#tr-lock");
  await shot(b, "5-copy");
  assert.equal(await b.innerText("#tr-my-state"), "");
  await b.click("#tr-cancel");
  await toast(a, "取消"); await a.locator("#trade").waitFor({ state: "hidden" });

  // 戰鬥中不能交易。
  await b.evaluate(() => tradeTest.battle());
  await b.waitForFunction(() => document.documentElement.dataset.worldAt === "battle");
  await market(b); await b.locator('[data-buy="sword1"]').click();
  await b.waitForFunction(() => /戰鬥結束/.test(document.querySelector("#world-note").textContent));
  await shot(b, "6-battle");
  assert.deepEqual(errors, []);
  console.log("trade browser: ok");
} catch (error) {
  for (const [i, browser] of browsers.entries()) await shot(browser.contexts()[0].pages()[0], `fail-${i}`).catch(() => {});
  throw error;
} finally {
  for (const browser of browsers) await browser.close().catch(() => {});
  relay.close(); server.close();
}
