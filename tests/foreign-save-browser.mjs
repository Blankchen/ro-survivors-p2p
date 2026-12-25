// 真瀏覽器：把漢斯版格式的存檔併進目前進度，手機大小。設 HANS_DATA 時用該版全部裝備與卡片，並印出沒有對應的件數。
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { chromium } from "playwright";

const root = new URL("../", import.meta.url), game = new URL("ro-survivors-frontend-2026-12-02/", root);
const shots = fileURLToPath(new URL("test-results/", root));
mkdirSync(shots, { recursive: true });
const jobs = JSON.parse(readFileSync(new URL("extensions/content/data/jobs.json", game), "utf8")).jobs;
const wiki = process.env.HANS_DATA && JSON.parse(readFileSync(path.join(process.env.HANS_DATA, "catalog-0.35.json"), "utf8"));
const base = { rune_knight: "swordsman", arch_bishop: "acolyte", ranger: "archer", warlock: "mage" };
const names = wiki ? Object.keys(jobs).slice(0, 12) : Object.keys(base);
const hero = (id, slot, more) => ({ id, name: "漢斯" + slot, slot, level: 99, exp: 0, jobLevel: 70, jobExp: 0, levelRules: 5, look: { gender: slot % 2 ? "f" : "m", hair: 3, hairColor: 2, cloth: 1 },
  record: { totalKills: 100 + slot }, stats: { str: 50, agi: 40, vit: 30, int: 1, dex: 30, luk: 1 }, talents: {}, equipped: {}, starterGiven: true, ...more });
const characters = names.map((id, i) => hero("h" + i, i, { job: base[id] ?? jobs[id].from[0], promotion: id, jobLvOf: id, equipped: { weapon: i ? undefined : "sword", head_top: i ? undefined : "hat" } }));
const inventory = [{ uid: "sword", itemId: 1101, cards: [1004001, null, null], quality: 4, refine: 9, star: 5, affixes: [{ stat: "str", value: 5 }], ilvl: 80, tier: 5 },
  ...(wiki?.items ?? [{ id: 2254 }]).map((item, i) => ({ uid: "g" + i, itemId: item.id, cards: [], quality: 2 }))];
const doc = { "characters.v1": JSON.stringify(characters), "account.v1": JSON.stringify({ inventory, kafra: 500, materials: { 984: 3 }, unlocks: [],
  cards: Object.fromEntries((wiki?.cards ?? [{ id: 4001 }]).map(card => [card.id, 2])) }), "pets.v1": JSON.stringify({ pets: { poring: { intimacy: 300, at: 1 } } }) };

