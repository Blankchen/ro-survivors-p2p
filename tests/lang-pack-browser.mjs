// 真瀏覽器：文字依語言分檔。首次開站只載一種、第一眼就是玩家的語言；切換才載另一種；載不到維持原樣；
// 舊首頁配到新檔案會自己補載；從舊版的離線快取升級後，斷線也能開站與換語言。
//   --old=資料夾 用另一份舊版遊戲當升級前的版本（預設拿掉首頁的語言檔那段來模擬）
import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
const root = fileURLToPath(new URL("../", import.meta.url)), GAME = "ro-survivors-frontend-2026-12-02", old = process.argv.find(a => a.startsWith("--old="))?.slice(6);
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg" };
const workers = new Map(), worker = folder => { if (!workers.has(folder)) workers.set(folder, execFileSync(process.env.PYTHON ?? "python3", [join(root, "scripts/precache.py"), "--root", folder], { maxBuffer: 1e8, env: { ...process.env, PYTHONUTF8: "1" } })); return workers.get(folder); };
let folder = join(root, GAME), broken = "", stripped = false, asked = [];
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname), name = path === "/" ? "/index.html" : path;
  if (path.startsWith("/build/lang/")) asked.push(path.slice(12, -3));
  try {
    if (broken && path.includes(broken)) throw Error("broken");
    let body = name === "/sw.js" ? worker(folder) : await readFile(join(folder, name));
    if (stripped && name === "/index.html") { const html = body.toString(), i = html.indexOf("      // Only the player's language is downloaded"); assert.ok(i > 0); const a = html.lastIndexOf("<script>", i), b = html.indexOf("</script>\n", i) + 10; body = html.slice(0, a) + html.slice(b); }
    res.writeHead(200, { "content-type": TYPES[extname(name)] ?? "application/octet-stream", "cache-control": "no-cache" }); res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(done => server.listen(0, "127.0.0.1", done)); const url = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ["--enable-unsafe-swiftshader"] });
