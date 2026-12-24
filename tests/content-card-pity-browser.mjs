// 卡片保底與兌換：真的打一場單人關卡，累積到上限就掉卡並歸零；圖鑑與選關看得到進度，存檔匯出匯入後還在；商店用 3 張換 1 張。
import { strict as assert } from "node:assert";
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { freshPage, openStageLab } from "./helpers/stage-lab.mjs";

const hook = `Object.assign(window.lab, { Pt, Yo, KU, SG, dg, jt, HU, zU, exchangeTargets, monsterCards, sK, xI, card: id => Zt[id] });`;
const lab = await openStageLab({ hook }), { page } = lab;
const out = new URL("../test-results/", import.meta.url);
await mkdir(out, { recursive: true });
const shot = name => page.screenshot({ path: fileURLToPath(new URL(`${name}.png`, out)) });
const stash = () => page.evaluate(() => { const s = lab.Pt(); return { cards: s.cards, pity: s.cardPity ?? null }; });
try {
  // 1. 打一場：差一隻就滿的波利一定掉卡，另一種只累積。最差的亂數，排除原本的機率。
  const run = await page.evaluate(async () => {
    const hero = lab.hero("pity");
    lab.Yo({ ...lab.Pt(), cards: {}, cardPity: { poring: 1999.5, lunatic: 40 } });
    await lab.Zi(lab.st(hero.id), undefined, { ...lab.An }, "prontera");
    const w = lab.world(); await w.world3d.whenReady();
    w.god = true; w.events.onDrop = () => { w.state = "playing"; };
    const kill = id => { const e = w.spawnEnemy(id, 1, false, { x: w.player.x + 400, y: w.player.y }); w.killEnemy(e, true); };
    const native = Math.random; let first, later;
    try { Math.random = () => .999999; kill("poring"); first = w.pickups.filter(p => p.kind === "card").length; kill("poring"); kill("lunatic"); later = w.pickups.filter(p => p.kind === "card").length; } finally { Math.random = native; }
    const saved = lab.xI(JSON.parse(JSON.stringify(w.snapshot())));
    const card = w.pickups.find(p => p.kind === "card");
    w.collect(card); card.dead = true;
    const count = w.cardPity.count("poring");
    kill("lunatic");
    return { first, later, saved: saved.cardPity, count, ref: card.ref, cards: lab.monsterCards("poring"), odds: w.cardOdds({ def: lab.Xe.poring }), again: w.cardPity.save() };
  });
  assert.equal(run.first, 1);
  assert.equal(run.later, 1, "還沒撿起來之前不會再掉第二張");
  assert.ok(run.cards.includes(run.ref));
  assert.equal(run.count, 0);
  assert.ok(run.odds > 0 && run.odds <= .003, `${run.odds}`);
  assert.ok(run.saved.some(([id, n]) => id === "poring" && n > 0), "中斷的那場也會存累積");
  await page.evaluate(() => { const w = lab.world(); w.state = "over"; w.events.onGameOver(false); });
  await page.waitForFunction(() => lab.Pt().cardPity?.lunatic > 40);
  const settled = await stash();
  assert.equal(settled.cards[run.ref], 1);
  assert.ok(!(settled.pity.poring > 200), `拿到卡之後歸零：${settled.pity.poring}`);

  // 2. 存檔格式：重新整理、匯出再匯入都在；壞掉的格式要拒絕。
  await freshPage(page);
  assert.deepEqual((await stash()).pity, settled.pity);

  const select = async () => { await page.locator("#sp-play").click(); await page.locator("#charselect:not(.hidden)").waitFor(); };
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.lab && document.querySelector("#sp-play")?.disabled === false);
  await select();
  await page.locator("#save-export").click();
  const [file] = await Promise.all([page.waitForEvent("download"), page.locator("#npc-options button.primary, #npc-options a.primary").first().click()]);
  const text = await readFile(await file.path(), "utf8"), bad = JSON.parse(text);
  assert.deepEqual(bad.data["ro-survivors.account.v1"].cardPity, settled.pity);
  bad.data["ro-survivors.account.v1"].cardPity = { poring: "9" };
  await page.evaluate(() => { const s = lab.Pt(); delete s.cardPity; lab.Yo(s); });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.lab && document.querySelector("#sp-play")?.disabled === false);
  assert.equal((await stash()).pity, null, "舊存檔沒有這個欄位也能讀");
  await select();
  await page.locator("#save-import-file").setInputFiles({ name: "bad.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(bad)) });
  await page.locator("#npc-text").filter({ hasText: "相容" }).waitFor();
  await page.locator("#npc-options button:first-of-type").click();
  assert.equal((await stash()).pity, null, "格式不對的存檔要拒絕");
  await page.locator("#save-import-file").setInputFiles({ name: "save.json", mimeType: "application/json", buffer: Buffer.from(text) });
  await page.locator("#npc-options .primary").click();
  await page.waitForFunction(() => window.lab?.Pt().cardPity?.lunatic > 40);
  await freshPage(page);

  // 3. 選關的怪物說明與圖鑑
  const tip = await page.evaluate(() => { lab.Yo({ ...lab.Pt(), cardPity: { poring: 1234, golden_thief_bug: 4 } }); return [lab.SG("poring"), lab.SG("golden_thief_bug")]; });
  assert.match(tip[0], /卡片保底 <b>1,234 \/ 2,000/);
  assert.match(tip[1], /卡片保底 <b>4 \/ 10/);

  // 4. 兌換
  const setup = await page.evaluate(() => {
    const all = lab.exchangeTargets(), normal = all.filter(id => !lab.zU(id)), low = normal.filter(id => lab.HU(id) === 2), boss = all.filter(id => lab.zU(id) === "mvp" && lab.HU(id) <= 3);
    lab.Yo({ ...lab.Pt(), inventory: [], cards: { [low[0]]: 3, [low[1]]: 2, [boss[0]]: 1 } });
    lab.KU(() => {}, null);
    return { low, names: low.map(lab.jt), targets: all.length };
  });
  assert.ok(setup.targets > 100);
  await page.locator('#shop [data-shop="swap"]').click();
  assert.equal(await page.locator('#shop [data-shop="swap"]').innerText(), "卡片兌換");
  assert.equal(await page.locator("#shop-swap [data-card]").count(), 2, "只有一張的卡不能拿來換");
  const cell = id => page.locator(`#shop-swap [data-card="${id}"]`);
  await cell(setup.low[0]).click();
  await cell(setup.low[0]).click();
  await cell(setup.low[1]).click();
  const rows = page.locator("#shop-swap [data-target]");
  const offered = await rows.evaluateAll(list => list.map(b => [lab.zU(Number(b.dataset.target)) ?? "", lab.HU(Number(b.dataset.target))]));
  assert.ok(offered.length > 5 && offered.every(([boss, tier]) => !boss && tier <= 2), JSON.stringify(offered));
  await shot("card-exchange-desktop");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector("#shop-swap").scrollWidth <= document.querySelector("#shop-swap").clientWidth + 1), "手機畫面不可左右捲動");
  await shot("card-exchange-phone");
  await page.locator("#shop-swap input").fill(setup.names[4]);
  assert.ok(await rows.count() >= 1);
  await page.locator(`#shop-swap [data-target="${setup.low[4]}"]`).click();
  await page.locator("#npc-options button.primary").click();
  const after = (await stash()).cards;
  assert.deepEqual([after[setup.low[0]], after[setup.low[1]], after[setup.low[4]]], [1, 1, 1]);
  assert.match(await page.locator("#shop-swap .info-panel").innerText(), /換到了/);
  await page.locator("#shop-close").click();

  // 5. 圖鑑
  await page.setViewportSize({ width: 1180, height: 860 });
  await page.evaluate(() => document.querySelector("#wiki-btn").click());
  await page.waitForSelector("#wk-search:enabled");
  await page.locator('#wk-nav [data-sec="monsters"]').evaluate(e => e.click());
  await page.locator("#wk-detail .card-pity").first().waitFor({ state: "attached" });
  assert.ok((await page.locator("#wk-detail .card-pity").allTextContents()).some(text => text.includes("1,234 / 2,000")));
  await page.locator("#wk-detail .card-pity", { hasText: "1,234" }).first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  await shot("card-pity-wiki");
  assert.deepEqual(lab.errors, []);
  console.log("card pity browser: ok");
} catch (error) { await shot("card-pity-failed").catch(() => {}); throw error; } finally { await lab.close(); }
