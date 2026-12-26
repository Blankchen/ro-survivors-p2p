// 舊存檔、進行中的存檔、匯出匯入、選關介面（桌機與手機）、深淵之湖的客串頭目。
//   node tests/content-stages-save-browser.mjs
import { strict as assert } from "node:assert";
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { freshPage, openStageLab } from "./helpers/stage-lab.mjs";

const out = new URL("../test-results/", import.meta.url), shot = name => fileURLToPath(new URL(`stage-${name}.png`, out));
await mkdir(out, { recursive: true });
const { stages } = JSON.parse(await readFile(new URL("../ro-survivors-frontend-2026-12-02/extensions/content/data/stages-maps.json", import.meta.url), "utf8"));
const heroes = [[], ["mastering"], ["mastering", "golden_thief_bug", "drake", "kraken", "eddga", "moonlight"], ["baphomet", "dark_lord"], ["doppelganger", "timeholder"],
  ["dark_lord", "doppelganger", "timeholder", "lab_hunter", "dark_illusion", "zealotus", "detale", "maya"]];
const gates = page => page.evaluate(heroes => heroes.map((mvps, i) => { const h = lab.hero("old" + i, mvps); return [0, 200, 450, 600, 5000].map(gs => lab.Ff(h, gs).map(n => lab.We[n].id)); }), heroes);
const enter = (page, stage, save, id = "old5") => page.evaluate(async ({ stage, save, id }) => {
  await lab.Zi(lab.st(id), save, { ...lab.An, bank: 1 }, stage);
  const w = lab.world(); await w.world3d.whenReady(); w.god = true; w.events.onDrop = () => { w.state = "playing"; }; return w.time;
}, { stage, save, id });
const at = (page, t) => page.evaluate(t => { lab.world().time = t; }, t);
const alive = (page, id) => page.waitForFunction(id => { const w = lab.world(); if (w.state === "levelup") w.state = "playing"; return w.bosses.some(b => b.def.id === id && !b.dead); }, id, { timeout: 20000 });

// ---- 沒有新內容的版本：留下對照與進行中的存檔 ----
const before = await openStageLab({ content: false });
let oldGates, oldOrder, run;
try {
  oldGates = await gates(before.page);
  oldOrder = await before.page.evaluate(() => lab.We.map(s => s.id));
  await enter(before.page, "clock_tower");
  await before.page.waitForFunction(() => lab.world().enemies.length > 4);
  await at(before.page, 200);
  await before.page.waitForTimeout(500);
  run = JSON.parse(await before.page.evaluate(() => JSON.stringify(lab.world().snapshot())));
} finally { await before.close(); }

