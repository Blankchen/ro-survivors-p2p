// 裝備商人不賣遠征勳章、通貨石，也不能賭裝備：這些只能打關卡拿。買初始武器、賣裝與換卡照舊。
import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { openLab } from "./helpers/jobs-lab.mjs";

const main = await readFile(new URL("../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8");
const hook = `;window.shopTest = {
  seed() {
    const id = "shop", hero = {...OI("swordsman"), id, name:"Buyer", job:"swordsman", level:99, starterGiven:true, slot:0, look:{gender:"m",hair:1,hairColor:0,cloth:0}, record:II(), createdAt:Date.now(), stagesCleared:We.map(s => s.id)};
    hero.equipped = {}; sd([hero]); Yo({...Pt(), kafra:1e6, inventory:[], cards:{}, materials:{ medal: 7 }});
  },
  bag: () => Pt(), open: () => KU(() => {}, "shop"),
};`;
const lab = await openLab();
try {
  const page = await lab.person("shop");
  await page.route("**/build/main-B5fPZH1M.js", r => r.fulfill({ contentType: "text/javascript", body: `${main}\n${hook}\n` }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(1000); await page.reload(); await page.waitForFunction(() => window.shopTest && !document.querySelector("#sp-play")?.disabled, null, { timeout: 120000 });
  await page.evaluate(() => { document.getElementById("splash").classList.add("hidden"); shopTest.seed(); shopTest.open(); });
  assert.deepEqual(await page.locator("#shop [data-shop]").evaluateAll(all => all.map(b => b.dataset.shop)), ["sell", "buy", "swap"]);
  await page.locator('#shop [data-shop="buy"]').click();
  assert.equal(await page.locator("#shop-buy [data-good], #shop-buy [data-ore]").count(), 0);
  assert.equal(await page.locator("#shop-buy [data-starter-shop]").count(), 1);
  assert.match(await page.locator("#shop-buy .info-panel").innerText(), /勳章和通貨石不賣/);
  assert.ok(await page.evaluate(() => { const w = document.querySelector(".shop-window"); return w.scrollWidth <= w.clientWidth + 1; }));
  await lab.shot(page, "point-shop-goods");
  await page.locator('#shop [data-shop="swap"]').click(); assert.ok(await page.locator("#shop-swap").isVisible());
  await page.locator('#shop [data-shop="sell"]').click(); assert.ok(await page.locator("#shop-sell").isVisible());
  assert.deepEqual(await page.evaluate(() => { const b = shopTest.bag(); return [b.kafra, b.materials.medal]; }), [1e6, 7], "手上的勳章不動");
  console.log("PASS");
} finally { await lab.close(); }
