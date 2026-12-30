// 手機與電腦：星盤嵌珠寶（自動嵌、換分支、拿下）、事蹟新選項、四張契約的版面。
//   node tests/wheel-jewels-browser.mjs
import { strict as assert } from "node:assert";
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { openLab, openMore } from "./helpers/jobs-lab.mjs";
import { openStageLab } from "./helpers/stage-lab.mjs";

await mkdir(new URL("../test-results/", import.meta.url), { recursive: true });
const SIZES = Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1180, height: 800 } }), flat = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
async function chart([size, viewport]) {
  const lab = await openLab({ viewport });
  try {
    const page = await lab.person("jewel"); page.setDefaultTimeout(15000);
    await page.evaluate(async () => {
      const { wheelNodes } = await import(new URL("extensions/content/tree/wheel.js", document.baseURI)), c = jobsLab.hero("warlock", { third: 0 });
      jobsLab.tree.switchTree(c, true); jobsLab.tree.setStars(c, wheelNodes("warlock", "comet", 70), "comet"); await jobsLab.enter(c);
      const bag = jobsLab.stash(); bag.materials = { ...bag.materials, star_jewel_bright: 6, star_jewel_focus: 3, star_jewel_stone: 1, star_jewel_void: 2 }; jobsLab.saveStash(bag);
      jobsLab.openCharacter(); document.querySelector('[data-tab="talents"]').click();
    });
    const row = page.locator(".tm-jewel-row"), worn = () => page.evaluate(() => jobsLab.read().thirdJob.tree.jewels ?? {});
    await openMore(page); assert.match(await row.innerText(), /0\/3/); await row.locator('[data-do="jewels"]').last().click();
    await page.locator('[data-do="fit"]').click(); assert.equal(Object.keys(await worn()).length, 3); assert.match(await row.innerText(), /3\/3/); assert.equal(await page.locator(".tm-gem").count(), 3);
    await page.locator(".tm-jewels").scrollIntoViewIfNeeded(); await page.waitForTimeout(300); await lab.shot(page, `jewels-${size}`);
    const on = page.locator(".tm-jewels [data-jewel].on").first(), id = await on.getAttribute("data-jewel"); await on.click(); assert.ok(!Object.values(await worn()).includes(id));
    await page.locator(`.tm-jewels [data-jewel="${id}"]`).first().click(); assert.ok(Object.values(await worn()).includes(id)); assert.ok(await flat(page));
    await page.locator('.tm-map').scrollIntoViewIfNeeded(); await page.waitForTimeout(300); await lab.shot(page, `jewels-${size}-map`);
    assert.deepEqual(lab.errors, []); console.log("PASS chart", size);
  } finally { await lab.close(); }
}
async function run([size, viewport]) {
  const lab = await openStageLab({ viewport, mobile: size === "phone", hook: `
window.pk={async start(){const c=lab.hero("perk",[],{job:"swordsman",promotion:undefined,advancedJob:undefined,level:20,jobLevel:30});const a=wa();a.perks={...a.perks,opener:2,altar:1,supply:2};ad(a);await Zi(st(c.id),undefined,{...An,pace:1},"payon");Es.ticker.stop();W.hurtPlayer=()=>{}},
 run(n){for(let i=0;i<n*60&&W.state==="playing";i++)W.step(1/60)},pact(){return window.cards.offerPact(W)},state(){return{pending:W.pendingLevelUps,state:W.state,max:W.perksMax}},perks(){RG(()=>{})},names(){return Bi.map(p=>p.name)},missing(ids){return ids.filter(id=>!re.icons.get(id)&&!we[id])}};` });
  const { page } = lab, shot = name => page.screenshot({ path: fileURLToPath(new URL(`../test-results/perks-${size}-${name}.png`, import.meta.url)) }), CARD = "#picker:not(.hidden) .pk-slot:not([aria-hidden]) .pk-card";
  try {
    page.setDefaultTimeout(20000);
    const names = await page.evaluate(() => pk.names()); assert.equal(names.at(-1), "Revivir"); assert.ok(names.includes("開場戰場卡") && !names.some(n => /Banish card improvement/.test(n)), names.join());
    // 卡片、契約、風格與核心星的圖示都對得到招式
    const icons = (await Promise.all(["run-cards", "tree/styles", "tree/cores"].map(f => readFile(new URL(`../ro-survivors-frontend-2026-12-02/extensions/content/${f}.js`, import.meta.url), "utf8")))).join().match(/(?<=icon: ")\w+(?=")/g);
    assert.ok(icons.length > 30); assert.deepEqual(await page.evaluate(ids => pk.missing(ids), icons), []);
    await page.evaluate(() => { lab.hide(); pk.perks(); }); await page.locator("#chr-perks").waitFor(); assert.match(await page.locator("#chr-perks").innerText(), /舌燦蓮花/); await page.locator("#chr-perks").screenshot({ path: fileURLToPath(new URL(`../test-results/perks-${size}-list.png`, import.meta.url)) }); assert.ok(await flat(page)); await page.locator("#chr-perks").getByText("靈動護符").scrollIntoViewIfNeeded(); await shot("new"); await page.locator("#chr-close").click();
    await page.evaluate(async () => { window.cards = await import(new URL("extensions/content/run-cards.js", document.baseURI)); await pk.start(); pk.run(6); });
    const now = await page.evaluate(() => pk.state()); assert.ok(now.pending >= 2 && now.max.altar === 1, JSON.stringify(now)); await page.locator(CARD).first().waitFor();
    for (let i = 0; i < 25 && (await page.evaluate(() => pk.state())).pending; i++) { await page.keyboard.press("1"); await page.waitForTimeout(300); }
    await page.evaluate(() => { pk.pact(); pk.run(.3); }); await page.locator(CARD).first().waitFor(); assert.equal(await page.locator(CARD).count(), 4); 
    // 進場動畫會先放大，等每張都停在畫面內
    await page.waitForFunction(css => { const cards = [...document.querySelectorAll(css)]; return cards.length === 4 && cards.every(el => { const b = el.getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth + 1 && b.height > 40; }); }, CARD); await page.waitForTimeout(600); await shot("pact");
    assert.deepEqual(lab.errors ?? [], []); console.log("PASS run", size);
  } catch (error) { await shot("failed"); throw error; } finally { await lab.close(); }
}
const done = await Promise.allSettled(SIZES.flatMap(s => [chart(s), run(s)])); const bad = done.filter(r => r.status === "rejected"); for (const r of bad) console.error(r.reason); if (bad.length) process.exit(1);
