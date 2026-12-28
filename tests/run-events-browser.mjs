// 真瀏覽器（手機與電腦）：場內事件提示列、祭壇跳契約、流星雨、續玩接著算、全身 MVP 卡。
//   node tests/run-events-browser.mjs
import { strict as assert } from "node:assert";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { openStageLab } from "./helpers/stage-lab.mjs";

await mkdir(new URL("../test-results/", import.meta.url), { recursive: true });
const CARD = "#picker:not(.hidden) .pk-slot:not([aria-hidden]) .pk-card";
await Promise.all(Object.entries({ narrow: { width: 390, height: 844 }, phone: { width: 390, height: 844 }, desktop: { width: 1180, height: 800 } }).map(async ([size, viewport]) => {
  const lab = await openStageLab({ viewport, mobile: size === "phone", hook: `
window.ev={async start(auto){const c=lab.hero("early",[],{job:"swordsman",promotion:undefined,advancedJob:undefined,level:20,jobLevel:30});await Zi(st(c.id),undefined,{...An,pace:1},"payon");Es.ticker.stop();W.autoPick=auto===true;W.hurtPlayer=()=>{};W.recomputeStats();return this.quiet()},
 quiet(){const g=W;this.run(.2);eventState(g).next=1e9;return eventState(g).omen},
 run(n){for(let i=0;i<n*60&&W.state==="playing";i++)W.step(1/60)},
 begin(k){return window.evMod.startEvent(W,k)},
 tick(){Es.ticker.start();setTimeout(()=>Es.ticker.stop(),400)},
 go(i=0){const p=eventPoints(W)[i];W.player.x=p.x;W.player.y=p.y},
 pacts(){return Object.keys(W.snapshot().battleCards?.ranks??{}).filter(k=>k.startsWith("pact/"))},
 pref(v){writeBattlePrefs({autoPact:v},undefined,Ue.length)},
 state(){const s=eventState(W);return{now:s.now?.kind??null,rage:s.rage,done:s.done,omen:s.omen,state:W.state,pending:W.pendingLevelUps,hp:W.hp,points:eventPoints(W).length}},
 resume(){const kept=JSON.parse(JSON.stringify(W.snapshot()));W.restore(kept);return kept.runEvents}};` });
  const { page } = lab, state = () => page.evaluate(() => window.ev.state()), shot = name => page.screenshot({ path: fileURLToPath(new URL(`../test-results/run-events-${size}-${name}.png`, import.meta.url)) }), settle = () => page.evaluate(() => { window.ev.tick(); return new Promise(r => setTimeout(r, 700)); });
  try {
    page.setDefaultTimeout(20000);
    await page.evaluate(async () => { window.evMod = await import(new URL("extensions/content/run-events.js", document.baseURI)); await window.ev.start(true); }); // 自動選卡開著，契約也要停下來
    const bar = page.locator("#run-event"); assert.ok(await bar.isHidden());

    assert.equal(await page.evaluate(() => window.ev.begin("altar")), true); await page.evaluate(() => { window.ev.run(.5); }); for (let i = 0; i < 8 && !await bar.isVisible(); i++) await settle(); assert.ok(await bar.isVisible()); await shot("1-altar"); assert.match(await bar.innerText(), /古老祭壇/); const box = await bar.boundingBox(); assert.ok(box.x >= 0 && box.x + box.width <= viewport.width);
    // 不蓋到其他常駐資訊
    for (const id of ["#timer-box", "#minimap", "#basic-info"]) { const b = await page.locator(id).boundingBox(); if (b) assert.ok(b.x + b.width <= box.x || box.x + box.width <= b.x || b.y + b.height <= box.y + 1 || box.y + box.height <= b.y + 1, `${size} 提示列蓋到 ${id} ${JSON.stringify([b, box])}`); }
    await page.evaluate(() => { window.ev.go(); window.ev.run(1.3); }); await page.locator(CARD).first().waitFor();
    assert.equal(await page.locator(CARD).count(), 3); const names = await page.locator("#picker .pk-name").allInnerTexts(); assert.ok(names.includes("離開祭壇"), names.join()); await page.waitForTimeout(900); await shot("2-pact");
    for (const card of await page.locator(CARD).all()) { const b = await card.boundingBox(); assert.ok(b.x >= 0 && b.x + b.width <= viewport.width); }
    for (let i = 0; i < 15 && (await state()).pending; i++) { await page.keyboard.press("1"); await page.waitForTimeout(300); } let now = await state(); assert.deepEqual([now.pending, now.done, now.now], [0, 1, null]);

    // 錯過一件：魔氣留在提示列；續玩後接著算
    await page.evaluate(() => { window.ev.begin("shards"); }); await settle(); assert.equal((await state()).points, 4); for (let i = 0; i < 60 && (await state()).now; i++) { await page.evaluate(() => window.ev.run(1)); if ((await state()).state !== "playing") await settle(); }
    now = await state(); assert.equal(now.rage, now.omen === "restless" ? 2 : 1); await settle(); await page.waitForFunction(() => /魔氣/.test(document.querySelector("#run-event").innerText)); await shot("3-miasma");
    const kept = await page.evaluate(() => window.ev.resume()); assert.equal(kept.rage, now.rage); assert.deepEqual([(await state()).rage, (await state()).omen], [now.rage, now.omen]);

    await page.evaluate(async () => { await window.ev.start(false); window.ev.begin("storm"); window.ev.run(2.4); }); await settle(); await shot("4-storm"); assert.match(await bar.innerText(), /流星雨/);
    // 中間的大字只寫事件名稱，不和提示列疊在一起
    const words = page.locator("#announce"); assert.equal((await words.textContent()).trim(), "流星雨"); { const [a, b] = [await words.boundingBox(), await bar.boundingBox()]; assert.ok(a.y >= b.y + b.height, `${size} 大字蓋到提示列 ${JSON.stringify([a, b])}`); }
    // 設定成自動選契約：離開回血、或挑代價小的，都不停下來
    for (const mode of [1, 2]) {
      await page.evaluate(async mode => { window.ev.pref(mode); await window.ev.start(false); window.ev.begin("altar"); window.ev.run(.2); window.ev.go(); window.ev.run(1.3); }, mode); await page.waitForFunction(() => window.ev.state().pending === 0 && window.ev.state().state === "playing");
      assert.equal(await page.locator(CARD).count(), 0); const pacts = await page.evaluate(() => window.ev.pacts()); assert.equal(pacts.length, mode - 1, JSON.stringify(pacts)); assert.equal((await state()).done, 1);
    }
    await page.evaluate(() => window.ev.pref(0));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.deepEqual(lab.errors ?? [], []); console.log("PASS", size, JSON.stringify(now));
  } catch (error) { await shot("failed").catch(() => {}); throw error; } finally { await lab.close(); }
}));
