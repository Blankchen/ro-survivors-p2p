// 手機與電腦：事蹟新選項、四張契約的版面。
//   node tests/perks-browser.mjs
import { strict as assert } from "node:assert";
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { openStageLab } from "./helpers/stage-lab.mjs";

await mkdir(new URL("../test-results/", import.meta.url), { recursive: true });
const SIZES = Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1180, height: 800 } }), flat = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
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
const done = await Promise.allSettled(SIZES.map(run)); const bad = done.filter(r => r.status === "rejected"); for (const r of bad) console.error(r.reason); if (bad.length) process.exit(1);
