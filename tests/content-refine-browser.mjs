// 強化失敗：真的按鐵匠的按鈕。+10 以後失敗掉 1 級、到 +10 為止，沒有保底，裝備、卡片與寶石不變；等級重新整理、匯出再匯入都還在。
import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { openLab } from "./helpers/jobs-lab.mjs";

const PHONE = { width: 390, height: 844 }, main = await readFile(new URL("../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8");
const hook = `;window.refineTest = {
  seed() {
    const id = "refine";
    sd([{...OI("swordsman"), id, name:"Refiner", job:"swordsman", starterGiven:true, slot:0, look:{gender:"m",hair:1,hairColor:0,cloth:0}, record:II(), createdAt:Date.now()}]);
    Yo({...Pt(), inventory:[{...Lh(1105,1), uid:"sword", quality:5, tier:4, ilvl:40, refine:7, star:7, affixes:[], cards:[4115,null], jewels:["r.bash.0"]},
      {...Lh(2303,1), uid:"coat", quality:3, tier:4, ilvl:40, refine:4, affixes:[], cards:[]}], cards:{}, materials:{medal:2000}});
  },
  smith: () => WU("refine", () => {}),
  sword: () => Pt().inventory.find(i => i.uid === "sword"),
  medals: () => Pt().materials.medal ?? 0,
};`;
const lab = await openLab();
try {
  const page = await lab.person("refine");
  await page.route("**/build/main-B5fPZH1M.js", r => r.fulfill({ contentType: "text/javascript", body: `${main}\n${hook}\n` }));
  const load = async () => { await page.reload(); await page.waitForFunction(() => window.refineTest && !document.querySelector("#sp-play")?.disabled, null, { timeout: 120000 }); };
  await load();
  await page.evaluate(() => { document.getElementById("splash").classList.add("hidden"); window.refineTest.seed(); window.refineTest.smith(); });
  const go = page.locator("#smith-go"), pity = page.locator("#smith-detail .ref-pity"), rate = page.locator("#smith-detail .pct");
  const state = () => page.evaluate(() => ({ item: window.refineTest.sword(), medals: window.refineTest.medals() }));
  const worst = () => go.evaluate(b => { const native = Math.random; try { Math.random = () => .999999; b.click(); } finally { Math.random = native; } });
  await page.locator('#smith-list [data-uid="sword"]').click();
  const start = await state();
  assert.equal(await rate.innerText(), "40%");
  assert.match(await pity.innerText(), /成功率 40%。\s*失敗會掉回 \+13，裝備不會壞/);
  await worst();
  assert.equal(await rate.innerText(), "45%");
  assert.match(await page.locator("#smith-detail .ref-result").innerText(), /\+15 強化失敗.*沒有損壞，現在是 \+13。下次成功率 45%/);
  assert.deepEqual(await state(), { item: { ...start.item, star: 6 }, medals: start.medals - 10 });
  await lab.shot(page, "refine-desktop");
  await page.setViewportSize(PHONE);
  await go.scrollIntoViewIfNeeded();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "手機畫面不可左右捲動");
  await lab.shot(page, "refine-phone");

  // 重新整理後還在；匯出、改掉本機、再匯入也會還原。
  await load();
  assert.equal((await state()).item.star, 6);
  const select = async () => { await page.locator("#sp-play").click(); await page.locator("#charselect:not(.hidden)").waitFor(); };
  await select();
  await page.locator("#save-export").click();
  const [file] = await Promise.all([page.waitForEvent("download"), page.locator("#npc-options button.primary, #npc-options a.primary").first().click()]);
  const text = await readFile(await file.path(), "utf8");
  assert.equal(JSON.parse(text).data["ro-survivors.account.v1"].inventory.find(i => i.uid === "sword").star, 6);
  const bad = JSON.parse(text); bad.data["ro-survivors.account.v1"].inventory[0].refineFails = "9";
  await load();
  await page.evaluate(() => window.refineTest.seed());
  await select();
  assert.equal((await state()).item.star, 7);
  await page.locator("#save-import-file").setInputFiles({ name: "bad.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(bad)) });
  await page.locator("#npc-text").filter({ hasText: "相容" }).waitFor();
  await page.locator("#npc-options button:first-of-type").click();
  assert.deepEqual([(await state()).item.star, (await state()).item.refineFails], [7, undefined], "格式不對的存檔要拒絕");
  await page.locator("#save-import-file").setInputFiles({ name: "save.json", mimeType: "application/json", buffer: Buffer.from(text) });
  await page.locator("#npc-options .primary").click();
  await page.waitForFunction(() => window.refineTest?.sword()?.star === 6);

  await load();
  await page.evaluate(() => { document.getElementById("splash").classList.add("hidden"); window.refineTest.smith(); });
  await page.locator('#smith-list [data-uid="sword"]').click();
  for (let k = 0; k < 6; k++) await worst();
  assert.match(await pity.innerText(), /失敗維持 \+10，不掉級/);
  const low = (await state()).item;
  assert.deepEqual([low.refine + low.star, low.cards, low.jewels, low.quality], [10, start.item.cards, start.item.jewels, start.item.quality], "掉到 +10 就停，其餘不變");

  // 連續強化：失敗也會繼續，直到目標；確認視窗寫平均與最多消耗。
  await page.locator("#smith-target").selectOption("18");
  await page.locator("#smith-auto").click();
  assert.match(await page.locator("#npc-text").innerText(), /平均消耗 .*× [\d,]+/);
  await page.waitForTimeout(400);
  await lab.shot(page, "refine-confirm");
  await page.evaluate(() => { window.nativeRandom = Math.random; Math.random = () => .1; });
  await page.locator("#npc-options button.primary").click();
  await page.waitForFunction(() => window.refineTest.sword().refine + window.refineTest.sword().star === 18, null, { timeout: 15000 });
  await page.evaluate(() => { Math.random = window.nativeRandom; });
  assert.deepEqual([(await state()).item.refine, (await state()).item.star], [9, 9]);
  assert.equal(await page.locator("#smith .ref-warn").count(), 0);
  assert.deepEqual(lab.errors, []);
  console.log("content refine browser: ok");
} finally { await lab.close(); }
