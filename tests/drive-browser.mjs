// A phone and a computer share one save through a fake Google Drive.
// node tests/drive-browser.mjs
import { strict as assert } from "node:assert";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { fakeGoogle } from "./fixtures/google-drive.mjs";

const out = new URL("../test-results/", import.meta.url);
await mkdir(out, { recursive: true });
const server = spawn(process.env.PYTHON ?? "python3", ["serve_local.py", "--no-browser", "--allow-google", "--port", "0"], {
  cwd: new URL("../", import.meta.url), stdio: ["ignore", "pipe", "inherit"],
});
const google = fakeGoogle(), errors = [], violations = [];
let browser;
const step = text => console.log("ok", text);
try {
  const [line] = await once(server.stdout, "data", { signal: AbortSignal.timeout(15000) });
  const url = line.toString().match(/http:\/\/127\.0\.0\.1:\d+\//)[0];
  const main = await readFile(new URL("../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8");
  const hook = main + [
    'import {progressStorage as testStorage} from "../save-storage.js";',
    "const testKey='ro-survivors.characters.v1',testList=()=>JSON.parse(testStorage.getItem(testKey)??'[]');",
    "window.testSave={plaza:()=>ce,list:()=>testList().map(c=>[c.name,c.record.totalKills]),kills(v){const l=testList();l[0].record.totalKills=v;testStorage.setItem(testKey,JSON.stringify(l));},",
    "make(name,kills){io({...OI('swordsman'),id:'hero',slot:0,name,job:'swordsman',look:{gender:'m',hair:1,hairColor:0,cloth:0},record:{...II(),totalKills:kills},createdAt:Date.now(),jobLevel:8});}};",
  ].join("\n");
  browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"], executablePath: process.env.CHROME_PATH });
  const phoneSize = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
  async function device(name, clientId, options = { viewport: { width: 1100, height: 720 } }, init) {
    const context = await browser.newContext({ serviceWorkers: "block", locale: "zh-TW", ...options });
    if (init) await context.addInitScript(init);
    await google.attach(context);
    await context.route("**/build/main-B5fPZH1M.js", r => r.fulfill({ contentType: "text/javascript", body: hook }));
    await context.route("**/google-drive-config.json", r => r.fulfill({ json: { clientId } }));
    const page = await context.newPage();
    page.label = name;
    page.setDefaultTimeout(20000);
    page.on("pageerror", e => errors.push(name + ": " + e.message));
    page.on("console", m => { if (/Content Security Policy/.test(m.text()) && /(accounts|www)\.google(apis)?\.com[^']*' violates/.test(m.text())) violations.push(m.text()); });
    await visit(page);
    return page;
  }
  async function visit(page) {
    await page.goto(url);
    await page.waitForFunction(() => window.testSave && !document.querySelector("#sp-play")?.disabled);
  }
  const list = page => page.evaluate(() => testSave.list());
  const shot = (page, name) => page.screenshot({ path: fileURLToPath(new URL(`drive-${name}.png`, out)) });
  const settled = (page, text) => page.waitForFunction(text => document.querySelector("#sp-drive")?.textContent === text, text);
  const synced = page => settled(page, "Google 雲端：已同步");
  const connect = async page => {
    await page.click("#sp-drive");
    if (await page.locator("#ro-drive .primary", { hasText: /登入|繼續同步/ }).count()) await page.click("#ro-drive .primary").catch(() => {});
  };
  const close = page => page.click("#drive-close");
  const now = async page => { await page.click("#sp-drive"); await page.click("#ro-drive .primary >> text=立即同步"); await synced(page); await close(page); };

  const plain = await device("plain", "");
  assert.equal(await plain.locator("#sp-drive, #save-drive").count(), 0);
  assert.equal(await plain.evaluate(() => typeof google), "undefined");
  await plain.context().close();
  step("without a client ID there is no button and no request to Google");

  const [pc, phone] = await Promise.all([device("pc", "test.apps.googleusercontent.com"), device("phone", "test.apps.googleusercontent.com", phoneSize)]);
  await pc.evaluate(() => testSave.make("Alice", 12));
  await pc.click("#sp-drive");
  await shot(pc, "1-explain");
  await pc.evaluate(() => { window.denyGoogle = true; });
  await pc.click("#ro-drive .primary");
  await pc.locator("#drive-status", { hasText: "登入視窗已關閉" }).waitFor();
  assert.equal(google.files.size, 0);
  await pc.evaluate(() => { window.denyGoogle = false; });
  await pc.click("#ro-drive .primary");
  await synced(pc);
  await pc.locator("#drive-status", { hasText: "player@example.com" }).waitFor();
  assert.deepEqual(google.newest().map(c => [c.name, c.record.totalKills]), [["Alice", 12]]);
  assert.equal(await pc.evaluate(() => JSON.stringify([localStorage, sessionStorage]).includes('"test"')), false);
  await shot(pc, "2-synced");
  await close(pc);
  step("the computer uploaded its save; closing the sign-in window first did no harm");

  await connect(phone);
  await synced(phone);
  assert.deepEqual(await list(phone), [["Alice", 12]]);
  await shot(phone, "3-phone");
  await close(phone);
  step("a new phone received it");

  await phone.evaluate(() => testSave.kills(20));
  await now(phone);
  await now(pc);
  assert.deepEqual(await list(pc), [["Alice", 20]]);
  step("the computer took over the phone's progress without a question");

  // Both play from the same save.
  await phone.evaluate(() => testSave.kills(25));
  await now(phone);
  await pc.evaluate(() => testSave.kills(30));
  await pc.click("#sp-drive");
  await pc.click("text=立即同步");
  await pc.locator("#drive-toast", { hasText: "這台裝置的進度最新" }).waitFor();
  await synced(pc);
  await shot(pc, "4-newest");
  assert.deepEqual(await list(pc), [["Alice", 30]]);
  assert.equal(google.newest()[0].record.totalKills, 30);
  const turnedDown = [...google.files.values()].filter(f => f.appProperties.rejected);
  assert.equal(turnedDown.length, 1);
  assert.equal(turnedDown[0].appProperties.kills, "25");
  await close(pc);
  await now(phone);
  assert.deepEqual(await list(phone), [["Alice", 30]]);
  step("both had new progress: the newer one was used without asking, and the other stayed in the cloud");

  await pc.evaluate(() => testSave.kills(32));
  await pc.waitForFunction(at => JSON.parse(localStorage.getItem("ro-survivors.drive.v1")).changedAt > at, await pc.evaluate(() => JSON.parse(localStorage.getItem("ro-survivors.drive.v1")).changedAt));
  await phone.evaluate(() => testSave.kills(31));
  await now(phone);
  await pc.click("#sp-drive");
  await pc.click("text=立即同步");
  await pc.locator("#drive-toast", { hasText: "已自動載入最新的存檔" }).waitFor();
  await synced(pc);
  assert.deepEqual(await list(pc), [["Alice", 31]]);
  await close(pc);
  await pc.click("#sp-play");
  await pc.locator("#charselect:not(.hidden)").waitFor();
  await pc.click("#save-history");
  await pc.locator(".save-history-row", { hasText: "擊倒 32" }).waitFor();
  await pc.click("#npc-options button");
  await shot(pc, "5-select");
  step("a newer cloud save was loaded without asking and kept the replaced one in this browser's history");

  // An older version can be loaded again, then becomes the newest upload.
  await pc.click("#save-drive");
  await pc.click("#ro-drive summary");
  await pc.locator("#drive-versions > div", { hasText: "擊倒 12" }).locator("button").click();
  await pc.click("#ro-drive .primary");
  await synced(pc);
  assert.deepEqual(await list(pc), [["Alice", 12]]);
  await pc.click("text=立即同步");
  await synced(pc);
  assert.equal(google.newest()[0].record.totalKills, 12);
  await close(pc);
  step("an older cloud version was loaded and synced");

  // In the plaza the save must not change under the running game.
  await pc.click("#btn-play");
  await pc.waitForFunction(() => testSave.plaza() && document.querySelector("#charselect").matches(".hidden"));
  await now(phone);
  await phone.evaluate(() => testSave.kills(40));
  await now(phone);
  const uploads = google.files.size;
  const before = await list(pc);
  await pc.evaluate(() => { const real = Date.now; Date.now = () => real() + 70000; document.dispatchEvent(new Event("visibilitychange")); });
  await settled(pc, "Google 雲端：尚未同步");
  assert.deepEqual(await list(pc), before);
  assert.equal(google.files.size, uploads);
  assert.equal(await pc.locator("#ro-drive[open]").count(), 0);
  step("newer cloud progress waits while the computer is in the plaza");

  google.offline = true;
  await phone.evaluate(() => testSave.kills(41));
  await phone.click("#sp-drive");
  await phone.click("text=立即同步");
  await phone.locator("#drive-status", { hasText: "這次沒有同步成功" }).waitFor();
  assert.deepEqual(await list(phone), [["Alice", 41]]);
  google.offline = false;
  await phone.click("text=立即同步");
  await synced(phone);
  assert.equal(google.newest()[0].record.totalKills, 41);
  google.expired = true;
  await phone.click("text=立即同步");
  await settled(phone, "連上 Google 雲端存檔");
  google.expired = false;
  await phone.click("#ro-drive .primary");
  await synced(phone);
  await close(phone);
  step("offline and expired sessions keep local progress and recover");

  await phone.evaluate(async () => { testSave.kills(42); await (await import("./save-storage.js")).progressStorage.flush(); });
  const silent = google.visits.length;
  await visit(phone);
  await synced(phone);
  assert.equal(google.newest()[0].record.totalKills, 42);
  assert.equal(google.visits.length, silent + 1);
  assert.deepEqual([google.visits.at(-1).prompt, google.visits.at(-1).login_hint], ["none", "player@example.com"]);
  assert.equal(await phone.locator("dialog[open]").count(), 0);
  assert.equal(phone.url(), url);
  assert.equal(await phone.evaluate(() => JSON.stringify([localStorage, sessionStorage]).includes("access_token")), false);
  step("reopening the page continues the sync without a press");

  // The other device has not been touched since: opening it is enough.
  await visit(pc);
  await synced(pc);
  assert.deepEqual(await list(pc), [["Alice", 42]]);
  await shot(pc, "7-latest");
  step("opening the game on the other device loads the latest save by itself");

  // Pressing start while the check is still running waits for the latest save.
  await phone.evaluate(() => testSave.kills(43));
  await now(phone);
  await pc.click("#sp-play");
  await pc.locator("#charselect:not(.hidden)").waitFor();
  google.delay = 1500;
  await pc.click("#save-drive");
  await pc.click("text=立即同步");
  await close(pc);
  await pc.click("#btn-play");
  await pc.locator("#drive-toast", { hasText: "請再按一次" }).waitFor();
  google.delay = 0;
  assert.deepEqual(await list(pc), [["Alice", 43]]);
  assert.equal(await pc.evaluate(() => !!testSave.plaza()), false);
  step("starting too early waits for the latest save");

  // Google wants an answer: no window, no message, no circles. One press repairs it.
  google.ask = true;
  let asked = google.visits.length;
  await visit(pc);
  await settled(pc, "連上 Google 雲端存檔");
  await pc.waitForFunction(() => JSON.parse(localStorage.getItem("ro-survivors.drive.v1")).tries === 2);
  await visit(pc);
  await settled(pc, "連上 Google 雲端存檔");
  await pc.waitForTimeout(1500);
  assert.equal(google.visits.length, asked + 1);
  assert.equal(await pc.locator("dialog[open]").count(), 0);
  google.ask = false;
  await pc.waitForFunction(() => globalThis.google);
  await pc.click("#sp-drive");
  await synced(pc);
  await close(pc);
  step("when Google wants the player, the button waits and works");

  // An hour later on the title screen, with another device ahead.
  await phone.evaluate(() => testSave.kills(44));
  await now(phone);
  asked = google.visits.length;
  await pc.evaluate(() => { const real = Date.now; Date.now = () => real() + 3600000; });
  while (google.visits.length === asked) await pc.waitForTimeout(100);
  await synced(pc);
  assert.deepEqual(await list(pc), [["Alice", 44]]);
  step("an expired permission is renewed on the title screen");

  // In the plaza nothing may leave the page.
  await pc.click("#sp-play");
  await pc.locator("#charselect:not(.hidden)").waitFor();
  await pc.click("#btn-play");
  await pc.waitForFunction(() => testSave.plaza() && document.querySelector("#charselect").matches(".hidden"));
  asked = google.visits.length;
  await pc.evaluate(() => { const real = Date.now; Date.now = () => real() + 3600000; });
  await settled(pc, "連上 Google 雲端存檔");
  await pc.waitForTimeout(6000);
  assert.equal(google.visits.length, asked);
  step("the page never leaves a running game");

  // Nobody presses anything here: progress is sent once a minute has passed.
  await phone.evaluate(() => { testSave.kills(45); const real = Date.now; Date.now = () => real() + 70000; });
  for (let i = 0; google.newest()[0].record.totalKills !== 45; i++) { assert.ok(i < 100, "no automatic upload"); await phone.waitForTimeout(100); }
  await synced(phone);
  step("new progress was uploaded by itself");

  const damaged = [...google.files.values()].find(f => f.appProperties.kills === "43");
  damaged.appProperties.digest = "0".repeat(64);
  await phone.click("#sp-drive");
  await phone.click("text=立即同步");
  await synced(phone);
  await phone.click("#ro-drive summary");
  await phone.locator("#drive-versions > div", { hasText: "擊倒 43" }).locator("button").click();
  await phone.click("#ro-drive .primary");
  await phone.locator("#drive-status", { hasText: "已損毀" }).waitFor();
  assert.deepEqual(await list(phone), [["Alice", 45]]);
  await phone.click("text=中斷連線");
  assert.deepEqual(await list(phone), [["Alice", 45]]);
  assert.equal(await phone.evaluate(() => JSON.stringify(localStorage).includes("player@example.com")), false);
  const off = google.visits.length;
  await visit(phone);
  await phone.waitForTimeout(1500);
  assert.equal(google.visits.length, off);
  step("a damaged cloud save is never loaded; disconnecting also stops the automatic sign-in");

  // Opened from the home screen: no second window, the page goes to Google and back.
  const app = await device("app", "test.apps.googleusercontent.com", phoneSize, () => Object.defineProperty(navigator, "standalone", { value: true }));
  const home = async () => { await app.waitForURL(url); await app.waitForFunction(() => window.testSave && !document.querySelector("#sp-play")?.disabled); };
  const go = async () => { const seen = google.visits.length; await app.click("#ro-drive .primary"); while (google.visits.length === seen) await app.waitForTimeout(50); await home(); };
  await app.click("#sp-drive");
  google.deny = true;
  await go();
  await app.locator("#drive-status", { hasText: "沒有取得授權" }).waitFor();
  google.deny = false;
  google.state = "someone-else";
  await go();
  assert.equal(await app.innerText("#sp-drive"), "用 Google 備份存檔");
  assert.deepEqual(await list(app), []);
  google.state = null;
  await app.click("#sp-drive");
  await go();
  await synced(app);
  assert.deepEqual(await list(app), [["Alice", 45]]);
  assert.equal(app.url(), url);
  assert.equal(google.visits.at(-1).redirect_uri, url);
  assert.equal(google.visits.at(-1).prompt, "select_account");
  assert.equal(await app.evaluate(() => typeof google), "undefined");
  assert.equal(await app.evaluate(() => JSON.stringify([localStorage, sessionStorage]).includes("access_token")), false);
  await shot(app, "6-app");
  await app.evaluate(async () => { testSave.kills(50); await (await import("./save-storage.js")).progressStorage.flush(); });
  await visit(app);
  await synced(app);
  assert.equal(google.newest()[0].record.totalKills, 50);
  assert.equal(google.visits.at(-1).prompt, "none");
  step("the home screen app goes to Google and back, and refuses an answer it did not ask for");

  assert.ok(!google.log.some(line => /supabase/.test(line)));
  assert.deepEqual(errors, []);
  assert.deepEqual(violations, []);
  console.log("PASS drive");
} catch (error) {
  let i = 0;
  for (const context of browser?.contexts() ?? []) for (const page of context.pages()) {
    console.error(page.label, await page.evaluate(() => [document.querySelector("#sp-drive")?.textContent, document.querySelector("#ro-drive")?.innerText]).catch(() => null));
    await page.screenshot({ path: fileURLToPath(new URL(`drive-fail-${i++}.png`, out)) }).catch(() => {});
  }
  console.error(errors, violations);
  throw error;
} finally {
  await browser?.close();
  server.kill();
}
