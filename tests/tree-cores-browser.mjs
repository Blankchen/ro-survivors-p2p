// 真瀏覽器：在星盤挑核心星（免費、最多兩顆）、換推薦流派還留著、獨奏只帶一招、進場真的有效。加 desktop 用電腦版寬度。
import { strict as assert } from "node:assert";
import { openLab, openMore } from "./helpers/jobs-lab.mjs";
const phone = !process.argv.includes("desktop"), tag = phone ? "phone" : "desktop", lab = await openLab({ viewport: phone ? { width: 390, height: 844 } : { width: 1180, height: 800 } });
try {
  await Promise.all([["guillotine_cross", "blade"], ["warlock", "comet"]].map(async ([job, key]) => {
    const page = await lab.person(job); page.setDefaultTimeout(15000);
    const talents = async () => { await page.waitForFunction(() => jobsLab.plaza()); await page.evaluate(() => { jobsLab.openCharacter(); document.querySelector('[data-tab="talents"]').click(); }); };
    await page.evaluate(async ([job, key]) => { const { wheelNodes } = await import(new URL("extensions/content/tree/wheel.js", document.baseURI)), c = jobsLab.hero(job, { third: 0 }); jobsLab.tree.switchTree(c, true); jobsLab.tree.setStars(c, wheelNodes(job, key, 70), key); await jobsLab.enter(c); }, [job, key]);
    await talents(); await page.locator("#loading").waitFor({ state: "hidden" });
    const nodes = () => page.evaluate(() => [...jobsLab.tree.chartState(jobsLab.read()).owned].filter(id => id.startsWith("core."))), core = k => page.locator(`.tm-cores [data-core="${k}"]`);
    await lab.shot(page, `cores-${job}-1-page-${tag}`);
    await openMore(page); await page.locator('[data-core-go=""]').click(); assert.equal(await page.locator(".tm-cores article").count(), job === "warlock" ? 10 : 8); assert.match(await page.locator(".tm-trait").innerText(), /職業專屬/); assert.ok(await page.locator(".tm-cores img").evaluateAll(list => list.every(i => i.naturalWidth > 0)));
    await page.waitForTimeout(300); await lab.shot(page, `cores-${job}-2-list-${tag}`);
    await core("still").locator("[data-on]").click(); await core("giant").locator("[data-on]").click(); assert.deepEqual(await nodes(), ["core.still", "core.giant"]);
    assert.ok(await core("glass").locator("[data-on]").isDisabled()); assert.match(await core("glass").innerText(), /最多 2 顆/);
    await lab.shot(page, `cores-${job}-3-two-${tag}`); await page.locator(".tm-frame").evaluate(el => el.scrollIntoView({ block: "center" })); await lab.shot(page, `cores-${job}-4-map-${tag}`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.locator('[data-do="routes"]').click(); await page.locator("[data-route]").nth(1).click(); assert.deepEqual(await nodes(), ["core.still", "core.giant"]); await page.locator('[data-do="routes"]').click(); await page.locator(`[data-route="${key}"]`).click();
    await page.locator('[data-star="core.giant"]').click({ force: true }); assert.ok(await core("giant").evaluate(el => el.classList.contains("first"))); await core("giant").locator("[data-off]").click(); await core("solo").locator("[data-on]").click();
    assert.ok(await core("chaos").locator("[data-on]").isDisabled()); assert.equal(await page.evaluate(() => jobsLab.tree.lit(jobsLab.read()).length), 1);
    await page.reload(); await page.waitForFunction(() => window.jobsLab && !document.querySelector("#sp-play")?.disabled, null, { timeout: 120000 }); assert.deepEqual(await nodes(), ["core.still", "core.solo"]);
    // 實際進場：每顆核心星都放得出招、有傷害、沒有錯誤
    const rows = await page.evaluate(async () => {
      const rows = [], c = jobsLab.read(), base = [...jobsLab.tree.chartState(c).owned].filter(id => id !== "start" && !id.startsWith("core."));
      for (const cores of [[], ["still", "solo"], ["phantom"], ["blood", "giant"], ["thorns", "chaos"], ["glass"], ...(jobsLab.read().thirdJob.id === "warlock" ? [["conduit"], ["trio"]] : [])]) {
        jobsLab.tree.setStars(c, [...base, ...cores.map(k => "core." + k)]);
        const g = await jobsLab.battle(c, 6), hp = g.stats.maxHp; jobsLab.reset(g, jobsLab.tree.lit(c)); const slots = g.slots.length; g.hp = g.stats.maxHp; const area = g.stats.areaMult; jobsLab.run(g, 8);
        rows.push({ cores: cores.join("+"), hp, slots, area: +(g.stats.areaMult / area).toFixed(2), trait: [...g.dmgLog.values()].some(p => p.has("Estallido")), dmg: Math.round([...g.dmgLog.values()].reduce((n, p) => n + [...p.values()].reduce((a, b) => a + b, 0), 0)) });
      }
      return rows;
    });
    console.log(job, JSON.stringify(rows)); const at = k => rows.find(r => r.cores === k);
    assert.ok(rows.every(r => r.dmg > 0)); assert.equal(at("still+solo").slots, 1); assert.equal(at("still+solo").area, 1.4); assert.ok(Math.abs(at("glass").hp / at("").hp - .5) < .02); assert.ok(at("").trait);
  }));
  assert.deepEqual(lab.errors, []); console.log("PASS cores", tag);
} catch (error) { for (const p of lab.pages) await lab.shot(p, `cores-${p.name}-failed-${tag}`); throw error; } finally { await lab.close(); }
