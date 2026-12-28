// 深淵、聖物圖鑑與每週獎勵：真瀏覽器從選關入口走到結算，再看存檔。
//   node tests/content-abyss-browser.mjs [mobile]
import { strict as assert } from "node:assert";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { freshPage, openStageLab } from "./helpers/stage-lab.mjs";

const mobile = process.argv.includes("mobile");
const hook = `
import * as abyssLab from "../extensions/content/challenge/abyss.js";
import * as codexLab from "../extensions/content/items/relic-codex.js";
import * as weeklyLab from "../extensions/content/challenge/weekly.js";
Object.assign(window.lab, { Pt, Yo, OV, abyss: abyssLab, codex: codexLab, weekly: weeklyLab, open: () => { progress.openAll = progress.skipStory = progress.openStages = true; } });`;
const lab = await openStageLab({ hook, ...mobile ? { viewport: { width: 390, height: 844 }, mobile: true } : {} }), { page } = lab;
const out = new URL("../test-results/", import.meta.url);
await mkdir(out, { recursive: true });
const shot = async name => { await page.waitForTimeout(700); await page.screenshot({ path: fileURLToPath(new URL(`abyss-${name}${mobile ? "-mobile" : ""}.png`, out)) }); };
const text = page.locator("#npc-text"), entry = page.locator("#stg-weekly"), option = name => page.locator("#npc-options button", { hasText: name });
const fits = async () => assert.ok(await page.evaluate(() => { const b = document.querySelector("#npc-text"); return b.scrollWidth <= b.clientWidth + 1; }), "文字不能超出畫面");
const enter = (diff, stage, run) => page.evaluate(async ({ diff, stage, run }) => {
  lab.open(); await lab.Zi(lab.st("deep"), run, { ...lab.An, ...diff }, stage);
  const w = lab.world(); await w.world3d.whenReady(); w.god = true; w.events.onDrop = () => { w.state = "playing"; };
  return { floor: w.challenge?.abyss, stage: w.stageId, bosses: w.script.bosses, rules: w.challenge?.rules, twin: w.challenge?.twin };
}, { diff, stage, run });
// 主王出場後在時限剩 left 時結束。
const win = left => page.evaluate(async left => {
  const w = lab.world(); w.nextBoss = w.script.bosses.length - 1; w.time = w.script.bosses.at(-1).t - .1;
  while (w.mvpUntil < 0) await new Promise(r => setTimeout(r, 30));
  w.time = w.mvpUntil - w.mvpLimit * left; w.lootUntil = -1; w.state = "over"; w.events.onGameOver(true);
}, left);
try {
  // 1. 還沒打完最後一章：說明看得到，不能開始
  // 場內事件會送戰場卡，沒人選就會停住：進場前先設成自動。
  await page.evaluate(() => { localStorage.setItem("ro-survivors:battle-prefs", JSON.stringify({ keyAuto: 1, autoPick: true, autoChest: true, autoDeity: true })); });
  await page.evaluate(() => { lab.hero("deep", []); lab.OV("deep"); });
  await entry.click();
  await shot("menu"); await fits();
  await option("深淵").click();
  assert.match(await text.innerText(), /第 1 層[\s\S]*才會開放/);
  assert.equal(await option("開始挑戰").count(), 0);
  await option("返回").click();
  // 2. 圖鑑：30 件，每件兩個來源
  await option("聖物圖鑑").click();
  assert.equal(await page.locator(".codex-row").count(), 30);
  assert.match(await text.innerText(), /0／30/);
  await shot("codex"); await fits();

  // 3. 從入口進第 1 層
  await freshPage(page);
  await page.evaluate(() => { lab.open(); lab.hero("deep", lab.We.map(s => s.mvp.id)); lab.OV("deep"); });
  await entry.click(); await option("深淵").click();
  await shot("pick"); await fits();
  await option("開始挑戰").click();
  await page.waitForFunction(() => lab.world()?.challenge?.abyss === 1 && lab.world().world3d && !lab.world().world3d.loading, null, { timeout: 120000 });
  assert.equal(await page.evaluate(() => lab.world().stageId), await page.evaluate(() => lab.abyss.floorOf(1).stage));
  await page.evaluate(() => { lab.world().god = true; });
  await win(.7);
  await page.locator("#gameover:not(.hidden) .weekly-result").waitFor();
  assert.match(await page.locator(".weekly-result").innerText(), /第 1 層[\s\S]*往上 3 層[\s\S]*第 4 層/);
  assert.deepEqual(await page.evaluate(() => lab.Pt().abyss), { best: 1, next: 4, name: "Lab" });

  // 4. 雙王層：兩隻都出場；續玩仍是同一層；突破 5 層送沒收集過的聖物
  await freshPage(page);
  const five = await page.evaluate(() => lab.abyss.floorOf(5));
  const twin = await enter({ abyss: 5 }, five.stage);
  assert.equal(twin.floor, 5); assert.equal(twin.twin, five.twin);
  const both = await page.evaluate(() => { const w = lab.world(); return w.script.bosses.slice(-2).map(({ id }) => { const b = w.spawnBoss(id, w.player.x + 400, w.player.y, false), r = { id, hp: b.maxHp, brain: !!w.bossBrains.get(b) }; w.vanishEnemy(b); return r; }); });
  assert.ok(both.every(b => b.brain && b.hp > 1e6), JSON.stringify(both));
  assert.ok(both[0].hp / both[1].hp > .5 && both[0].hp / both[1].hp < 1.5, JSON.stringify(both));
  const run = await page.evaluate(() => JSON.parse(JSON.stringify(lab.world().snapshot())));
  await freshPage(page);
  const again = await enter(run.difficulty, five.stage, run);
  assert.equal(again.floor, 5); assert.deepEqual(again.bosses, twin.bosses);
  const owned = await page.evaluate(() => lab.codex.collected(lab.Pt()));
  await win(.1);
  await page.locator("#gameover:not(.hidden) .challenge-reward").waitFor();
  assert.equal(await page.locator(".challenge-reward .is-relic").count(), 1);
  await page.waitForTimeout(1200); await page.locator(".challenge-reward").scrollIntoViewIfNeeded(); await shot("reward");
  const after = await page.evaluate(() => ({ abyss: lab.Pt().abyss, relics: lab.codex.collected(lab.Pt()) }));
  assert.equal(after.abyss.best, 5); assert.equal(after.abyss.next, 6);
  assert.ok(after.relics.length > owned.length);

  // 5. 時間到就失敗，不記紀錄
  await freshPage(page);
  const six = await page.evaluate(() => lab.abyss.floorOf(6).stage);
  await enter({ abyss: 6 }, six);
  const lost = await page.evaluate(async () => {
    const w = lab.world(), over = new Promise(r => { const old = w.events.onGameOver; w.events.onGameOver = v => { r(v); old(v); }; });
    w.nextBoss = w.script.bosses.length - 1; w.time = w.script.bosses.at(-1).t - .1;
    while (w.mvpUntil < 0) await new Promise(r => setTimeout(r, 30));
    w.time = w.mvpUntil - .2; return over;
  });
  assert.equal(lost, false);
  assert.match(await page.locator("#gameover:not(.hidden) .weekly-result").innerText(), /未通關/);
  assert.equal((await page.evaluate(() => lab.Pt().abyss)).best, 5);

  // 6. 每週第一次通關送一件聖物＋通貨石，第二次不送
  for (const first of [true, false]) {
    await freshPage(page);
    const week = await page.evaluate(() => { const week = lab.weekly.weekOf(); return { week, stage: lab.weekly.challengeOf(week).stage }; });
    await enter({ weekly: week.week }, week.stage);
    await page.evaluate(() => { const w = lab.world(); w.time = 700; w.state = "over"; w.events.onGameOver(true); });
    await page.locator("#gameover:not(.hidden) .weekly-result").waitFor();
    assert.equal(await page.locator(".challenge-reward .is-relic").count(), first ? 1 : 0);
    if (first) assert.match(await page.locator(".challenge-reward").innerText(), /\+10/);
    assert.equal(await page.evaluate(w => lab.Pt().weekly[w].clears, week.week), first ? 1 : 2);
  }

  // 7. 重新整理後還在；收齊後改送命運石
  await freshPage(page);
  const kept = await page.evaluate(() => { return lab.Pt().abyss; });
  assert.equal(kept.best, 5);
  await page.evaluate(async () => { const { LEGENDS } = await import(new URL("extensions/content/items/legends.js", location.href)); const s = lab.Pt(); s.relics = Object.fromEntries(LEGENDS.map(l => [l.itemId, 1])); lab.Yo(s); });
  const ten = await page.evaluate(() => lab.abyss.floorOf(10).stage);
  await enter({ abyss: 10 }, ten); await win(.4);
  await page.locator("#gameover:not(.hidden) .challenge-reward").waitFor();
  assert.equal(await page.locator(".challenge-reward .is-relic").count(), 0);
  assert.match(await page.locator(".challenge-reward").innerText(), /命運/);
  assert.deepEqual(lab.errors, []);
  console.log("content-abyss: ok", JSON.stringify(both));
} catch (error) { await shot("fail").catch(() => {}); throw error; } finally { await lab.close(); }