const server = spawn(process.env.PYTHON ?? "python3", ["serve_local.py", "--no-browser", "--port", "0"], { cwd: fileURLToPath(root) });
let browser;
try {
  const url = await new Promise((resolve, reject) => {
    setTimeout(() => reject(Error("Server startup timeout")), 15000).unref();
    server.stdout.on("data", chunk => { const m = String(chunk).match(/http:\/\/127\.0\.0\.1:\d+\//); if (m) resolve(m[0]); });
  });
  browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH, args: ["--enable-unsafe-swiftshader"] });
  const page = await (await browser.newContext({ locale: "zh-TW", viewport: { width: 390, height: 844 }, serviceWorkers: "block", reducedMotion: "reduce" })).newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem("ro-survivors:settings", JSON.stringify({ lang: "zh-TW", muted: true })));
  await page.route("**/*", route => route.request().url().startsWith(url) ? route.continue() : route.abort());
  const main = readFileSync(new URL("build/main-B5fPZH1M.js", game), "utf8");
  await page.route("**/build/main-B5fPZH1M.js", route => route.fulfill({ contentType: "text/javascript", body: main + `
    window.addMine = () => { io({...OI('swordsman'),id:'mine-1',name:'我的劍士',job:'swordsman',slot:0,look:{gender:'m',hair:1,hairColor:0,cloth:0},record:{...II(),totalKills:12},createdAt:1});
      window.dispatchEvent(new Event('ro-local-save-imported')); };
    window.heroes = () => js().map(c => ({ id:c.id, name:c.name, slot:c.slot, job:c.job, third:c.thirdJob?.id, thirdLevel:c.thirdJob?.level, title:Ju(c), level:c.level, stats:c.stats, equipped:c.equipped, bag:c.inventory.length, items:c.inventory.filter(i=>i.uid==='x_sword'), cards:{...c.cards} }));
    window.bank = () => Pt(); window.plaza = () => !!ce;` }));
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.addMine && !document.querySelector("#sp-play").disabled, null, { timeout: 60000 });
  await page.click("#sp-play");
  await page.locator("#charselect:not(.hidden)").waitFor();
  await page.evaluate(() => addMine());
  const open = async text => {
    await page.evaluate(() => document.querySelector("#save-foreign").click());
    await page.fill("#save-foreign-text", text);
    await page.click("#save-foreign-read");
  };
  await page.evaluate(() => document.querySelector("#save-foreign").click());
  await page.locator("#save-foreign-text").waitFor();
  await page.locator("#npc-text summary").click();
  await page.screenshot({ path: shots + "foreign-1.png" });
  await page.locator("#npc-options button").first().click();
  await open('{"nope":1}');
  assert.match(await page.locator("#npc-text [role=status]").innerText(), /讀不出存檔/);
  await page.locator("#npc-options button").first().click();

  const text = JSON.stringify({ rev: 12, doc });
  await open(text);
  await page.locator("#save-foreign-apply").waitFor();
  assert.equal(await page.locator(".save-foreign-row input:checked").count(), names.length);
  console.log((await page.locator("#npc-text").innerText()).split("\n").slice(-4).join(" | "));
  await page.screenshot({ path: shots + "foreign-2.png" });
  await page.click("#save-foreign-apply");
  await page.waitForFunction(() => document.querySelector("#npc-text").textContent.includes("存檔已匯入"));
  await page.screenshot({ path: shots + "foreign-3.png" });
  const after = await page.evaluate(() => ({ heroes: heroes(), bank: bank() }));
  assert.equal(after.heroes.length, names.length + 1);
  const mine = after.heroes.find(c => c.id === "mine-1");
  assert.equal(mine.name, "我的劍士");
  for (const [i, id] of names.entries()) {
    const c = after.heroes.find(c => c.id === "x_h" + i);
    assert.deepEqual([c.third, c.thirdLevel, c.level], [id, 70, 99], id);
  }
  const first = after.heroes.find(c => c.id === "x_h0");
  assert.equal(first.equipped.weapon, "x_sword");
  assert.deepEqual([first.items[0].refine, first.items[0].star, first.items[0].cards[0]], [9, 5, 4001]);
  assert.equal(first.stats.str, 50);
  assert.ok(after.bank.cards[4001] >= 2 && after.bank.kafra >= 500);
  await page.locator("#npc-options .primary").click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: shots + "foreign-4.png" });

  // 同一份再匯入：不重複加，已匯入過的預設不勾。
  await open(text);
  await page.locator("#save-foreign-apply").waitFor();
  assert.equal(await page.locator(".save-foreign-row input:checked").count(), 0);
  await page.locator(".save-foreign-row input").first().check();
  await page.click("#save-foreign-apply");
  await page.waitForFunction(() => document.querySelector("#npc-text").textContent.includes("存檔已匯入"));
  const again = await page.evaluate(() => ({ heroes: heroes(), bank: bank() }));
  assert.deepEqual([again.heroes.length, again.bank.inventory.length, again.bank.cards, again.bank.kafra], [after.heroes.length, after.bank.inventory.length, after.bank.cards, after.bank.kafra]);
  // 重新整理後仍在，匯入的角色進得了廣場。
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.heroes && !document.querySelector("#sp-play").disabled, null, { timeout: 60000 });
  assert.equal((await page.evaluate(() => heroes())).length, after.heroes.length);
  await page.click("#sp-play");
  await page.locator("#charselect:not(.hidden)").waitFor();
  await page.getByText("漢斯0", { exact: true }).first().click();
  await page.getByRole("button", { name: "開始遊戲" }).last().click();
  await page.waitForFunction(() => document.querySelector("#charselect").classList.contains("hidden") && plaza() && document.querySelector("#loading").classList.contains("hidden"), null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: shots + "foreign-5.png" });
  assert.deepEqual(errors, []);
  console.log("foreign save browser: ok", names.length, "characters");
} finally { await browser?.close(); server.kill(); }
