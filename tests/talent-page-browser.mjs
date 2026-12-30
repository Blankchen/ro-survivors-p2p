// 天賦頁：一轉、二轉、進階二轉、三轉各一個職業，電腦、手機直向與橫向都是同一個順序（帶進場的技能→加強→進階設定），
// 打開就看得到主體、按得到、說明不擋；只是打開來看不會動到存檔，加點先看說明、按錯可以復原。
import { strict as assert } from "node:assert";
import { openLab, openMore } from "./helpers/jobs-lab.mjs";
const SIZES = { pc: [{ width: 1280, height: 720 }], phone: [{ width: 390, height: 844 }, true], land: [{ width: 844, height: 390 }, true] }, OLD = /技能星圖|能力星盤|天賦星盤|職業星盤|推薦路線|重置星點|重置招式|重置配點|換回舊|帶著的/;
for (const [size, [viewport, mobile]] of Object.entries(SIZES).filter(([size]) => !process.argv[2] || size === process.argv[2])) {
  const lab = await openLab({ viewport, mobile });
  try {
    const page = await lab.person("talents"); page.setDefaultTimeout(20000);
    const saved = () => page.evaluate(() => { const c = jobsLab.read(); return JSON.stringify([c.talents, c.spec, c.secondarySpec, c.runSkills, c.runOrder, c.starChart, c.thirdJob, c.stats]); });
    for (const stage of ["one", "two", "adv", "third"]) {
      await page.evaluate(async stage => {
        const c = jobsLab.hero("guillotine_cross", { third: stage === "third" ? 0 : false });
        if (stage === "one") Object.assign(c, { job: "swordsman", advancedJob: undefined, promotion: undefined, thirdJob: undefined, talents: { bash: 1 } });
        if (stage === "two") Object.assign(c, { advancedJob: undefined, thirdJob: undefined });
        if (stage === "adv") c.starChart = { v: 1, nodes: ["thief.n1"], main: "sonic_blow", supports: ["multi", "focus"], skills: ["meteor_storm"] }, c.runSkills = ["meteor_storm"];
        if (stage === "third") jobsLab.tree.switchTree(c, true);
        await jobsLab.enter(c);
      }, stage);
      await page.waitForFunction(() => jobsLab.plaza() && document.querySelector("#loading").classList.contains("hidden"));
      const before = await saved();
      await page.evaluate(() => { jobsLab.openCharacter(); document.querySelector('[data-tab="talents"]').click(); });
      const look = async where => {
        await page.waitForTimeout(250);
        const at = await page.evaluate(() => { const y = s => document.querySelector(s)?.getBoundingClientRect(), box = document.querySelector("#cp-tab-talents"), foot = y(".cp-foot").top, body = y("#cp-trees .sk-split") ?? y("#cp-trees .tree-col");
          return { one: y("#cp-opening").top, two: y("#cp-trees .sk-bar").top, three: y("#cp-trees .sk-more")?.top ?? null, body: body.top, foot, text: box.innerText, wide: document.documentElement.scrollWidth <= innerWidth, open: document.querySelectorAll("#cp-trees .sk-more[open]").length,
            small: [...box.querySelectorAll("button")].filter(b => b.offsetParent && !b.closest(".star-board,.tm-map")).map(b => [b.innerText, b.getBoundingClientRect().height]).filter(b => b[1] < 39.5) }; });
        assert.ok(at.one < at.two && at.two < at.body && (at.three === null || at.body < at.three), `${size} ${where} 順序`); assert.ok(at.wide, `${size} ${where} 不可左右捲動`);
        assert.ok(at.body < at.foot - 40, `${size} ${where} 打開就看得到主體：${at.body} / ${at.foot}`); assert.equal(at.open, 0, "進階設定預設收合");
        assert.doesNotMatch(at.text, OLD); assert.deepEqual(at.small, [], `${size} ${where} 按鈕太小`); return at;
      };
      const chips = await page.locator("#cp-opening .opening-chips li").allTextContents(); assert.ok(chips.length >= 3); assert.ok(chips.every(c => /系統推薦|你選的/.test(c)), chips.join());
      const first = await look(stage); if (stage !== "third") assert.match(first.text, /剩餘天賦點數/); else assert.match(first.text, /剩餘星盤點數/);
      await lab.shot(page, `talents-${size}-${stage}`);
      if (stage === "two" || stage === "adv") { await page.locator(".star-tab").click(); await page.evaluate(() => { if (innerHeight <= 500) document.querySelector("#cp-tab-talents").scrollIntoView(); }); assert.match((await look(stage + " 星盤")).text, /剩餘星盤點數/); await openMore(page); await lab.shot(page, `talents-${size}-${stage}-star`); await page.evaluate(() => { document.querySelector("#cp-trees .sk-more").open = false; }); await page.waitForTimeout(80); }
      if (stage === "adv") { assert.match(chips.join(), /你選的/); await page.locator("#cp-opening [data-pick]").click(); await page.locator(".sky-node").first().waitFor(); await page.locator('[data-act="picked"]').click(); assert.equal(await page.locator(".sky-node").count(), 0); }
      if (stage === "third") { await page.locator("#cp-opening [data-pick]").click(); await page.locator("[data-kit-row]").first().waitFor(); await page.locator('.sk-pick [data-do="kit"]').click(); assert.equal(await page.locator("[data-kit-row]").count(), 0); await openMore(page); assert.equal(await page.locator('.sk-more :is([data-do="classic"],[data-do="old"])').count(), 2); }
      assert.equal(await saved(), before, `${size} ${stage} 只是打開來看，存檔一點都不能變`);
      if (stage === "one") {
        // 點一下只看說明；按＋才加，復原退回去。說明不蓋住正在看的天賦。
        const node = page.locator("#cp-trees .talent.can").first(), id = await node.getAttribute("data-t"), rank = () => page.evaluate(id => jobsLab.read().talents[id] ?? 0, id), was = await rank();
        await node.click(); assert.equal(await rank(), was, "先看說明");
        const over = await page.evaluate(id => { const a = document.querySelector(`[data-t="${id}"]`).getBoundingClientRect(), b = document.querySelector(".talent-pop").getBoundingClientRect(); return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; }, id); assert.equal(over, false, "說明不擋");
        await lab.shot(page, `talents-${size}-pop`);
        await page.locator('.talent-pop [data-d="1"]').click(); assert.equal(await rank(), was + 1); await page.keyboard.press("Escape").catch(() => {});
        await page.evaluate(() => document.querySelector("#cp-tree-undo").click()); assert.equal(await rank(), was); assert.equal(await saved(), before); assert.ok(await page.locator("#cp-tree-undo").isDisabled());
        if (!await page.locator("#cp-opening").isVisible()) await page.evaluate(() => { jobsLab.openCharacter(); document.querySelector('[data-tab="talents"]').click(); });
      }
    }
    assert.deepEqual(lab.errors, []); console.log("PASS", size);
  } catch (error) { if (lab.pages[0]) await lab.shot(lab.pages[0], `talents-${size}-failed`); throw error; } finally { await lab.close(); }
}