const now = await openStageLab();
try {
  const { page, errors } = now, newGates = await gates(page);
  assert.deepEqual(await page.evaluate(n => lab.We.slice(0, n).map(s => s.id), oldOrder.length), oldOrder, "既有關卡的索引不變");
  const added = new Set(stages.map(s => s.id));
  assert.deepEqual(newGates.map(h => h.map(l => l.filter(id => !added.has(id)))), oldGates.map(h => h.map(l => l.filter(id => id !== "goblin_throne"))), "既有關卡的解鎖結果不變");
  assert.deepEqual(newGates.map(h => h.map(l => l.filter(id => added.has(id)))).slice(0, 5).flat(2), [], "以前打過的頭目不會直接解鎖新關卡");
  assert.deepEqual(newGates[5][4].filter(id => added.has(id)), ["c2_nif"]);
  console.log("ok  舊存檔的解鎖與索引不變");

  // 舊版進行中的存檔：已過時間的客串頭目不補出，之後的照常出場。
  assert.ok(Math.abs(await enter(page, "clock_tower", run) - run.time) < 2);
  await page.waitForTimeout(1500);
  assert.ok(!await page.evaluate(() => lab.world().bosses.some(b => b.def.id === "owl_duke")));
  await at(page, 269.7);
  await alive(page, "executioner");
  console.log("ok  舊版進行中的存檔能接續");

  // 新關卡進行中存檔，重新整理後接續。
  await freshPage(page);
  await page.evaluate(() => lab.hero("old5", ["zealotus", "c2_glast_dark_lord"]));
  await enter(page, "c2_nif");
  await at(page, 154.7);
  await alive(page, "bloody_murderer");
  const saved = JSON.parse(await page.evaluate(() => JSON.stringify(lab.world().snapshot())));
  await freshPage(page);
  await enter(page, "c2_nif", saved);
  await alive(page, "bloody_murderer");
  assert.equal(await page.evaluate(() => lab.world().bosses.length), 1);
  assert.ok(await page.evaluate(() => !!lab.world().gloom));
  console.log("ok  新關卡的進行中存檔能接續");

  // 深淵之湖的客串：一般怪物血條，不影響樓層頭目。
  await freshPage(page);
  await enter(page, "abyss_03");
  await page.waitForFunction(() => lab.world().enemies.length > 4);
  await at(page, 269.7);
  await page.waitForFunction(() => { const w = lab.world(); if (w.state === "levelup") w.state = "playing"; return w.enemies.some(e => e.def.id === "abyss_03_ktullanux"); }, null, { timeout: 20000 });
  const elite = await page.evaluate(() => { const w = lab.world(), e = w.enemies.find(e => e.def.id === "abyss_03_ktullanux"), hp = w.enemies.filter(x => !x.def.boss && x !== e && !x.elite).map(x => x.maxHp); return { ratio: e.maxHp / Math.max(...hp), listed: w.bosses.includes(e) }; });
  assert.ok(elite.ratio > 5 && !elite.listed, JSON.stringify(elite));
  await page.screenshot({ path: shot("abyss-guest") });
  console.log("ok  深淵之湖的水晶龍");

  // 匯出再匯入：新關卡的進度要留著。
  await freshPage(page);
  await page.evaluate(() => lab.hero("old0", ["zealotus", "c2_glast_dark_lord", "lord_of_the_dead"], { stagesCleared: ["c2_glast", "c2_nif"] }));
  await page.reload();
  await page.waitForFunction(() => window.lab && !document.querySelector("#sp-play")?.disabled);
  await page.click("#sp-play");
  await page.locator("#charselect:not(.hidden)").waitFor();
  await page.locator("#save-export").evaluate(e => e.click());
  const [file] = await Promise.all([page.waitForEvent("download"), page.click("#npc-options .primary")]);
  const buffer = await readFile(await file.path());
  await page.evaluate(() => lab.hero("old0", []));
  await page.locator("#save-import-file").setInputFiles({ name: "save.json", mimeType: "application/json", buffer });
  await page.click("#npc-options .primary");
  await page.locator("#npc-text").filter({ hasText: "存檔已匯入" }).waitFor();
  const back = await page.evaluate(() => lab.st("old0"));
  // 過關紀錄由全部角色共用，所以會多出其他角色打過的頭目。
  for (const mvp of ["zealotus", "c2_glast_dark_lord", "lord_of_the_dead"]) assert.ok(back.mvpsDefeated.includes(mvp), mvp);
  assert.deepEqual(back.stagesCleared, ["c2_glast", "c2_nif"]);
  assert.deepEqual(errors, []);
  console.log("ok  匯出匯入保留新關卡進度");
} finally { await now.close(); }

// ---- 選關介面：把全部章節打開 ----
const modules = {};
for (const [name, chapter] of [["chapter3", 3], ["chapter4", 4], ["chapter5", 5], ["endless", 60]])
  modules[`extensions/content/stages/${name}.js`] = `export default { id: "${name}", stages: ${JSON.stringify(stages.filter(s => s.chapter === chapter).map(s => s.id))} };`;
for (const [kind, viewport] of [["desktop", { width: 1280, height: 860 }], ["phone", { width: 375, height: 760 }], ["landscape", { width: 740, height: 360 }]]) {
  const all = await openStageLab({ modules, viewport, mobile: kind !== "desktop" });
  try {
    const { page, errors } = all;
    await page.evaluate(() => { const h = lab.hero("menu", lab.We.map(s => s.mvp.id)); lab.EG(h, () => {}); });
    const pages = page.locator("#stg-pages button");
    assert.deepEqual((await pages.allTextContents()).map(name => name.replace("🔒 ", "")), Array.from({ length: 7 }, (_, i) => `第 ${i + 1} 章`));
    const seen = [];
    for (let i = 0; i < 7; i++) {
      await pages.nth(i)[kind === "desktop" ? "click" : "tap"]();
      const cards = page.locator("#stg-list .stg-card:not(.hidden)");
      seen.push(await cards.count());
      await cards.last().scrollIntoViewIfNeeded();
      await cards.last()[kind === "desktop" ? "click" : "tap"]();
      const name = await cards.last().locator("b").innerText();
      assert.ok((await page.innerText("#stg-detail")).includes(name), name);
      await page.waitForFunction(() => { const i = document.querySelector("#stg-list .sel img"); return i?.complete && i.naturalWidth > 1; });
      const box = await page.evaluate(() => { const w = innerWidth, r = [...document.querySelectorAll("#stg-pages button")].map(b => b.getBoundingClientRect()); return { fits: r.every(b => b.left >= 0 && b.right <= w + 1), tall: r.every(b => b.height >= 30), wide: document.documentElement.scrollWidth <= w + 1 }; });
      assert.deepEqual(box, { fits: true, tall: true, wide: true }, kind);
      if ([1, 2, 6].includes(i)) await page.screenshot({ path: shot(`menu-${kind}-${i + 1}`) });
    }
    assert.deepEqual(seen, [7, 6, 6, 4, 3, 6, 6]);
    assert.deepEqual(errors, []);
    console.log(`ok  選關介面 ${kind}`);
  } finally { await all.close(); }
}
console.log("PASS");
