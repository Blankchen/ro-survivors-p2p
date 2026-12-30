// 真瀏覽器：首頁解壓後 9 MB 以下、下載 4 MB 以下；公告打開才下載舊紀錄、看過的紅點不會重新亮；葡文介面字還在。
import { strict as assert } from "node:assert";
import { openStageHost } from "./helpers/stage-lab.mjs";
const host = await openStageHost();
const open = async locale => {
  const context = await host.browser.newContext({ locale, serviceWorkers: "block", viewport: { width: 1366, height: 768 } }), page = await context.newPage(), errors = []; page.on("pageerror", e => errors.push(e.message));
  await page.route(/^https:/, route => route.abort()); await page.addInitScript(() => performance.setResourceTimingBufferSize(9000)); await page.goto(host.url, { waitUntil: "domcontentloaded" }); await page.waitForFunction(() => document.getElementById("sp-play")?.disabled === false && !document.getElementById("boot-cover"), null, { timeout: 90000 }); return { context, page, errors };
};
const loaded = page => page.evaluate(() => [...performance.getEntriesByType("navigation"), ...performance.getEntriesByType("resource")].filter(x => x.name.startsWith(location.origin)).map(x => [new URL(x.name).pathname, x.encodedBodySize, x.decodedBodySize]));
try {
  const { context, page, errors } = await open("zh-TW"), late = /boss-sheets|build\/news/, first = (await loaded(page)).filter(([path]) => !late.test(path)), sum = i => first.reduce((all, row) => all + row[i], 0);
  assert.ok(sum(2) < 9_000_000, `解壓後 ${sum(2)}`); assert.ok(sum(1) < 4_000_000, `下載 ${sum(1)}`); console.log("首頁 下載", sum(1), "解壓後", sum(2), "請求", first.length);
  await page.waitForFunction(() => performance.getEntriesByType("resource").some(x => x.name.includes("boss-sheets"))); assert.ok(!(await loaded(page)).some(([path]) => path.includes("build/news")));
  assert.ok(await page.evaluate(() => document.getElementById("news-btn").classList.contains("fresh") || localStorage.getItem("ro-survivors.news-seen") === null));
  await page.evaluate(() => document.getElementById("news-btn").click()); await page.waitForFunction(() => document.querySelectorAll("#news-tabs button").length > 40);
  const tabs = await page.locator("#news-tabs button").count(); await page.locator("#news-tabs button").last().evaluate(b => b.click()); assert.match(await page.locator("#news-body").innerText(), /第一個公開測試版/); assert.deepEqual((await loaded(page)).filter(([path]) => path.includes("build/news")).map(row => row[0]), ["/build/news/zh-TW.js"]);
  await page.evaluate(() => document.getElementById("news-close").click()); await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForFunction(() => document.getElementById("sp-play")?.disabled === false && document.getElementById("sp-today")?.getAttribute("aria-busy") === "false"); await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => document.getElementById("news-btn").classList.contains("fresh")), false, "看過就不再亮"); assert.deepEqual(errors, []); await context.close(); console.log("公告", tabs, "頁：過");
  const pt = await open("pt-BR"); assert.match(await pt.page.locator("#splash").innerText(), /Novidades de hoje/i); assert.equal(await pt.page.evaluate(async () => (await import("./standalone-pt-br.js")).uiText("離開公會戰")), "Sair da Guerra de Clãs"); assert.deepEqual(pt.errors, []); await pt.context.close(); console.log("葡文：過");
  console.log("PASS 首頁大小");
} finally { await host.close(); }