const ready = page => page.waitForFunction(() => document.getElementById("sp-play")?.disabled === false && !document.getElementById("boot-cover"), null, { timeout: 90000 });
const words = page => page.evaluate(() => [document.documentElement.lang, document.querySelector("#sp-play").textContent.trim(), document.querySelector("#splash").innerText.replace(/\s+/g, " ")]);
const visit = async (locale, options = {}) => {
  const context = await browser.newContext({ locale, serviceWorkers: "block", ...options }), page = await context.newPage(), errors = []; page.on("pageerror", e => errors.push(e.message));
  // 遮罩拿掉的那一刻，畫面上的字就要是玩家的語言。
  await page.addInitScript(() => { const see = new MutationObserver(() => { const cover = document.getElementById("boot-cover"); if (cover?.classList.contains("done")) { window.firstSeen = document.querySelector("#splash").innerText; see.disconnect(); } }); see.observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] }); });
  asked = []; await page.goto(url, { waitUntil: "domcontentloaded" }); await ready(page); return { context, page, errors };
};
const change = (page, lang) => page.evaluate(lang => document.querySelector(`.sp-lang-list [data-lang="${lang}"]`).click(), lang);
const SPANISH = /Jugar|Cargando|Iniciar|Crear|Contraseña/;
try {
  let { context, page, errors } = await visit("zh-TW"); assert.deepEqual(asked, ["zh-TW"]);
  const zh = await words(page); assert.equal(zh[0], "zh-TW"); assert.doesNotMatch(await page.evaluate(() => window.firstSeen), SPANISH); assert.doesNotMatch(zh[2], SPANISH);
  await change(page, "ja"); await page.waitForFunction(() => document.documentElement.lang === "ja"); assert.deepEqual(asked, ["zh-TW", "ja"]); const ja = await words(page); assert.match(ja[2], /[ぁ-ん]/); assert.doesNotMatch(ja[2], SPANISH);
  await change(page, "zh-TW"); await page.waitForFunction(() => document.documentElement.lang === "zh-TW"); assert.deepEqual(await words(page), zh); assert.equal(asked.length, 2, "載過的不再載");
  broken = "/build/lang/en"; await change(page, "en"); await page.waitForTimeout(1200); assert.deepEqual(await words(page), zh, "載不到就維持原本的語言"); assert.deepEqual(asked.slice(2), ["en", "en"]);
  broken = ""; await change(page, "en"); await page.waitForFunction(() => document.documentElement.lang === "en"); assert.doesNotMatch((await words(page))[2], SPANISH);
  asked = []; await page.reload({ waitUntil: "domcontentloaded" }); await ready(page); assert.deepEqual(asked, ["en"], "重開只載上次選的"); assert.equal((await words(page))[0], "en");
  // 設定頁也能換，選到的按鈕跟著變
  await page.locator("#sp-play").click(); await page.locator("#charselect:not(.hidden)").waitFor(); await page.evaluate(() => document.querySelector("#btn-options").click()); const option = lang => page.locator(`#options [data-lang="${lang}"]`);
  await page.locator('#opt-tabs [data-opt-tab="lang"]').evaluate(b => b.click()); await option("pt-BR").first().waitFor({ state: "attached" });
  await option("pt-BR").first().evaluate(b => b.click()); await page.waitForFunction(() => document.documentElement.lang === "pt-BR"); assert.match(await option("pt-BR").first().getAttribute("class"), /active|selected|primary/);
  assert.deepEqual(errors, []); await context.close(); console.log("首次開站、切換、載不到、重開：過");

  ({ context, page, errors } = await visit("es-ES")); assert.deepEqual(asked, []); assert.equal((await words(page))[0], "es"); assert.deepEqual(errors, []); await context.close();
  stripped = true; ({ context, page, errors } = await visit("zh-TW")); await page.waitForFunction(text => document.querySelector("#splash").innerText.replace(/\s+/g, " ") === text, zh[2]); assert.deepEqual(asked, ["zh-TW"]); assert.deepEqual(errors, []); await context.close(); console.log("西班牙文、舊首頁配新檔：過");

  if (old) {
    stripped = false; folder = old; ({ context, page, errors } = await visit("zh-TW", { serviceWorkers: "allow" })); await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 90000 }); const fresh = await readFile(join(root, GAME, "index.html"), "utf8"); assert.notEqual(await page.evaluate(() => fetch("./index.html").then(r => r.text())), fresh, "一開始是舊版");
    // 遊戲在標題畫面會自己裝新版並重新整理；等到換完。途中每次看到的畫面都不可以是原文。
    folder = join(root, GAME); await page.reload({ waitUntil: "domcontentloaded" }); let moved = false;
    for (let i = 0; i < 240 && !moved; i++) { await page.waitForTimeout(250); const seen = await page.evaluate(async fresh => ({ moved: await (await fetch("./index.html")).text() === fresh && !!window.roLang?.["zh-TW"] && !!navigator.serviceWorker.controller && !document.getElementById("boot-cover"), text: document.getElementById("boot-cover") ? "" : document.querySelector("#splash").innerText }), fresh).catch(() => null); if (seen) { assert.doesNotMatch(seen.text, SPANISH); moved = seen.moved; } }
    assert.ok(moved, "沒有自動換成新版"); await page.waitForFunction(async () => { const r = await navigator.serviceWorker.getRegistration(); return r.active?.state === "activated" && !r.installing && !r.waiting; }, null, { timeout: 60000 });
    await context.setOffline(true); await page.goto(url, { waitUntil: "domcontentloaded" }); await ready(page);
    assert.ok(await page.evaluate(() => !!window.roLang?.["zh-TW"]), "已經是新版"); assert.deepEqual(await words(page), zh);
    await change(page, "pt-BR"); await page.waitForFunction(() => document.documentElement.lang === "pt-BR"); assert.doesNotMatch((await words(page))[2], SPANISH); assert.deepEqual(errors, []); await context.close(); console.log("舊版離線快取升級、斷線開站與換語言：過");
  }
  console.log("PASS 語言分檔");
} finally { await browser.close(); server.close(); }
