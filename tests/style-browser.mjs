// 手機：星盤（刺客、巫師）退點、照流派點、切回舊版星盤；卡片頁的流派套卡、標籤篩選、一鍵裝上、MVP 卡限一張。
import { strict as assert } from "node:assert";
import { openLab, openMore } from "./helpers/jobs-lab.mjs";
await Promise.all([["guillotine_cross", "execute", "crit"], ["warlock", "frost", "freeze"]].map(async ([job, route, tag]) => {
  const lab = await openLab({ viewport: { width: 390, height: 844 } });
  try {
    const page = await lab.person("style"); page.setDefaultTimeout(15000);
    const old = await page.evaluate(async job => {
      const { routeNodes } = await import(new URL("extensions/content/tree/chart.js", document.baseURI)), c = jobsLab.hero(job, { third: 0 });
      jobsLab.tree.switchTree(c, true);
      const nodes = [...routeNodes(job, job === "warlock" ? "sphere" : "venom", 70), "core.glass"];
      c.thirdJob.tree = { v: 1, on: true, nodes }; // 改版前的存檔
      await jobsLab.enter(c); return nodes;
    }, job);
    await page.waitForFunction(() => jobsLab.plaza() && document.querySelector("#loading").classList.contains("hidden"));
    const talents = () => page.evaluate(() => { jobsLab.openCharacter(); document.querySelector('[data-tab="talents"]').click(); }), tree = () => page.evaluate(() => jobsLab.read().thirdJob.tree);
    await talents(); await lab.shot(page, `style-${job}-new`);
    assert.equal(await page.locator(".tm-new").count(), 1); assert.match(await page.locator(".tm-bar strong").innerText(), /0\/24/, "第一次打開就照原本的流派點好");
    await openMore(page); assert.equal(await page.locator("[data-core-go='glass']").count(), 1, "核心星照舊");
    await page.locator('[data-do="routes"]').click(); assert.equal(await page.locator(".tm-tags").count(), 4);
    await page.locator(`[data-route="${route}"]`).click();
    let now = await tree(); assert.deepEqual(now.nodes, old, "舊星盤原封不動"); assert.equal(now.style.path, route); assert.equal(now.style.nodes.length, 25);
    await page.waitForTimeout(300); await page.locator(".tm").evaluate(el => el.scrollIntoView()); await lab.shot(page, `style-${job}-chart`);
    await page.locator('[data-zoom="0"]').click(); await page.locator(`[data-star="${tag}.k"]`).click({ force: true }); await page.locator(".tm-map").evaluate(el => el.scrollIntoView()); await lab.shot(page, `style-${job}-all`);
    assert.match(await page.locator(".tm-sheet").innerText(), /退掉・還 1 點/);
    await page.locator(".tm-sheet [data-off]").click(); assert.match(await page.locator(".tm-bar strong").innerText(), /1\/24/);
    await page.locator('[data-do="undo"]').click(); assert.match(await page.locator(".tm-bar strong").innerText(), /0\/24/);
    await openMore(page); await page.locator('[data-do="classic"]').click(); assert.equal((await tree()).classic, true); assert.ok((await page.evaluate(() => jobsLab.tree.lit(jobsLab.read()))).length >= 4);
    await openMore(page); await page.locator('[data-do="classic"]').click(); now = await tree(); assert.equal(now.classic, undefined); assert.equal(now.style.nodes.length, 25); assert.deepEqual(now.nodes, old);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

    // 套卡：卡冊放足夠的卡與兩張 MVP
    await page.evaluate(async tag => {
      const { taggedCards, isMvpCard } = await import(new URL("extensions/content/data/card-tags.js", document.baseURI)), bag = jobsLab.stash(), c = jobsLab.read(), { items, make, usable } = jobsLab.gear;
      for (const slot of ["armor", "garment", "shoes", "head_top", "acc1", "acc2", "shield"]) { const kind = slot.startsWith("acc") ? "acc" : slot, best = Object.values(items).filter(d => d.slot === kind && !d.starter && !d.season && usable(c, d)).sort((a, b) => a.id - b.id)[0]; if (!best) continue; bag.inventory.push({ ...make(best.id, 4), uid: "S" + slot, quality: 4, tier: 3 }); c.equipped[slot] = "S" + slot; }
      bag.cards = {}; const mvp = taggedCards(tag).filter(isMvpCard);
      for (const id of [...taggedCards(tag).filter(id => !isMvpCard(id)), ...mvp]) bag.cards[id] = 1;
      jobsLab.saveStash(bag); const next = jobsLab.read(); next.equipped = c.equipped; jobsLab.save(next); await jobsLab.enter(jobsLab.read());
    }, tag);
    await page.waitForFunction(() => jobsLab.plaza() && document.querySelector("#loading").classList.contains("hidden"));
    await page.evaluate(() => { jobsLab.openCharacter(); document.querySelector('[data-tab="cards"]').click(); });
    const count = () => page.locator("#cp-cards .item-cell").count(), all = await count();
    await page.locator(`#cp-card-styles [data-tag="${tag}"]`).click(); assert.equal(await count(), all); await lab.shot(page, `style-${job}-cards`);
    await page.locator('#cp-card-styles [data-cs="wear"]').click(); await page.locator("#npc-options button.primary").click(); await page.waitForTimeout(400);
    const worn = await page.evaluate(async tag => { const { tagsOf, isMvpCard } = await import(new URL("extensions/content/data/card-tags.js", document.baseURI)), c = jobsLab.read(), ids = c.inventory.filter(i => Object.values(c.equipped).includes(i.uid)).flatMap(i => i.cards).filter(Boolean); return { tagged: new Set(ids.filter(id => tagsOf(id).includes(tag))).size, mvp: ids.filter(isMvpCard).length, fx: jobsLab.stats(c).ext.style, main: c.cardMain }; }, tag);
    assert.ok(worn.tagged >= 6, JSON.stringify(worn)); assert.ok(worn.mvp >= 1); assert.equal(worn.main, tag); assert.ok(Object.keys(worn.fx).length >= 3);
    await page.waitForTimeout(300); await lab.shot(page, `style-${job}-set`); assert.match(await page.locator(".cs-now").innerText(), /6 張效果/);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    // 一鍵群聚：先列出變化，確認後小怪卡的數值真的變高
    await page.evaluate(async () => { const { isSmallCard, taggedCards } = await import(new URL("extensions/content/data/card-tags.js", document.baseURI)), { TAGS } = await import(new URL("extensions/content/tree/styles.js", document.baseURI)), bag = jobsLab.stash(); for (const id of TAGS.flatMap(taggedCards).filter(isSmallCard)) bag.cards[id] ??= 1; jobsLab.saveStash(bag); await jobsLab.enter(jobsLab.read()); });
    await page.waitForFunction(() => jobsLab.plaza() && document.querySelector("#loading").classList.contains("hidden")); await page.evaluate(() => { jobsLab.openCharacter(); document.querySelector('[data-tab="cards"]').click(); });
    await page.locator('#cp-card-styles [data-cs="swarm"]').click(); assert.match(await page.locator("#npc-options").evaluate(el => el.closest("[role=dialog], .ro-window, #npc")?.innerText ?? document.body.innerText), /群聚/); await page.locator("#npc-options button.primary").click(); await page.waitForTimeout(400);
    assert.match(await page.locator(".cs-now").innerText(), /\+80%/); await lab.shot(page, `style-${job}-swarm`); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    // 身上全塞 MVP：讀檔後一張都不少
    const after = await page.evaluate(async () => { const { isMvpCard, taggedCards } = await import(new URL("extensions/content/data/card-tags.js", document.baseURI)), { cards, cardType, items } = jobsLab.gear, c = jobsLab.read(), bag = jobsLab.stash(), own = bag.inventory.filter(i => Object.values(c.equipped).includes(i.uid)), pick = [];
      for (const i of own) { const id = Object.keys(cards).map(Number).find(id => isMvpCard(id) && cards[id].compound === cardType(items[i.itemId].slot)); if (id) { i.cards[0] = id; pick.push(id); } }
      const loose = pick.map(id => bag.cards[id] ?? 0); jobsLab.saveStash(bag); const now = jobsLab.read(), left = now.inventory.filter(i => Object.values(now.equipped).includes(i.uid)).flatMap(i => i.cards).filter(id => id && isMvpCard(id)); return { put: pick.length, left: left.length, back: pick.filter((id, k) => (now.cards[id] ?? 0) > loose[k]).length }; });
    assert.ok(after.put > 2); assert.ok(after.left >= after.put); assert.equal(after.back, 0);
    assert.deepEqual(lab.errors, []); console.log("PASS", job, JSON.stringify(worn));
  } catch (error) { if (lab.pages[0]) await lab.shot(lab.pages[0], `style-${job}-failed`); throw error; } finally { await lab.close(); }
}));
