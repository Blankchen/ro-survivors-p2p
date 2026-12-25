// 點數商店：真的按商店的按鈕買材料、賭裝備，重新載入後都還在；賭來的裝備賣回去平均不能賺。
import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { openLab } from "./helpers/jobs-lab.mjs";

const main = await readFile(new URL("../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8");
const hook = `;window.shopTest = {
  seed(kafra, stages) {
    const id = "shop", hero = {...OI("swordsman"), id, name:"Buyer", job:"swordsman", level:99, starterGiven:true, slot:0, look:{gender:"m",hair:1,hairColor:0,cloth:0}, record:II(), createdAt:Date.now(), stagesCleared:stages};
    hero.equipped = {}; sd([hero]); Yo({...Pt(), kafra, inventory:[], cards:{}, materials:{}, shopDay:undefined});
  },
  bag: () => Pt(), open: () => KU(() => {}, "shop"), stages: () => We.filter(s => !s.season).map(s => [s.id, s.tier]),
  pools: () => { const out = []; for (const job of Object.keys(qE)) for (const gender of ["m","f"]) { const c = st("shop"); c.job = job; c.look.gender = gender; io(c); for (let t = 1; t <= 11; t++) for (const slot of Object.keys(GAMBLE_SLOTS)) out.push([job, t, slot, gamblePool("shop", slot, t).length]); } return out; },
  resale: () => { const out = []; for (let tier = 1; tier <= 11; tier++) for (const slot of Object.keys(GAMBLE_SLOTS)) { const pool = gamblePool("shop", slot, tier); let sum = 0; for (const id of pool) [0,.45,.35,.17,.03].forEach((p, q) => { if (p) sum += p * Kd({...Lh(id, ig(id,q)), quality:q, tier, affixes:Sh(q,tier,id,"swordsman")}); }); out.push([tier, slot, sum / pool.length / (3000 * 1.35 ** (tier - 1))]); } return out; },
};`;
const lab = await openLab();
try {
  const page = await lab.person("shop");
  await page.route("**/build/main-B5fPZH1M.js", r => r.fulfill({ contentType: "text/javascript", body: `${main}\n${hook}\n` }));
  const load = async () => { await page.waitForTimeout(1000); await page.reload(); await page.waitForFunction(() => window.shopTest && !document.querySelector("#sp-play")?.disabled, null, { timeout: 120000 }); await page.evaluate(() => document.getElementById("splash").classList.add("hidden")); };
  const T = (name, ...args) => page.evaluate(([name, args]) => window.shopTest[name](...args), [name, args]);
  await page.setViewportSize({ width: 390, height: 844 });
  await load();
  const stages = await T("stages"), upTo = n => stages.filter(([, tier]) => tier <= n).map(([id]) => id);
  await T("seed", 1e6, upTo(5)); await T("open");
  const tab = id => page.locator(`#shop [data-shop="${id}"]`), good = id => page.locator(`#shop [data-good="${id}"]`), fits = () => page.evaluate(() => { const w = document.querySelector(".shop-window"); return document.documentElement.scrollWidth <= innerWidth && w.scrollWidth <= w.clientWidth + 1; });

  await tab("buy").click();
  assert.equal(await page.locator("#shop [data-good]").count(), 8);
  await good("medal").click(); await good("orb_chaos").click(); await good("orb_chaos").click();
  assert.deepEqual((await T("bag")).materials, { medal: 10, orb_chaos: 2 });
  assert.equal((await T("bag")).kafra, 1e6 - 5000 - 2000 - 2200);
  assert.match(await page.locator("#shop-buy .info-panel").innerText(), /混沌石/);
  await good("orb_fate").click();
  assert.match(await page.locator("#npc-text").innerText(), /60,000[\s\S]*命運石/);
  await page.locator("#npc-options button.primary").click();
  assert.equal((await T("bag")).materials.orb_fate, 1);
  assert.ok(await fits(), "購買頁超出手機寬度");
  await lab.shot(page, "point-shop-goods");

  await tab("gamble").click();
  assert.equal(await tab("gamble").innerText(), "賭裝備");
  const before = await T("bag");
  for (const slot of ["weapon", "head", "armor", "shield", "garment", "shoes", "acc"]) {
    const n = (await T("bag")).inventory.length;
    await page.locator(`#shop-gamble [data-slot="${slot}"]`).click();
    if (await page.locator("#npc-dialog").isVisible()) await page.locator("#npc-options button.primary").click();
    assert.equal((await T("bag")).inventory.length, n + 1, slot);
  }
  const after = await T("bag");
  assert.ok(after.kafra < before.kafra && after.inventory.every(i => i.tier === 5 && i.quality >= 1 && i.affixes.length && i.uid));
  assert.ok(await fits(), "賭裝備頁超出手機寬度");
  await lab.shot(page, "point-shop-gamble");

  await load();
  const saved = await T("bag");
  assert.deepEqual([saved.kafra, saved.shopDay, saved.inventory.length], [after.kafra, after.shopDay, 7], "重新載入後價格與裝備都要還在");

  const resale = await T("resale"); const worst = resale.reduce((a, b) => b[2] > a[2] ? b : a);
  console.log("賣回比例最高", worst);
  assert.ok(worst[2] < .7, `賣回去會賺：${worst}`);
  const empty = (await T("pools")).filter(row => !row[3]).map(row => row.slice(0, 3).join(" "));
  console.log("沒有東西可出", empty.length, empty.slice(0, 20));

  await T("seed", 10, []); await T("open"); await tab("buy").click();
  assert.equal(await page.locator("#shop [data-good]:not(:disabled)").count(), 0);
  await tab("gamble").click();
  assert.equal(await page.locator("#shop-gamble [data-slot]:not(:disabled)").count(), 0);
  assert.match(await page.locator("#shop-gamble .box-title").innerText(), /第 1 階/);
  console.log("PASS");
} finally { await lab.close(); }
