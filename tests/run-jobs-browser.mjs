// 真瀏覽器（手機與電腦）：開場選一轉技能、9 級二轉、17 級三轉、外觀跟著換、重新整理後接著打。加 desktop 只跑電腦，其餘參數是職業與路線。
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";
const CARD = "#picker:not(.hidden) .pk-slot:not([aria-hidden]) .pk-card";
await Promise.all([["guillotine_cross", "blade", { width: 390, height: 844 }], ["warlock", "comet", { width: 390, height: 844 }], ["kagerou", "kunai", { width: 1180, height: 800 }]].map(async ([job, route, viewport]) => {
  const lab = await openLab({ viewport }), free = job !== "kagerou"; // 影狼換回舊星盤，招式照點亮的學；另兩職用天賦星盤，全部在場內挑
  try {
    const page = await lab.person("jobs"); page.setDefaultTimeout(20000);
    await page.evaluate(async ([job, route]) => {
      const { routeNodes } = await import(new URL("extensions/content/tree/chart.js", document.baseURI)), c = jobsLab.hero(job, { third: 0 });
      jobsLab.tree.switchTree(c, true); if (job === "kagerou") jobsLab.tree.setClassic(c, true); if (!jobsLab.tree.setStars(c, job === "kagerou" ? routeNodes(job, route, 70) : ["crit.1", "area.1"], route)) throw Error("route"); await jobsLab.enter(c);
    }, [job, route]);
    await page.waitForFunction(() => jobsLab.plaza() && document.querySelector("#loading").classList.contains("hidden"));
    await page.evaluate(() => jobsLab.launch("jobs-lab", "payon")); await page.locator("#loading").waitFor({ state: "hidden" });
    await page.evaluate(() => { const g = jobsLab.world(); g.hurtPlayer = () => {}; window.worn = 0; const s = g.player.sprite, set = s.setSheets; s.setSheets = function (...a) { window.worn++; return set.apply(this, a); }; });
    const state = () => page.evaluate(() => { const g = jobsLab.world(); return { level: g.level, pending: g.pendingLevelUps, state: g.state, have: g.weapons.map(w => w.id).filter(id => id !== g.basicAttack), lit: g.loadout.lit, worn: window.worn, name: document.querySelector("#hud-name small").textContent, slots: g.slots.length, max: g.maxSkills }; });
    const pick = async (label, key = "1") => { await page.locator(CARD).first().waitFor(); await page.waitForTimeout(900); if (label) await lab.shot(page, `run-jobs-${job}-${label}`); const head = await page.locator("#pk-title").innerText(), n = await page.locator(CARD).count();
      await page.waitForFunction(([sel, w]) => [...document.querySelectorAll(sel)].every(c => { const b = c.getBoundingClientRect(); return b.left >= 0 && b.right <= w; }), [CARD, viewport.width]);
      const before = (await state()).pending; while ((await state()).pending >= before) { await page.keyboard.press(key); await page.waitForTimeout(300); } return [head, n]; };
    let asked = 0; const levels = async to => { while ((await state()).level < to) { await page.evaluate(() => { const g = jobsLab.world(); g.gainExp((g.expNext - g.exp) / g.stats.expMult + .01); }); await page.waitForTimeout(500); const now = await state(); let first = true;
      while ((await state()).pending > 0) {
        await page.locator(CARD).first().waitFor(); await page.waitForTimeout(700);
        const path = await page.evaluate(() => jobsLab.world().snapshot().battleCards?.pathDue === true); // 換卡動畫中畫面還留著上一組，要看遊戲狀態
        if (path) { asked++; await page.waitForFunction(([sel, label]) => document.querySelector(sel)?.innerText.includes(label), [CARD, free ? "愛用流派" : "你的星盤"]); }
        await pick(first && now.level % 4 === 1 ? `lv${now.level}` : path ? "path" : "", path && job === "warlock" ? "2" : "1"); first = false;
      } } };
    const own = (await state()).lit, [head, n] = await pick("start"); assert.match(head, /一轉|忍者/); assert.equal(n, 3); await pick(""); let now = await state(); assert.equal(now.have.length, 2); assert.equal(now.slots, 2); assert.match(now.name, /盜賊|魔法師|忍者/); assert.equal(now.max, free ? 6 : now.max); assert.ok(now.max >= now.lit.length);
    await page.waitForTimeout(1500); await lab.shot(page, `run-jobs-${job}-stage1`);
    if (job !== "kagerou") { await levels(9); await page.waitForTimeout(1800); await lab.shot(page, `run-jobs-${job}-stage2`); }
    // 續玩：身上的招式與外觀接著來
    const kept = await state(); await page.evaluate(() => { window.kept = JSON.parse(JSON.stringify(jobsLab.world().snapshot())); }); await page.evaluate(async () => { await jobsLab.launch("jobs-lab", "payon"); const g = jobsLab.world(); g.hurtPlayer = () => {}; g.restore(window.kept); }); await page.waitForTimeout(900);
    now = await state(); assert.deepEqual([now.have, now.level, now.pending, now.lit], [kept.have, kept.level, 0, kept.lit]); if (free) { assert.deepEqual(new Set(now.lit), new Set(now.have)); assert.ok(kept.have.length >= 3); } if (job !== "kagerou") assert.equal(asked, 1);
    await levels(21); now = await state(); assert.ok(now.lit.every(id => now.have.includes(id)), JSON.stringify(now)); assert.equal(asked, 1); assert.match(now.name, /十字斬首者|咒術士|影狼/); if (free) { assert.ok(now.worn >= 1); assert.equal(now.have.length, 6); const run = await page.evaluate(() => jobsLab.world().snapshot().battleCards.run); assert.ok(run.filter(row => row[1]).length >= 5, JSON.stringify(run)); } await page.waitForTimeout(1500); await lab.shot(page, `run-jobs-${job}-stage3`);
    assert.deepEqual(lab.errors, []); console.log("PASS", job, now.have.join());
  } catch (error) { if (lab.pages[0]) await lab.shot(lab.pages[0], `run-jobs-${job}-failed`); throw error; } finally { await lab.close(); }
}));
