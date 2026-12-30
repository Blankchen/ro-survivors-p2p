// 自動配點、分段開放的星盤頁、三轉星盤版面。
//   node tests/auto-build-browser.mjs
import { strict as assert } from "node:assert";
import { openStageLab } from "./helpers/stage-lab.mjs";

const lab = await openStageLab({ hook: `
Object.assign(progress, { skipStory: true, gates: false, openAll: false });
import { STAGED_SINCE } from "../extensions/content/progress.js";
window.st = st;
window.auto = {
  make(extra = {}) { io({ ...OI("swordsman", false), id: "auto", slot: 0, name: "Auto", job: "swordsman", look: { gender: "m", hair: 1, hairColor: 0, cloth: 0 }, record: II(), createdAt: Math.max(Date.now(), STAGED_SINCE), autoBuild: newAuto(), ...extra }); js(); },
  gain(baseExp, jobExp) { const c = st("auto"); const got = Rw(c, { time: 60, level: 5, kills: 10, bossKills: 0, mvps: [], stage: "prontera", win: false, loot: [], cards: [], eggs: [], baseExp, jobExp, killsBy: {} }); return got.jobLevelsGained; },
  set(change) { const c = st("auto"); Object.assign(c, change); fillBuild(c); io(c); },
  open() { lab.hide(); LG("auto", { onBack() {}, backLabel: "back" }); document.querySelector('[data-tab="talents"]').click(); },
  third() { const c = st("auto"), def = thirdJobs.thirdOptions(c)[0], ok = thirdJobs.changeToThird(c, def, { cap: h => Wi(h), stageName: Th }); if (ok) io(c); return ok; },
  read() { const c = st("auto"), star = starState(c), chart = thirdJobs.treeOn(c) ? thirdJobs.chartState(c) : null; return { level: c.level, job: c.jobLevel, auto: c.autoBuild, talents: Object.values(c.talents).reduce((a, b) => a + b, 0), stat: _r(c.level, c.stats), left: star?.left, spent: star?.spent, main: star?.main, wheel: chart && [chart.spent, chart.left, chart.path] }; },
};` });
try {
  const { page } = lab, read = () => page.evaluate(() => auto.read()), open = () => page.evaluate(() => auto.open()), tab = page.locator(".star-tab");
  // 一轉：升級拿到的點數自動點好，看不到星盤。
  await page.evaluate(() => auto.make());
  assert.ok(await page.evaluate(() => auto.gain(3e5, 3e5)) > 5);
  let now = await read();
  assert.ok(now.job > 5 && now.talents >= now.job - 1, JSON.stringify(now));
  assert.ok(now.stat < 12, `素質剩 ${now.stat}`);
  await open();
  assert.equal(await tab.count(), 0);
  assert.match(await page.locator("#cp-reset-auto").innerText(), /開/);
  // 素質：按住「＋」連續加到點數用完；快按一下只加 1；按住「−」連續減。
  await page.evaluate(() => { auto.make({ level: 99, autoBuild: undefined }); auto.open(); document.querySelector('#charpanel [data-tab="stats"]').click(); });
  const str = () => page.evaluate(() => st("auto").stats.str), prim = d => page.locator(`#cp-prim .prim-btn[data-s="str"][data-d="${d}"]`);
  const base = await str(); await prim(1).click(); await page.waitForTimeout(600); assert.equal(await str(), base + 1);
  const hold = async (d, ms) => { const b = await prim(d).boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.waitForTimeout(ms); await page.mouse.up(); };
  await hold(1, 6000); const top = await str(); assert.ok(top > 60, `${top}`); assert.equal(await prim(1).isDisabled(), true);
  await page.waitForTimeout(400); assert.equal(await str(), top, "放開就停");
  await hold(-1, 1200); const less = await str(); assert.ok(less < top - 3 && less > 1, `${less}`); await page.waitForTimeout(400); assert.equal(await str(), less);
  // 素質門檻：AGI、VIT、DEX、LUK 底下各列三個，達到的亮起來；手機也放得下。
  await page.evaluate(() => { auto.make({ level: 99, autoBuild: undefined }); auto.set({ stats: { str: 60, agi: 30, vit: 60, int: 1, dex: 1, luk: 1 } }); auto.open(); document.querySelector('#charpanel [data-tab="stats"]').click(); });
  assert.equal(await page.locator("#cp-prim .prim-perks span").count(), 12); assert.equal(await page.locator("#cp-prim .prim-perks .on").count(), 3);
  for (const [name, width, height] of [["1440", 1440, 900], ["390", 390, 844]]) {
    await page.setViewportSize({ width, height }); await page.locator(".prim-perks").first().scrollIntoViewIfNeeded(); await page.screenshot({ path: `test-results/stat-perks-${name}.png` });
    assert.ok(await page.evaluate(() => [...document.querySelectorAll("#cp-prim .prim-perks span")].every(s => s.scrollWidth <= s.clientWidth + 1)), name);
  }
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.evaluate(() => { auto.make(); auto.gain(3e5, 3e5); }); await open();
  // 自己退掉一點就不再自動；按一下重新打開，馬上補滿。
  await page.locator("#cp-trees .talent.maxed, #cp-trees .talent.some").last().click({ button: "right" });
  now = await read();
  assert.deepEqual([now.auto.talents, now.auto.stats], [false, true]);
  assert.match(await page.locator("#cp-reset-auto").innerText(), /關/);
  const before = now.talents; await page.locator("#cp-reset-auto").click(); now = await read();
  assert.ok(now.auto.talents && now.talents > before);

  // 二轉：只有星盤，點數已經點好。
  await page.evaluate(() => auto.set({ job: "knight", promotion: "knight", jobLevel: 40, level: 60 }));
  now = await read(); assert.ok(now.spent > 5 && now.left === 0 && now.main, JSON.stringify(now));
  await open(); await tab.click();
  assert.equal(await page.locator("[data-mode]").count(), 0); assert.equal(await page.locator("#cp-opening [data-pick]").count(), 0);
  assert.ok(await page.locator(".star-board").isVisible());
  // 換一條推薦點法，自動仍然開著。
  await page.locator('[data-open="plans"]').click(); await page.locator("[data-plan]").last().click();
  assert.equal((await read()).auto.stars, true);
  await page.locator(".star-node.on:not(.start)").first().click(); await page.locator('[data-act="drop"]').click();
  assert.equal((await read()).auto.stars, false);

  // 進階二轉：多了更換技能與推薦流派。
  await page.evaluate(() => auto.set({ advancedJob: "lord_knight", glastRescued: true, jobLevel: 100, level: 90 }));
  await open(); await tab.click();
  assert.equal(await page.locator('[data-mode="builds"]').count(), 1); assert.equal(await page.locator("#cp-opening [data-pick]").count(), 1);

  // 三轉：星盤已經點好、占滿整個寬度；升級繼續補。
  assert.equal(await page.evaluate(() => auto.third()), true);
  now = await read(); assert.deepEqual(now.wheel.slice(0, 2), [13, 0]);
  await page.evaluate(() => { const c = { autoBuild: { stats: true, talents: true, stars: true } }; auto.set(c); });
  await open(); await page.locator(".tm").waitFor();
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    await page.setViewportSize({ width, height });
    const [own, all] = await page.evaluate(() => [document.querySelector(".tm").getBoundingClientRect().width, document.querySelector("#cp-trees").getBoundingClientRect().width]);
    assert.ok(own > all * .95, `${width}: ${own}/${all}`);
    await page.screenshot({ path: `test-results/wheel-${width}.png` });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  assert.match(await page.locator(".tm-next").innerText(), /再升 \d 級/);
  await page.evaluate(() => { const c = { thirdJob: undefined }; void c; auto.gain(0, 5e7); });
  now = await read(); assert.ok(now.wheel[0] > 13 && now.wheel[1] === 0, JSON.stringify(now));
  assert.deepEqual(lab.errors, []);
  console.log("PASS");
} catch (error) { await lab.page.screenshot({ path: "test-results/auto-failed.png" }).catch(() => {}); throw error; } finally { await lab.close(); }
