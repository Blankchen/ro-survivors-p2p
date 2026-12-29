// 過關後留下續打：真的打完主王、選留下、一波一波變強、存檔續玩、倒下只少那一波、提早叫主王；--all 會把每一關都跑到第 4 波。
import { strict as assert } from "node:assert";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { openStageLab, freshPage } from "./helpers/stage-lab.mjs";

const all = process.argv.includes("--all"), only = process.argv.find(a => a.startsWith("--stage="))?.slice(8).split(",");
const lab = await openStageLab({ hook: `
Object.assign(window.lab, { Hg, Pt, Yo, beatenOn, Ah, hasWaves, stageOrder });
lab.enter = async (stage, run, extra = {}) => {
  if (!lab.st("waves")) lab.hero("waves"); lab.hide();
  await lab.Zi(lab.st("waves"), run, run ? undefined : { ...lab.An, bank: 1, level: 0, waves: 1, ...extra }, stage);
  const w = lab.world(); await w.world3d.whenReady(); w.app.ticker.stop(); w.god = true; w.events.onDrop = () => { w.state = "playing"; }; return w;
};
lab.run = (secs, stop) => { const w = lab.world(); for (let i = 0; i < secs * 30 && w.state !== "over" && w.state !== "choice" && !stop?.(w); i++) { if (w.state !== "playing") w.state = "playing"; w.pendingLevelUps = 0; w.hp = w.stats.maxHp; w.step(1 / 30); } return w; };
// 時間跳到最後一隻頭目，全部打倒，等到要選留不留。
lab.clear = () => { const w = lab.world();
  for (let guard = 0; guard < 40 && w.closeAt < 0; guard++) {
    if (w.nextBoss < w.script.bosses.length) w.time = Math.max(w.time, w.script.bosses[w.nextBoss].t + (w.hostLag ?? 0) - .05);
    lab.run(1); for (const b of [...w.bosses]) if (!b.dead) { b.hiddenUntil = 0; w.killEnemy(b); } lab.run(.2);
  }
  if (w.closeAt > w.time + .5) w.closeAt = w.time + .5; lab.run(3); return w; };
lab.view = () => { const w = lab.world(); return { state: w.state, n: w.waveNo, level: w.difficulty.level, bosses: w.script.bosses.map(b => b.id), hp: w.mobHp, forms: [w.t3Boss, w.bossForms], loot: w.runLoot.length }; };` }), { page } = lab;
const out = new URL("../test-results/", import.meta.url), shot = name => page.screenshot({ path: fileURLToPath(new URL(`waves-${name}.png`, out)) });
await mkdir(out, { recursive: true });
const stay = () => page.locator("#npc-options button.primary").click(), leave = () => page.locator("#npc-options button:not(.primary)").click();
try {
  if (!all && !only) {
    const start = await page.evaluate(async () => { await lab.enter("clock_tower"); const w = lab.world(); lab.run(1); return { last: w.script.bosses.at(-1).id, twin: w.script.waveTwin, call: document.querySelector("#finish-btn").classList.contains("hidden") }; });
    assert.ok(start.twin && start.call, "第二隻主王先備好；第一次打的關卡沒有提早叫主王");
    const cleared = await page.evaluate(() => { lab.clear(); return { ...lab.view(), dialog: !document.querySelector("#npc-dialog").classList.contains("hidden") }; });
    assert.deepEqual([cleared.state, cleared.n, cleared.dialog], ["choice", 0, true]);
    const text = await page.locator("#npc-dialog").innerText();
    for (const line of ["過關", "第 1 波", "只會失去這一波撿到的東西", "離開"]) assert.ok(text.includes(line), `要寫 ${line}`);
    await shot("stay");
    // 沒選就按 Esc：再問一次，不會卡住。
    await page.keyboard.press("Escape"); await page.waitForTimeout(200);
    assert.ok(await page.locator("#npc-options button.primary").isVisible());
    await stay();
    const seen = [];
    for (let n = 1; n <= 4; n++) {
      const now = await page.evaluate(() => lab.view()); seen.push(now); assert.deepEqual([now.state, now.n], ["playing", n]);
      // 續玩：回到同一波、同樣的頭目。
      if (n === 3) {
        const run = await page.evaluate(() => { lab.run(5); return JSON.parse(JSON.stringify(lab.world().snapshot())); });
        await freshPage(page); const back = await page.evaluate(async run => { await lab.enter("clock_tower", run); return { ...lab.view(), left: lab.world().timeUp - lab.world().time }; }, run);
        assert.deepEqual([back.n, back.bosses, back.forms, back.hp], [3, now.bosses, now.forms, now.hp]); assert.ok(back.left > 60);
      }
      assert.equal(await page.evaluate(() => lab.clear().state), "choice"); if (n < 4) await stay();
    }
    assert.deepEqual(seen.map(v => v.bosses.join()), [start.last, start.last, `${start.twin},${start.last}`, `${start.twin},${start.last}`]);
    assert.deepEqual(seen.map(v => v.forms), [[true, false], [true, true], [true, true], [true, true]]);
    for (let i = 1; i < 4; i++) assert.ok(seen[i].hp > seen[i - 1].hp);
    // 在選擇時存檔，續玩再問一次；留下後在第 5 波倒下，只少那一波的東西。
    await stay();
    const fell = await page.evaluate(async () => {
      const w = lab.world(), before = w.runLoot.length, sword = Number(Object.keys(lab.Ae).find(id => lab.Ae[id].slot === "weapon" && !lab.Ae[id].starter));
      w.collect({ kind: "loot", ref: sword, quality: 1 }); const during = w.runLoot.length;
      w.god = false; w.player.dead = true; w.deathTimer = .1; for (let i = 0; i < 30 && w.state !== "over"; i++) w.step(1 / 30);
      return { before, during };
    });
    const revive = page.locator("#npc-options button:not(.primary)");
    if (await page.locator("#npc-dialog:not(.hidden)").count()) await revive.first().click();
    await page.locator("#gameover:not(.hidden)").waitFor();
    const end = await page.evaluate(() => ({ text: document.querySelector("#gameover").innerText, loot: lab.world().runLoot.length, best: lab.Pt().levels.clock_tower, won: lab.st("waves").stagesCleared?.includes("clock_tower") || lab.st("waves").mvpsDefeated.length > 0 }));
    assert.deepEqual([end.loot, end.best, end.won], [fell.before, 3, true]); assert.ok(fell.during > fell.before);
    assert.match(end.text, /撐過 4 波/); assert.match(end.text, /第 5 波沒打完，這一波撿到的 1 件/);
    await shot("fell");
    // 打贏過的關卡可以提早叫主王，經驗與掉落打折；選離開就結束。
    await freshPage(page);
    const call = await page.evaluate(async () => {
      const w = await lab.enter("clock_tower"); w.time = 270; w.nextBoss = w.script.bosses.findIndex(b => b.t > 270); w.level = 35; w.recomputeStats(); lab.run(.1);
      return { label: document.querySelector("#finish-btn").textContent, main: w.script.bosses.at(-1).id };
    });
    await page.evaluate(() => lab.world().app.ticker.start()); await page.locator("#finish-btn:not(.hidden)").waitFor(); assert.match(await page.locator("#finish-btn").innerText(), /提早叫主王/); await shot("call");
    await page.locator("#finish-btn").click(); await page.evaluate(() => lab.world().app.ticker.stop());
    const called = await page.evaluate(() => { const w = lab.run(8, w => w.bosses.some(b => !b.dead)), boss = w.bosses.find(b => !b.dead), odds = w.cardOdds(boss); w.waves.called = 0; return { id: boss.def.id, share: odds / w.cardOdds(boss) }; });
    assert.equal(called.id, call.main); assert.ok(called.share > .45 && called.share < .56, `折扣 ${called.share}`);
    await page.evaluate(() => lab.clear()); await leave(); await page.evaluate(() => { lab.run(1); });
    await page.locator("#gameover:not(.hidden)").waitFor();
  } else {
    const stages = only ?? await page.evaluate(() => lab.stageMenu.filter(s => !s.season && lab.pt[s.id]?.bosses && !lab.pt[s.id].story && !lab.pt[s.id].arena && !lab.pt[s.id].raidLevels).map(s => s.id));
    for (const stage of stages) {
      await freshPage(page);
      const rows = await page.evaluate(async stage => {
        await lab.enter(stage); const list = [];
        for (let n = 0; n <= 4; n++) {
          if (n) { lab.run(8); lab.world().time = lab.world().script.bosses[0].t + lab.world().hostLag - .05; const w = lab.run(3, w => w.bosses.filter(b => !b.dead).length === w.script.bosses.length); list.at(-1).came = w.bosses.filter(b => !b.dead).length === w.script.bosses.length; lab.run(6); }
          const w = lab.clear(); list.push({ n: w.waveNo, state: w.state, bosses: w.script.bosses.length, mobs: w.enemies.length }); if (w.state !== "choice") break; if (n < 4) { document.querySelector("#npc-options button.primary").click(); }
        }
        return list;
      }, stage);
      console.log(stage, JSON.stringify(rows.map(r => [r.n, r.state, r.bosses, r.came])), lab.errors.length);
      assert.ok(rows.length === 5 && rows.every((r, i) => r.n === i && r.state === "choice" && r.came !== false), `${stage} ${JSON.stringify(rows)}`);
    }
  }
  assert.deepEqual(lab.errors, []);
  console.log("PASS content-waves");
} catch (error) { await shot("failed").catch(() => {}); throw error; } finally { await lab.close(); }
