// 手機上真的用職業星盤：舊角色改用、點推薦路線、點星星換終點、退點、復原、重新整理後還在、進場生效、換得回舊天賦。加 desktop 用電腦版寬度，加職業代號只測那幾個。
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";
const phone = !process.argv.includes("desktop"), tag = phone ? "phone" : "desktop", lab = await openLab({ viewport: phone ? { width: 390, height: 844 } : { width: 1180, height: 800 } });
const run = async (job, routes, big) => {
  const page = await lab.person(job); page.setDefaultTimeout(10000);
  const open = async () => { await page.evaluate(job => jobsLab.enter(jobsLab.read() ?? jobsLab.hero(job, { third: 0 })), job); await page.waitForFunction(() => jobsLab.plaza()); await page.evaluate(() => { jobsLab.openCharacter(); document.querySelector('[data-tab="talents"]').click(); }); };
  const saved = () => page.evaluate(() => { const c = jobsLab.read(); return { tree: c.thirdJob.tree ?? null, talents: c.thirdJob.talents, native: c.talents, star: c.starChart ?? null, run: c.runSkills ?? null }; });
  const lit = () => page.evaluate(() => { const c = jobsLab.read(); return [jobsLab.tree.lit(c), jobsLab.pool(c)]; });
  await open(); const before = await saved();
  await page.locator('[data-job="@third"]').click(); await page.locator("[data-tree-on]").click();
  if (await page.locator(".tm-map.wheel").count()) { if (!await page.locator('[data-do="classic"]').count()) await page.locator("[data-do=routes]").click(); await page.locator('[data-do="classic"]').first().click(); } // 天賦星盤另外由 style-browser.mjs 測
  assert.ok((await saved()).tree.on); assert.equal(await page.locator(".tree-board").count(), 0); assert.equal(await page.locator(".tree-job").count(), 0);
  await lab.shot(page, `tree-${job}-first-${tag}`);
  for (const key of routes) {
    if (!await page.locator(`[data-route="${key}"]`).count()) await page.locator('[data-do="routes"]').click();
    if (key === routes[0]) await lab.shot(page, `tree-${job}-routes-${tag}`);
    await page.locator(`[data-route="${key}"]`).click(); await page.waitForTimeout(200);
    const [skills, pool] = await lit(); assert.ok(skills.length >= 3 && skills.length <= 6, skills.join()); assert.deepEqual([...pool].sort(), [...skills].sort());
    await page.locator(".tm").evaluate(el => el.scrollIntoView()); await lab.shot(page, `tree-${job}-${key}-${tag}`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  // 流派卡：核心聖物顯示去哪打，拿到、穿上後會變；存一套流派再載回來
  const relic = await page.evaluate(async ([job, key]) => { const { bondOf } = await import(new URL("extensions/content/tree/bonds.js", document.baseURI)); return bondOf(job, key)?.item ?? 0; }, [job, routes[0]]);
  if (relic) {
    await page.locator('[data-do="routes"]').click(); assert.equal(await page.locator(".tm-gear").count(), 3); assert.match(await page.locator(".tm-gear").first().innerText(), /去打：/);
    await page.evaluate(async item => { const { LEGENDS, legendAffixes } = await import(new URL("extensions/content/items/legends.js", document.baseURI)), c = jobsLab.read(), bag = jobsLab.stash(); bag.inventory.push({ ...jobsLab.gear.make(item, 5), uid: "relic1", quality: 5, tier: 3, affixes: legendAffixes(LEGENDS.find(l => l.itemId === item), 3) }); jobsLab.saveStash(bag); const kind = jobsLab.gear.items[item].slot; const now = jobsLab.read(); now.equipped[kind === "acc" ? "acc1" : kind] = "relic1"; jobsLab.save(now); return jobsLab.enter(jobsLab.read()); }, relic);
    await open(); if (!await page.locator(".tm-gear").count()) await page.locator('[data-do="routes"]').click();
    assert.match(await page.locator(".tm-gear").first().innerText(), /穿著/); await page.locator(".tm-gear").first().scrollIntoViewIfNeeded(); await page.locator("#loading").waitFor({ state: "hidden" }); await lab.shot(page, `tree-${job}-gear-${tag}`);
    await page.locator(`[data-route="${routes[0]}"]`).click(); const mine = (await saved()).tree.nodes;
    assert.ok(await page.evaluate(() => { const s = { ext: {} }; try { jobsLab.loadout(jobsLab.read()).applyStats(new Proxy(s, { get: (o, k) => o[k] ?? 0 })); } catch (e) { return String(e); } return s.ext.legends && s.ext.rules.length; }) > 0);
    await page.locator('[data-do="routes"]').click(); await page.locator('[data-do="builds"]').click(); await page.locator('[data-save="0"]:not([disabled])').click(); await page.locator('[data-load="0"]:not([disabled])').waitFor(); await page.click("#ps-close");
    await page.locator(`[data-route="${routes[2]}"]`).click(); assert.notDeepEqual((await saved()).tree.nodes, mine);
    await page.locator('[data-do="routes"]').click(); await page.locator('[data-do="builds"]').click(); await page.locator('[data-load="0"]:not([disabled])').click(); await page.click("#ps-close"); await page.waitForTimeout(300);
    assert.deepEqual([...(await saved()).tree.nodes].sort(), [...mine].sort(), "載入流派後星盤要換回來"); if (await page.locator('[data-do="routes"].active').count() === 0) await page.locator('[data-do="routes"]').click(); await page.locator(`[data-route="${routes[2]}"]`).click(); await page.waitForTimeout(200);
  }
  // 點技能星看兩個終點，免費換成另一個
  await page.locator(`[data-go="${big}"]`).click(); assert.equal(await page.locator(".tm-ends article").count(), 2);
  await page.locator(".tm-sheet").evaluate(el => el.scrollIntoView({ block: "end" })); await lab.shot(page, `tree-${job}-sheet-${tag}`);
  const other = page.locator(".tm-ends article:not(.on) [data-on]"), swap = await other.getAttribute("data-on"), spent = (await saved()).tree.nodes.length;
  assert.ok((await other.boundingBox()).height >= 40);
  await other.click(); let now = await saved(); assert.ok(now.tree.nodes.includes(swap)); assert.equal(now.tree.nodes.length, spent);
  await page.locator('[data-do="undo"]').click(); assert.ok(!(await saved()).tree.nodes.includes(swap));
  await page.locator(`[data-star="${big}"]`).click({ force: true }); await page.locator(`[data-off="${big}"]`).click(); assert.ok(!(await lit())[0].includes(big)); await page.locator('[data-do="undo"]').click(); assert.ok((await lit())[0].includes(big));
  await page.locator('[data-zoom="0"]').click(); const map = await page.evaluate(() => { const b = document.querySelector(".tm-map"), s = b.firstElementChild.getBoundingClientRect(); return [s.width <= b.clientWidth + 1, s.height <= b.clientHeight + 1]; }); assert.deepEqual(map, [true, true]);
  await lab.shot(page, `tree-${job}-all-${tag}`);
  await page.waitForTimeout(800); now = await saved(); await page.reload(); await page.waitForFunction(() => window.jobsLab && !document.querySelector("#sp-play")?.disabled, null, { timeout: 120000 }); assert.deepEqual(await saved(), now);
  const fight = await page.evaluate(async () => { const c = jobsLab.read(), g = await jobsLab.battle(c, 6), start = [...g.slots, ...g.snapshot().battleCards?.locked ?? []]; const deck = g.rollChoices(), cards = { n: deck.length, basic: deck.some(x => x.id === g.basicAttack), max: g.maxSkills, slots: g.slots.length, perks: { ...g.perksLeft } }; jobsLab.reset(g, jobsLab.tree.lit(c)); jobsLab.run(g, 12);
    const fresh = g.freshChoices().map(x => x.id).filter(id => jobsLab.skills[id].kind === "weapon"), top = [...g.dmgLog].map(([k, p]) => [k, [...p.values()].reduce((a, b) => a + b, 0)]).sort((a, b) => b[1] - a[1])[0][0]; return { cards, lit: jobsLab.tree.lit(c), start, fresh, top, rules: g.stats.ext.rules.length, form: g.stats.ext.form, star: !!g.stats.ext.star, gems: !!g.stats.ext.gems }; });
  console.log(job, JSON.stringify(fight)); assert.deepEqual([fight.cards.n, fight.cards.basic, fight.cards.max], [3, false, fight.lit.length]); assert.deepEqual(new Set(fight.start), new Set(fight.lit), "帶的招都在這一場"); assert.deepEqual(fight.fresh, []); assert.ok(fight.lit.includes(fight.top) && !fight.star && !fight.gems && (fight.rules || Object.keys(fight.form).length));
  await page.reload(); await page.waitForFunction(() => window.jobsLab && !document.querySelector("#sp-play")?.disabled, null, { timeout: 120000 }); await open();
  await page.locator('[data-do="old"]').click(); const back = await saved(); assert.equal(back.tree.on, false); assert.deepEqual({ ...back, tree: null }, { ...before, tree: null }); assert.ok(await page.locator(".tree-job").count() >= 2);
};
try {
  // 每張星盤都跑：三條推薦路線、第三條的主招。一次開六頁。
  const { TREES } = await import("../ro-survivors-frontend-2026-12-02/extensions/content/tree/data.js"), chosen = process.argv.slice(2).filter(a => a !== "desktop"), queue = chosen.length ? chosen : Object.keys(TREES);
  await Promise.all(Array.from({ length: 6 }, async () => { for (let job; job = queue.shift();) { const { routes } = TREES[job]; await run(job, routes.map(r => r.key), routes[2].targets[0].slice(0, -2)).catch(error => { error.message = `${job}: ${error.message}`; throw error; }); } }));
  assert.deepEqual(lab.errors, []); console.log("PASS tree");
} finally { await lab.close(); }
