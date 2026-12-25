// 像 PoE 開地圖：一個人在廣場開圖先打，別人從公開清單或聊天邀請走進同一場戰鬥。真瀏覽器＋本機中繼站。
import { strict as assert } from "node:assert";
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { serve } from "./helpers/stage-lab.mjs";
import { startRelay } from "./fixtures/nostr-relay.mjs";

const out = new URL("../test-results/", import.meta.url), begun = Date.now();
const say = text => console.log(`[${((Date.now() - begun) / 1000).toFixed(1)}s]`, text);
await mkdir(out, { recursive: true });
const server = await serve(), relay = await startRelay(), browsers = [], errors = [];
const main = await readFile(new URL("../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8");
const hook = `
Be.fpsCap=true;Be.fpsLimit=15;
window.mapTest = { world:()=>W, plazaOf:()=>ce, make(name) { io({...OI("swordsman"),id:"w",slot:0,name,job:"swordsman",look:{gender:"m",hair:1,hairColor:0,cloth:0},record:II(),createdAt:Date.now(),level:20,jobLevel:10}); }, async plaza(name) { Gt.hide(); this.make(name); await os("w"); }, levels(n) { for (let i = 0; i < n; i++) W.gainExp(W.expNext); }, finish() { W.events.onGameOver(true); } };`;
async function person(name, viewport) {
  const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"], executablePath: process.env.CHROME_PATH });
  browsers.push(browser);
  const context = await browser.newContext({ serviceWorkers: "block", locale: "zh-TW", bypassCSP: true, viewport, isMobile: viewport.width < 600, hasTouch: viewport.width < 600 });
  const page = await context.newPage();
  page.setDefaultTimeout(25000);
  page.on("pageerror", e => { errors.push(name + ": " + e.message); console.error(name, e.stack); });
  page.on("console", m => { if (/\[world\]|\[mesh\]|\[party\]|\[extensions\]/.test(m.text())) console.warn(name, m.text().slice(0, 300)); });
  await page.route(/^https:/, r => r.abort());
  await page.route("**/extensions/mesh/config.js", r => r.fulfill({ contentType: "text/javascript", body: `export default { appId: "map-test", relays: ["${relay.url}"], turn: [] };` }));
  await page.route("**/extensions/world/config.js", r => r.fulfill({ contentType: "text/javascript", body: `export default { topic: "map-test", relays: ["${relay.url}"] };` }));
  await page.route("**/build/main-B5fPZH1M.js", r => r.fulfill({ contentType: "text/javascript", body: main + hook }));
  await page.goto(server.url);
  await page.waitForFunction(() => window.mapTest && document.querySelector("#world-button") && !document.querySelector("#sp-play")?.disabled);
  return page;
}
const shot = (page, name) => page.screenshot({ path: fileURLToPath(new URL(`map-${name}.png`, out)) });
const plaza = (page, name) => page.evaluate(name => mapTest.plaza(name), name);
const world = async (page, tab) => {
  if (await page.locator("#world-panel").isHidden()) await page.click("#world-button");
  await page.waitForFunction(() => /人在線/.test(document.querySelector("#world-status").textContent));
  await page.click(`#world-panel [data-tab="${tab}"]`);
};
const fighting = (page, mates) => page.waitForFunction(n => mapTest.world()?.coop?.started && mapTest.world().coop.mates.size === n && mapTest.world().enemies.length > 0, mates, { timeout: 45000 });
try {
  const [a, b, c] = await Promise.all([person("a", { width: 390, height: 844 }), person("b", { width: 1280, height: 800 }), person("c", { width: 390, height: 844 })]);
  await Promise.all([plaza(a, "開圖人"), plaza(c, "被邀的人")]);
  await a.locator("#mesh-map-open").waitFor();
  await shot(a, "1-plaza");
  await a.click("#mesh-map-open");
  await a.click('.stg-card[data-i="0"]');
  await a.click("#stg-go");
  await shot(a, "2-difficulty");
  await a.locator("#npc-options button.primary").click();
  await a.locator("#mesh-ask").waitFor();
  await shot(a, "2-who");
  await a.click('#mesh-ask [value="public"]');
  await fighting(a, 0);
  say("one player opened a map and fights alone");
  await a.evaluate(() => mapTest.levels(8));

  // 從首頁的公開清單直接走進去。
  await b.evaluate(() => mapTest.make("路過的人"));
  await world(b, "rooms");
  await b.locator("#world-list button", { hasText: "進入地圖" }).waitFor();
  await shot(b, "3-list");
  await b.click("#world-list button");
  await b.click("#world-ask [data-yes]");
  await b.waitForFunction(() => /選好角色/.test(document.querySelector("#world-toast").textContent));
  await b.locator("#charselect:not(.hidden)").waitFor();
  await b.click("#btn-play");
  await Promise.all([fighting(a, 1), fighting(b, 1)]);
  say("a passer-by stepped into the battle from the list");
  await b.waitForFunction(() => mapTest.world().level >= 9);
  // 一次補上的等級自動選，只留最後三級自己選。
  await b.waitForFunction(() => mapTest.world().pendingLevelUps <= 3);
  await shot(b, "4-inside");

  // 從聊天點名字邀請；對方在廣場，按一次就進場。
  await world(c, "chat");
  await c.fill("#world-input", "有人缺人嗎"); await c.press("#world-input", "Enter");
  await world(a, "chat");
  await a.locator("#world-log .who", { hasText: "被邀的人" }).click();
  await shot(a, "5-menu");
  await a.click("#world-ask [data-play]");
  await c.waitForFunction(() => /邀你一起打/.test(document.querySelector("#world-ask p").textContent) && !document.querySelector("#world-ask").hidden);
  await shot(c, "6-invited");
  await c.click("#world-ask [data-yes]");
  await Promise.all([a, b, c].map(page => fighting(page, 2)));
  say("an invited player joined from the plaza without a reload");
  const states = await Promise.all([a, b, c].map(page => page.evaluate(() => ({ host: mapTest.world().coop.isHost, level: mapTest.world().level }))));
  assert.deepEqual(states.map(s => s.host), [true, false, false]);
  await shot(a, "7-three");

  // 開圖的人離開，其他兩人繼續；打完關門，回廣場仍在同一間房。
  await a.context().browser().close();
  await Promise.all([fighting(b, 1), fighting(c, 1)]);
  const host = await b.evaluate(() => mapTest.world().coop.isHost) ? b : c;
  say("the owner left; the others fight on");
  await host.evaluate(() => mapTest.finish());
  for (const page of [b, c]) { await page.locator("#gameover:not(.hidden)").waitFor(); await page.click("#btn-restart"); }
  for (const page of [b, c]) await page.waitForFunction(() => mapTest.plazaOf()?.others.size === 1 && !document.querySelector("#mesh-maps [data-run]"));
  // 同房的人再開一張，另一人從廣場的按鈕走進去。
  await b.click("#mesh-map-open");
  await b.click('.stg-card[data-i="0"]');
  await b.click("#stg-go");
  await b.locator("#npc-options button.primary").click();
  await fighting(b, 0);
  await c.locator("#mesh-maps [data-run]").waitFor();
  await shot(c, "8-portal");
  await c.click("#mesh-maps [data-run]");
  await Promise.all([fighting(b, 1), fighting(c, 1)]);
  assert.deepEqual(errors, []);
  say("map browser: ok");
} catch (error) {
  for (const [i, browser] of browsers.entries()) { const page = browser.contexts()[0]?.pages()[0]; if (!page) continue;
    await shot(page, `fail-${i}`).catch(() => {});
    console.log(i, await page.evaluate(() => [document.querySelector("#mesh-note")?.textContent, document.querySelector("#mesh-status")?.textContent, document.querySelector("#world-note")?.textContent, document.querySelector("#world-toast")?.textContent, mapTest.world()?.state]).catch(e => e.message)); }
  throw error;
} finally {
  await Promise.all(browsers.map(browser => browser.close().catch(() => {})));
  relay.close(); server.close();
}
