// 真瀏覽器（手機與電腦）：小強化與普通寶箱自動、大寶箱與戰場卡才停下來；一轉職業也有戰場卡；舊的「自動」設定不沿用。
//   node tests/key-choices-browser.mjs
import { strict as assert } from "node:assert";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { openStageLab } from "./helpers/stage-lab.mjs";

await mkdir(new URL("../test-results/", import.meta.url), { recursive: true });
const CARD = "#picker:not(.hidden) .pk-slot:not([aria-hidden]) .pk-card";
await Promise.all(Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1180, height: 800 } }).map(async ([size, viewport]) => {
  const lab = await openStageLab({ viewport, hook: `
window.key={async start(){const c=lab.hero("early",[],{job:"swordsman",promotion:undefined,advancedJob:undefined,level:20,jobLevel:30});await Zi(st(c.id),undefined,{...An,pace:1},"payon");Es.ticker.stop();W.hurtPlayer=()=>{};return this.state()},
 state(){const g=W;return{level:g.level,pending:g.pendingLevelUps,state:g.state,slots:g.slots.length+(g.snapshot().battleCards?.locked?.length??0),max:g.maxSkills,cards:g.snapshot().battleCards?.ranks??{},chests:g.chestsOpened,items:[...g.runItems.slots].filter(([k])=>k!=="skill").reduce((n,[,v])=>n+v.vals.length,0),auto:[g.autoPick,g.autoChest,g.autoDeity]}},
 levels(n){for(let i=0;i<n;i++)W.gainExp((W.expNext-W.exp)/W.stats.expMult+.01)},
 run(n){for(let i=0;i<n*60&&W.state==="playing";i++){W.zeny=0;W.step(1/60)}},
 chest(){W.zeny=1e6;W.tryOpenChest({dead:false})}};` });
  const { page } = lab, state = () => page.evaluate(() => window.key.state()), shot = name => page.screenshot({ path: fileURLToPath(new URL(`../test-results/key-choices-${size}-${name}.png`, import.meta.url)) });
  // 選擇畫面剛出現時不收按鍵，按到收起為止。
  const pick = async () => { const was = await state(); for (let i = 0; i < 15; i++) { await page.keyboard.press("1"); await page.waitForTimeout(300); const now = await state(); if (now.state !== was.state || now.pending !== was.pending) return; } throw Error("選不下去"); };
  const settle = () => page.evaluate(() => new Promise(r => setTimeout(r, 60)));
  try {
    page.setDefaultTimeout(20000);
    await page.evaluate(() => localStorage.setItem("ro-survivors:battle-prefs", JSON.stringify({ autoPick: true, autoChest: true, autoDeity: true })));
    let now = await page.evaluate(() => window.key.start());
    assert.deepEqual(now.auto, [false, false, false], "改版前記住的自動不沿用");
    assert.ok(now.slots >= 3, "一轉也帶滿"); // 只有戰場卡那幾級會停
    for (let i = 0; i < 90 && (now = await state()).level < 19; i++) {
      if (now.state === "playing" && !now.pending) await page.evaluate(() => { window.key.levels(1); window.key.run(2); });
      else if (now.state === "playing") await page.evaluate(() => window.key.run(2));
      await settle();
      if ((await state()).state === "levelup") {
        await page.locator(CARD).first().waitFor();
        if (await page.locator("#pk-sub").innerText().then(t => /戰場卡|新招/.test(t)) && !globalThis[size]) { globalThis[size] = 1; await page.waitForTimeout(900); await shot("card"); assert.equal(await page.locator(CARD).count(), 3); }
        await pick();
      }
    }
    const picks = Object.keys(now.cards).length;
    assert.ok(picks >= 1 && picks <= 4, JSON.stringify(now)); // 7 次裡有 3～4 次學新招
    // 四個普通寶箱自動開，第五個停下來選，一次抵四個。
    for (let i = 1; i <= 4; i++) { await page.evaluate(() => window.key.chest()); await settle(); now = await state(); assert.deepEqual([now.state, now.chests, now.items], ["playing", i, i]); }
    await page.evaluate(() => window.key.chest()); await page.locator(CARD).first().waitFor(); await page.waitForTimeout(900);
    assert.match(await page.locator("#pk-title").innerText(), /大寶箱/); await shot("chest");
    await pick(); now = await state(); assert.deepEqual([now.state, now.items], ["playing", 8]);
    // 神祇由玩家選。
    await page.evaluate(() => { window.key.levels(3); window.key.run(3); }); await settle();
    for (let i = 0; i < 12 && !/神祇/.test(await page.locator("#pk-title").innerText().catch(() => "")); i++) { if ((await state()).state === "levelup") await pick(); await page.waitForTimeout(300); await page.evaluate(() => window.key.run(2)); }
    await page.locator(CARD).first().waitFor(); await page.waitForTimeout(900); assert.match(await page.locator("#pk-title").innerText(), /神祇/); await shot("deity");
    assert.deepEqual(lab.errors, []); console.log("PASS", size, JSON.stringify(now));
  } catch (error) { await shot("failed").catch(() => {}); throw error; } finally { await lab.close(); }
}));
