// 星盤：手機上真的點節點、選主修、放卡片、退點、重置，重新整理後還在，進場與冷卻、暴擊、治療都照星盤算。
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";

const lab = await openLab({ viewport: { width: 390, height: 844 } });
try {
  const page = await lab.person("star");
  const tab = async () => {
    await page.evaluate(() => window.jobsLab.enter(window.jobsLab.read() ?? window.jobsLab.hero("rune_knight", { third: 0 })));
    await page.waitForFunction(() => window.jobsLab.plaza());
    await page.evaluate(() => { window.jobsLab.openCharacter(); document.querySelector('[data-tab="talents"]')?.click(); });
    await page.waitForSelector(".star-tab", { state: "visible" });
    await page.locator(".star-tab").click();
    await page.locator('[data-mode="chart"]').click();
    await page.waitForTimeout(300);
  };
  const saved = () => page.evaluate(() => window.jobsLab.read().starChart ?? null), left = () => page.locator(".star-head b").innerText();
  const node = async id => { await page.locator(`[data-node="${id}"]`).click(); return page.locator(".star-detail").innerText(); };
  const act = name => page.locator(`[data-act="${name}"]`).click();
  await tab();
  assert.equal(await left(), "30");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "手機畫面不可左右捲動");
  for (const box of await page.locator(".star-node").all()) { const { width, height } = await box.boundingBox(); assert.ok(width >= 40 && height >= 40); }
  assert.deepEqual(await page.evaluate(async () => { const { ICONS } = await import(new URL("extensions/content/star/art.js", document.baseURI)); return ICONS.filter(id => !window.jobsLab.icon(id)); }), [], "每個節點的圖示都存在");
  await lab.shot(page, "star-empty");

  // 先看說明，不會直接花點。
  const text = await node("swordsman.k1");
  assert.match(text, /背水一戰/); assert.match(text, /代價/); assert.match(text, /花 7 點/);
  assert.equal(await saved(), null);
  await lab.shot(page, "star-preview");
  await act("take");
  assert.equal(await left(), "23");
  assert.equal((await saved()).nodes.length, 7);
  assert.ok((await saved()).main, "第一次點亮時自動帶入主修");
  assert.match(await page.locator(".star-tab").innerText(), /7\/30/);

  // 退中間的點會說明連帶幾點，退錯可以復原。
  assert.match(await node("swordsman.n1"), /連帶共 5 點/);
  await act("drop");
  assert.equal(await left(), "28");
  await act("undo");
  assert.equal(await left(), "23");

  // 換主修
  await page.locator('[data-open="main"]').click();
  await lab.shot(page, "star-main");
  const pick = await page.locator("[data-main]").evaluateAll(all => all.map(b => b.dataset.main).find(id => id === "bash") ?? all.at(-1).dataset.main);
  await page.locator(`[data-main="${pick}"]`).click();
  assert.equal((await saved()).main, pick);

  // 星位放卡片：能力值真的變、卡片不減少。
  await page.evaluate(() => { const c = window.jobsLab.read(), cards = window.jobsLab.gear.cards; window.starCard = Number(Object.keys(cards).find(id => cards[id].bonuses.length && !cards[id].uniquePerCharacter)); c.cards[window.starCard] = 1; window.jobsLab.save(c); });
  await page.reload(); await page.waitForFunction(() => window.jobsLab && !document.querySelector("#sp-play")?.disabled, null, { timeout: 120000 });
  await tab();
  assert.equal(await left(), "23", "重新整理後還在");
  await node("swordsman.o"); await act("take");
  const stats = () => page.evaluate(() => { const s = window.jobsLab.stats(window.jobsLab.read()); delete s.ext; return JSON.stringify(s); });
  const before = await stats(), card = await page.locator(".star-card option").nth(1).getAttribute("value");
  await page.locator(".star-card").selectOption(card);
  assert.deepEqual((await saved()).cards, { "swordsman.o": Number(card) });
  assert.notEqual(await stats(), before);
  assert.equal(await page.evaluate(id => window.jobsLab.read().cards[id], card), 1);
  await lab.shot(page, "star-card");

  // 推薦路線、換區、重置
  await page.locator('[data-open="plans"]').click();
  await lab.shot(page, "star-plans");
  await page.locator("[data-plan]").nth(1).click();
  assert.equal(await left(), "0");
  await page.locator('.star-side.right').click();
  assert.match(await page.locator(".star-crest").innerText(), /服事/);
  await page.locator('.star-side.left').click();
  await page.locator(".star-board").scrollIntoViewIfNeeded();
  await lab.shot(page, "star-full");
  // 其他分頁照常，切回來也還在。
  await page.locator(".tree-job:not(.star-tab)").first().click();
  assert.ok(await page.locator(".talent").count());
  await page.locator(".star-tab").click();
  await act("reset");
  assert.equal(await left(), "30");

  // 進場：冷卻、連放、暴擊、治療都照星盤。
  const fight = await page.evaluate(async main => {
    const L = window.jobsLab, chart = await import(new URL("extensions/content/star/chart.js", document.baseURI));
    const go = async ids => { const c = L.read(); c.starChart = { v: 1, nodes: [], main }; for (const id of ids) if (!chart.take(c, id)) throw Error(id); const game = await L.battle(c, 2); L.reset(game, [main]); return game; };
    const cd = game => game.weapons.find(w => w.id === main).finalCooldown(game), out = {};
    let game = await go([]); const plain = { cd: cd(game), double: game.stats.doubleChance };
    game = await go(["mage.k2"]); out.twin = [game.stats.doubleChance > plain.double + .99, cd(game) / plain.cd > 1.3];
    game = await go(["swordsman.k1"]); game.hp = 100; game.healPlayer(100); out.heal = Math.round(game.hp);
    game = await go(["swordsman.k2"]); game.stats.critChance = 5; let crits = 0; const add = game.addNumber; game.addNumber = function (...a) { if (a[6]) crits++; return add.apply(this, a); }; for (let i = 0; i < 20; i++) game.damageEnemy(game.labMobs[0], 10, { src: main }); out.crits = crits;
    game = await go(["swordsman.k1", "swordsman.o"]); L.run(game, 5); out.runs = game.dmgLog.size > 0;
    return out;
  }, pick);
  assert.deepEqual(fight, { twin: [true, true], heal: 150, crits: 0, runs: true });
  assert.deepEqual(lab.errors, []);
  console.log("PASS star chart");
} finally { await lab.close(); }
