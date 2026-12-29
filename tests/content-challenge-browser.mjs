// 每週挑戰：從選關視窗進場、每種條件真的生效、中斷續玩、通關記個人最佳，重新整理與匯出匯入後還在。
import { strict as assert } from "node:assert";
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { freshPage, openStageLab } from "./helpers/stage-lab.mjs";

const mobile = process.argv.includes("mobile");
const hook = `
import * as weeklyLab from "../extensions/content/challenge/weekly.js";
Object.assign(window.lab, { Pt, Yo, weekly: weeklyLab, OV, open: () => { progress.openAll = progress.skipStory = progress.openStages = true; progress.gates = false; }, });`;
const lab = await openStageLab({ hook, ...mobile ? { viewport: { width: 390, height: 844 }, mobile: true } : {} }), { page } = lab;
const out = new URL("../test-results/", import.meta.url);
await mkdir(out, { recursive: true });
const shot = name => page.screenshot({ path: fileURLToPath(new URL(`weekly-${name}${mobile ? "-mobile" : ""}.png`, out)) });
const win = () => page.evaluate(() => { const w = lab.world(); w.state = "over"; w.events.onGameOver(true); });
const entry = page.locator("#stg-weekly");
const openWeekly = async () => { await entry.click(); await page.locator("#npc-options button", { hasText: "每週挑戰" }).click(); };
const ready = () => page.waitForFunction(() => lab.world()?.challenge && lab.world().world3d && !lab.world().world3d.loading, null, { timeout: 120000 });
try {
  // 1. 選關視窗 → 說明 → 返回 → 開始挑戰
  const expected = await page.evaluate(() => {
    lab.open(); lab.hero("weekly");
    const c = lab.weekly.challengeOf(lab.weekly.weekOf());
    lab.OV("weekly"); // 遠征隊長的選關
    return { ...c, notes: c.rules.map(id => lab.weekly.RULES[id].text[2]), name: lab.We.find(s => s.id === c.stage).name };
  });
  assert.equal(await entry.innerText(), "挑戰・聖物");
  await shot("stages");
  await openWeekly();
  const text = page.locator("#npc-text");
  for (const word of [...expected.notes, expected.name, "本週還沒通關"]) assert.ok((await text.innerText()).includes(word), word);
  await shot("info");
  await page.locator("#npc-options button", { hasText: "返回" }).click();
  await page.locator("#npc-text", { hasText: "聖物圖鑑" }).waitFor();
  await page.locator("#npc-options button", { hasText: "每週挑戰" }).click();
  await page.locator("#npc-options button", { hasText: "開始挑戰" }).click();
  await ready();
  const battle = await page.evaluate(() => { const w = lab.world(); w.god = true; return { stage: w.stageId, rules: w.challenge?.rules, week: w.challenge?.week, hp: w.difficulty.hp, count: w.difficulty.count }; });
  assert.deepEqual(battle, { stage: expected.stage, rules: expected.rules, week: expected.week, hp: 1, count: 1 });
  await shot("battle");
  // 2. 失敗不記紀錄；通關記下時間
  await page.evaluate(() => { const w = lab.world(); w.time = 500; w.state = "over"; w.events.onGameOver(false); });
  await page.locator("#gameover:not(.hidden) .weekly-result").waitFor();
  assert.match(await page.locator(".weekly-result").innerText(), /未通關/);
  assert.equal(await page.evaluate(() => lab.Pt().weekly ?? null), null);

  // 3. 每種條件：和同一關的一般遠征比較
  await freshPage(page);
  const effects = {};
  for (const rule of ["noHeal", "fragile", "timed", "giant", "fury", "horde", "elites", "swift"]) {
    await freshPage(page);
    effects[rule] = await page.evaluate(async rule => {
      lab.open();
      const { weekly } = lab, now = weekly.weekOf();
      let week = now; while (!weekly.challengeOf(week).rules.includes(rule)) week++;
      const stage = weekly.challengeOf(week).stage, hero = lab.hero("weekly");
      const w = await lab.Zi(lab.st(hero.id), undefined, { ...lab.An, weekly: week }, stage).then(() => lab.world());
      await w.world3d.whenReady();
      w.events.onDrop = () => { w.state = "playing"; };
      const challenge = w.challenge, script = lab.pt[stage], mvp = script.bosses.at(-1).id, mob = script.waves[0].pool[0];
      const at = { x: w.player.x + 500, y: w.player.y };
      const probe = c => {
        w.challenge = c; w.setDifficulty({ ...w.difficulty, weekly: c?.week }); w.challenge = c;
        const boss = w.spawnBoss(mvp, at.x, at.y, false), brain = w.bossBrains.get(boss), small = w.spawnEnemy(mob, 1, false, at);
        const r = { bossHp: boss.maxHp, bossDamage: boss.damage, bossSpeed: boss.speedMult, cadence: brain.cadence, mobSpeed: small.speedMult, hordes: w.hordeEvery, elites: w.eliteEvery };
        w.vanishEnemy(boss); small.removed = true;
        w.god = false; w.pickShieldUntil = 0; w.stats.flee = 0;
        w.time += 2; /* 避開受傷後的短暫保護 */ w.hp = w.stats.maxHp; const full = w.hp; w.hurtPlayer(20, null, true); r.hurt = full - w.hp;
        w.hp = 1; w.healPlayer(10); w.trickleHeal(10); r.heal = w.hp - 1;
        w.hp = w.stats.maxHp; w.god = true;
        return r;
      };
      const plain = probe(null), hard = probe(challenge);
      const ratio = Object.fromEntries(Object.keys(plain).map(k => [k, plain[k] ? hard[k] / plain[k] : 0]));
      const out = { rules: challenge.rules, ratio, want: Object.fromEntries(Object.keys(plain).filter(k => k in challenge).map(k => [k, challenge[k]])), noHeal: challenge.noHeal };
      if (rule === "timed") {
        // 真的把時鐘推到最後首領出場，看期限並等到時間用完。
        const over = new Promise(r => { const old = w.events.onGameOver; w.events.onGameOver = v => { r(v); old(v); }; });
        w.nextBoss = script.bosses.length - 1; w.time = script.bosses.at(-1).t - .1;
        // 這幾秒角色照常打怪，升級選卡、寶箱、掉落都會讓遊戲停下來等玩家選；測試不選就永遠等不到首領，先略過。
        const skip = setInterval(() => { if (w.state === "levelup" || w.state === "reveal") { w.pendingLevelUps = 0; w.state = "playing"; } }, 50);
        while (w.mvpUntil < 0) await new Promise(r => setTimeout(r, 50));
        out.limit = w.mvpUntil - w.time;
        const normal = (script.mvpTime ?? 120) + 120; /* 主王時限一律多給兩分鐘 */ out.normal = normal;
        w.time = w.mvpUntil - .2;
        out.result = await over;
        clearInterval(skip);
      }
      return out;
    }, rule);
    const { ratio, want, noHeal, rules } = effects[rule];
    for (const key of ["bossHp", "bossDamage", "bossSpeed", "cadence", "mobSpeed"]) assert.ok(Math.abs(ratio[key] / want[key] - 1) < .03, `${rules} ${key} ${ratio[key]} ≠ ${want[key]}`);
    for (const key of ["hordes", "elites"]) assert.ok(Math.abs(ratio[key] * want[key] - 1) < .01, `${rules} ${key} ${ratio[key]}`);
    assert.ok(Math.abs(ratio.hurt / want.hurt - 1) < .06, `${rules} hurt ${ratio.hurt}`);
    assert.equal(ratio.heal, noHeal ? 0 : 1, `${rules} heal`);
  }
  assert.equal(effects.timed.result, false, "時間到就失敗");
  if (effects.timed.normal) assert.ok(Math.abs(effects.timed.limit / effects.timed.normal - .6) < .02, `${effects.timed.limit}`);

  // 4. 中斷續玩仍是挑戰；換週才打完也記在開始的那一週；較慢的不覆蓋
  await freshPage(page);
  const resumed = await page.evaluate(async () => {
    lab.open();
    const week = lab.weekly.weekOf() - 1, stage = lab.weekly.challengeOf(week).stage;
    await lab.Zi(lab.st("weekly"), undefined, { ...lab.An, weekly: week }, stage);
    await lab.world().world3d.whenReady();
    const run = JSON.parse(JSON.stringify(lab.world().snapshot()));
    return { week, stage, run };
  });
  await freshPage(page);
  const again = await page.evaluate(async ({ stage, run }) => {
    lab.open(); await lab.Zi(lab.st("weekly"), run, run.difficulty, stage);
    const w = lab.world(); w.god = true; w.time = 654.4; return w.challenge?.week;
  }, resumed);
  assert.equal(again, resumed.week);
  await win();
  await page.locator("#gameover:not(.hidden) .weekly-new").waitFor();
  assert.match(await page.locator(".weekly-result").innerText(), /個人最佳 10:5\d/);
  await page.waitForTimeout(1500);
  await shot("result");
  const best = await page.evaluate(() => lab.Pt().weekly);
  assert.equal(best[resumed.week].clears, 1);
  assert.equal(best[resumed.week].name, "Lab");

  // 一般遠征打同一張圖不算挑戰
  await freshPage(page);
  await page.evaluate(async stage => { lab.open(); await lab.Zi(lab.st("weekly"), undefined, { ...lab.An }, stage); await lab.world().world3d.whenReady(); }, resumed.stage);
  assert.equal(await page.evaluate(() => lab.world().challenge), null);
  await win();
  await page.locator("#gameover:not(.hidden)").waitFor();
  assert.equal(await page.locator(".weekly-result").count(), 0);

  // 5. 重新整理、匯出匯入
  await freshPage(page);
  assert.deepEqual(await page.evaluate(() => lab.Pt().weekly), best);
  // 手機的匯出在選單裡，和電腦共用同一段程式，只在電腦尺寸測
  if (!mobile) {
  const boot = async () => { await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForFunction(() => window.lab && document.querySelector("#sp-play")?.disabled === false); };
  const select = async () => { await page.locator("#sp-play").click(); await page.locator("#charselect:not(.hidden)").waitFor(); };
  await boot(); await select();
  await page.locator("#save-export").click();
  const [file] = await Promise.all([page.waitForEvent("download"), page.locator("#npc-options button.primary, #npc-options a.primary").first().click()]);
  const save = await readFile(await file.path(), "utf8"), bad = JSON.parse(save);
  bad.data["ro-survivors.account.v1"].weekly = { x: 1 };
  await page.evaluate(() => { const s = lab.Pt(); delete s.weekly; lab.Yo(s); });
  await boot();
  assert.equal(await page.evaluate(() => lab.Pt().weekly ?? null), null, "舊存檔沒有這個欄位也能讀");
  await select();
  await page.locator("#save-import-file").setInputFiles({ name: "bad.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(bad)) });
  await page.locator("#npc-text").filter({ hasText: "相容" }).waitFor();
  await page.locator("#npc-options button:first-of-type").click();
  await page.locator("#save-import-file").setInputFiles({ name: "save.json", mimeType: "application/json", buffer: Buffer.from(save) });
  await page.locator("#npc-options .primary").click();
  await page.waitForFunction(() => window.lab?.Pt().weekly);
  assert.deepEqual(await page.evaluate(() => lab.Pt().weekly), best);
  }

  // 6. 組隊選關沒有入口；有本週紀錄時說明會顯示
  await freshPage(page);
  await page.evaluate(() => { lab.open(); lab.EG(lab.st("weekly"), () => {}, { party: true, only: new Set(lab.PARTY_STAGES), canSkip: () => false, onSkip() {} }); });
  assert.equal(await entry.isVisible(), false);
  await page.evaluate(() => { const week = lab.weekly.weekOf(); lab.Yo({ ...lab.Pt(), weekly: { [week]: { time: 601, clears: 2, name: "Lab" } } }); lab.EG(lab.st("weekly"), () => {}, {}); });
  await openWeekly();
  assert.match(await text.innerText(), /個人最佳 10:01 · Lab/);
  assert.deepEqual(lab.errors, []);
  console.log("content-challenge: ok", JSON.stringify(Object.fromEntries(Object.entries(effects).map(([k, v]) => [k, v.limit ? `${v.rules}/${v.limit.toFixed(0)}s of ${v.normal}` : v.rules.join()]))));
} catch (error) { await shot("fail").catch(() => {}); throw error; } finally { await lab.close(); }
