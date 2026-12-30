// 真瀏覽器（手機與電腦）：燈籠節結束後，主持人只在還有扭蛋、碎片或香時出現，只能開扭蛋和製作；聖誕老人不受影響。
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";

const patch = source => source + `
window.lantern = { give(materials) { const s = Pt(); s.materials = materials; Yo(s); }, stock: () => Pt().materials, santa: () => xmasPanel("jobs-lab"), 
  // 只有燈籠節才有的怪，不可以是任何成就要殺的唯一對象
  stuck: () => { const only = new Map(Object.entries(pt).map(([id, s]) => [id, [...s.bosses.map(b => b.id), ...s.waves.flatMap(w => w.pool), s.rare?.id, s.rareMob?.id]])), gone = only.get("louyang"); only.delete("louyang"); const alive = new Set([...only].flatMap(x => x[1]));
    return Object.values(_a).filter(c => c.kills?.some(id => gone.includes(id)) && !c.kills.some(id => alive.has(id))).map(c => c.id); },
  pets: () => bi.filter(p => p.id !== "maya").length };`;
for (const [size, viewport] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1180, height: 800 } })) {
  const lab = await openLab({ viewport, mobile: size === "phone", patch });
  try {
    const page = await lab.person(size); page.setDefaultTimeout(20000);
    const enter = async materials => {
      await page.evaluate(async materials => { lantern.give(materials); const c = jobsLab.hero("rune_knight", { third: 0 }); await jobsLab.enter(c); }, materials);
      await page.waitForFunction(() => jobsLab.plaza() && document.querySelector("#loading").classList.contains("hidden"));
      return page.evaluate(() => jobsLab.lobby().npcs.map(n => n.id));
    };
    let ids = await enter({ 22682: 19, 6481: 9, 11723: 4 }); assert.ok(!ids.includes("festival"), "湊不滿一顆就不出現"); assert.ok(ids.includes("xmas"));
    const info = await page.evaluate(() => ({ stuck: lantern.stuck(), pets: lantern.pets() })); console.log(size, JSON.stringify(info));
    assert.deepEqual(info.stuck, []); assert.ok(info.pets >= 24, "收集 24 種寵物還做得到");

    ids = await enter({ 25761: 2, 22682: 45, 6481: 9, 7555: 3 }); assert.ok(ids.includes("festival"));
    await page.evaluate(() => jobsLab.lobby().npcs.find(n => n.id === "festival").onTalk());
    await page.locator("#festival:not(.hidden)").waitFor(); await page.locator('#fe-gacha [data-open="0"]').first().waitFor();
    assert.ok(await page.locator("#festival-play").isHidden()); assert.ok(await page.locator("#festival-inc").isHidden());
    assert.match(await page.locator("#festival .fe-head").innerText(), /燈籠節已結束/); await page.waitForTimeout(400); await lab.shot(page, `lantern-end-${size}-1-capsules`);
    await page.locator('#festival .tab-btn[data-fe="inc"]').click(); const make = page.locator("#fe-inc [data-craft]");
    await page.locator("#fe-inc .gc-ball").first().waitFor(); await page.waitForTimeout(300); await lab.shot(page, `lantern-end-${size}-2-craft`);
    assert.equal(await page.locator("#fe-inc .gc-ball").count(), 4); assert.equal(await page.locator("#fe-inc input").count(), 0);
    for (const b of await make.all()) { const r = await b.boundingBox(); assert.ok(r.x >= 0 && r.x + r.width <= viewport.width, JSON.stringify(r)); }
    await page.locator('#fe-inc [data-craft="0"]').nth(1).click(); await page.waitForFunction(() => lantern.stock()[22682] === 5);
    await page.locator('#fe-inc [data-craft="-1"]').nth(1).click(); await page.waitForFunction(() => !lantern.stock()[7555]);
    const stock = await page.evaluate(() => lantern.stock()); assert.deepEqual([stock[25761], stock[25759], stock[6481]], [4, 3, 9]); await lab.shot(page, `lantern-end-${size}-3-made`);
    await page.locator('#festival .tab-btn[data-fe="gacha"]').click(); assert.equal(await page.locator('#fe-gacha [data-open="0"]:enabled').count() > 0, true);
    await page.locator('#fe-gacha [data-open="2"]').first().click(); await page.waitForFunction(() => lantern.stock()[25759] === 2);
    await page.waitForTimeout(4500); await page.locator("#fe-reveal").evaluate(e => e.click()); await page.waitForTimeout(300); await page.locator("#festival-close").evaluate(e => e.click());

    // 同一個面板換聖誕老人開：可以出發、可以掛許願襪
    await page.evaluate(() => lantern.santa()); await page.locator("#festival:not(.hidden) .festival-window.xmas").waitFor();
    assert.ok(await page.locator("#festival-play").isVisible()); assert.doesNotMatch(await page.locator("#festival .fe-head").innerText(), /燈籠節/);
    await page.locator('#festival .tab-btn[data-fe="inc"]').click(); await page.waitForTimeout(300); assert.match(await page.locator("#fe-inc").innerText(), /許願襪/); await lab.shot(page, `lantern-end-${size}-4-santa`);
    assert.deepEqual(lab.errors, []);
  } finally { await lab.close(); }
}
console.log("PASS 燈籠節收尾");
