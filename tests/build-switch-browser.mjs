// 出發前換配裝、「使用中／有改過還沒存」標示：電腦、窄視窗與手機。
import assert from "node:assert/strict";
import { openStageLab } from "./helpers/stage-lab.mjs";

await Promise.all(Object.entries({ desktop: { width: 1180, height: 800 }, narrow: { width: 390, height: 844 }, phone: { width: 390, height: 844 }, wide: { width: 844, height: 390 } }).map(async ([size, viewport]) => {
  const lab = await openStageLab({ viewport, mobile: ["phone", "wide"].includes(size), hook: `
window.sw={id:null,gone:null,async init(){const c=lab.hero("early",[],{job:"mage",promotion:"wizard",advancedJob:"high_wizard",level:99,jobLevel:70});const w=await import(new URL("extensions/content/tree/wheel.js",document.baseURI));this.w=w;c.thirdJob={id:"warlock",level:70,exp:0,talents:{}};thirdJobs.switchTree(c,true);thirdJobs.setStars(c,w.wheelNodes("warlock","comet",70),"comet");io(c);this.id=c.id;},
 stages(){EG(st(this.id),s=>{this.gone=s},{canSkip:()=>false,onSkip(){},onClose(){}})},
 route(k){const c=st(this.id);thirdJobs.setStars(c,this.w.wheelNodes("warlock",k,70),k);io(c)},
 path(){return thirdJobs.chartState(st(this.id)).path}};` });
  const { page } = lab; page.setDefaultTimeout(15000);
  const shot = async n => (await page.waitForTimeout(500), page.screenshot({ path: `test-results/build-switch-${size}-${n}.png` }));
  try {
    await page.evaluate(() => sw.init()); await page.evaluate(() => sw.stages());
    const build = page.locator("#stg-build"); assert.match(await build.innerText(), /還沒存/); await shot("1-stages");
    const row = await page.locator("#stages .btn-row").evaluate(el => [el.scrollWidth - el.clientWidth, [...el.querySelectorAll("button:not(.hidden)")].every(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; })]); assert.ok(row[0] <= 1 && row[1], JSON.stringify(row));
    await build.click(); await page.locator('[data-save="0"]').click(); await page.locator(".ps-state", { hasText: "使用中" }).waitFor();
    await page.locator("#ps-close").click(); await page.locator("#stages").waitFor(); assert.match(await build.innerText(), /1$/);
    // 換一種流派：標示有改過，存到第二格，再換回第一格
    await page.locator("#stg-close").click(); const first = await page.evaluate(() => sw.path()); await page.evaluate(() => { sw.route("thunder"); sw.stages(); }); assert.match(await build.innerText(), /有改過/); await shot("2-dirty");
    await build.click(); assert.equal(await page.locator(".ps-state.dirty").count(), 1); await shot("3-presets"); await page.locator('[data-save="1"]').click(); await page.locator(".ps-row").nth(1).locator(".ps-state:not(.dirty)").waitFor(); assert.equal(await page.locator(".ps-state").count(), 1);
    await page.locator('[data-load="0"]').click(); await page.locator(".ps-row").nth(0).locator(".ps-state:not(.dirty)").waitFor(); assert.equal(await page.evaluate(() => sw.path()), first);
    await page.locator("#ps-close").click(); assert.match(await build.innerText(), /1$/); await page.locator("#stg-close").click();
  } catch (error) { await shot("failed"); console.log(size, await page.evaluate(() => document.querySelector("#stg-build")?.textContent + "|" + document.querySelector("#ps-list")?.innerText).catch(() => "")); throw error; }
  assert.deepEqual(lab.errors, []); console.log("PASS build switch", size); await lab.close();
}));
