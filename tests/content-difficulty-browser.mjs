// 進場難度四級：從視窗選地獄進場、怪物與頭目照表變強、續玩維持同級、節慶只有簡單與普通、手機放得下。
import { strict as assert } from "node:assert";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { LEVELS } from "../ro-survivors-frontend-2026-12-02/extensions/content/items/difficulty.js";
import { openStageLab } from "./helpers/stage-lab.mjs";

const lab = await openStageLab({ hook: `Object.assign(window.lab, { Hg, Pt, Yo, beatenOn, openOn, settleLevel, codex, ea });` }), { page } = lab;
const out = new URL("../test-results/", import.meta.url), shot = name => page.screenshot({ path: fileURLToPath(new URL(`difficulty-${name}.png`, out)) });
await mkdir(out, { recursive: true });
const fresh = async () => { await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForFunction(() => window.lab && document.querySelector("#sp-play")?.disabled === false); };
const read = () => page.evaluate(async () => {
  const w = lab.world(); await w.world3d.whenReady(); w.god = true;
  const at = { x: w.player.x + 160, y: w.player.y };
  // 小怪血量從開場就隨時間成長，兩場載入快慢不同會讓倍率飄；固定在第 200 秒量，生完再把時鐘撥回去。
  const time = w.time; w.time += 200 - w.waveTime;
  const mob = w.spawnEnemy(w.script.waves[0].pool[0], w.mobHp, false, at), boss = w.spawnEnemy(w.script.bosses.at(-1).id, w.mobHp, false, at);
  w.time = time;
  return { level: w.difficulty.level, count: w.difficulty.count, flags: [w.t3Boss, w.t3Revenge, w.t3Totem, w.t3Caster], mob: mob.maxHp, hit: mob.damage, boss: boss.maxHp, bossHit: boss.damage };
});
try {
  // 逐級解鎖：沒打贏過只有普通；打贏一級開一級；第一次打贏地獄送一件沒收集過的聖物。
  const buttons = async () => { await page.evaluate(() => { lab.hide(); lab.Hg(lab.st("levels"), "payon"); }); return page.locator("#npc-text [data-level]").evaluateAll(list => list.map(b => [b.textContent, b.disabled])); };
  await page.evaluate(() => lab.hero("levels"));
  assert.deepEqual((await buttons()).slice(1), [["普通", false], ["🔒 困難", true], ["🔒 惡夢", true], ["🔒 地獄", true]]);
  const win = (level, easy = 0) => page.evaluate(({ level, easy }) => {
    const game = { stageId: "payon", script: {}, difficulty: { level, easy } }, had = lab.codex.missing(lab.Pt()).length;
    lab.settleLevel(game, lab.st("levels"), lab.beatenOn("payon"));
    return { best: lab.Pt().levels.payon, opened: game.levelReward?.opened, relics: game.levelReward?.relics.length, found: had - lab.codex.missing(lab.Pt()).length };
  }, { level, easy });
  assert.equal((await win(0, 1)).best, -1); assert.equal((await buttons())[2][1], true, "簡單打贏不開困難");
  assert.deepEqual([await win(0), await win(1), await win(2)].map(row => [row.best, row.opened, row.found]), [[0, 1, 0], [1, 2, 0], [2, 3, 0]]);
  await page.locator('#npc-text [data-level="0"]').waitFor(); await buttons(); await page.locator('#npc-text [data-level="3"]').click();
  const text = await page.locator("#npc-text .diff").innerText();
  for (const line of ["兩隻頭目一起上", "半血後換一套打法", "雙極品", "裝備高 1 階", "還沒有的聖物"]) assert.ok(text.includes(line), `視窗要寫 ${line}`);
  await shot("hell");
  const first = await win(3), again = await win(3);
  assert.deepEqual([first.best, first.relics, first.found, again.relics, again.found], [3, 1, 1, undefined, 0]);
  assert.deepEqual((await buttons()).slice(1).map(row => row[0]), ["✓ 普通", "✓ 困難", "✓ 惡夢", "✓ 地獄"]);
  await page.evaluate(() => lab.Yo({ ...lab.Pt(), levels: { payon: 3, labyrinth: 3 } }));
  await fresh();
  assert.equal(await page.evaluate(() => lab.openOn("payon")), 3, "重新整理後還在");
  const enter = async (stage, level) => {
    await page.evaluate(stage => { lab.hero("levels"); lab.hide(); lab.Hg(lab.st("levels"), stage); }, stage);
    await page.locator(`#npc-text [data-level="${level}"]`).click();
    await page.locator("#npc-options button.primary").click();
    await page.waitForFunction(stage => lab.world()?.stageId === stage, stage);
    return read();
  };
  for (const stage of ["payon", "labyrinth"]) {
    const normal = await enter(stage, 0); await fresh();
    const hell = await enter(stage, 3);
    assert.deepEqual([normal.level, normal.count, normal.flags], [0, 1, [false, false, false, false]], stage);
    assert.deepEqual([hell.level, hell.count, hell.flags], [3, 1, [true, false, false, false]], stage);
    assert.ok(Math.abs(hell.mob / normal.mob - 1.8) < .01, `${stage} 小怪血量 ${hell.mob / normal.mob}`);
    assert.ok(Math.abs(hell.hit - normal.hit * 2.2) <= 1.7, `${stage} 小怪傷害 ${hell.hit / normal.hit}`);
    assert.ok(Math.abs(hell.boss / normal.boss - 1.8 * 1.75 * LEVELS[3].boss.hp) < .1, `${stage} 頭目血量 ${hell.boss / normal.boss}`);
    assert.ok(hell.bossHit > normal.bossHit * 3, `${stage} 頭目傷害`);
    // 續玩：同一級，下次開視窗也記得地獄。
    const run = await page.evaluate(() => JSON.parse(JSON.stringify(lab.world().snapshot())));
    await fresh();
    await page.evaluate(async ({ stage, run }) => { lab.hide(); await lab.Zi(lab.st("levels"), run, undefined, stage); }, { stage, run });
    assert.deepEqual((await read()).flags, [true, false, false, false], `${stage} 續玩`);
    await fresh();
  }
  // 以前沒有分級的舊對局照原本的倍率。
  await page.evaluate(async () => { lab.hero("levels"); lab.hide(); await lab.Zi(lab.st("levels"), undefined, { ...lab.An, hp: 2, revenge: 1 }, "labyrinth"); });
  assert.deepEqual([(await read()).flags, await page.evaluate(() => lab.world().difficulty.hp)], [[false, true, false, false], 2]);
  await fresh();
  await page.evaluate(() => { lab.hide(); lab.Hg(lab.st("levels"), "labyrinth"); });
  assert.equal(await page.locator("#npc-text .diff-levels .active").innerText(), "✓ 地獄", "記得上次選的等級");
  for (const [name, width, height] of [["phone", 390, 844], ["narrow", 320, 640]]) {
    await page.setViewportSize({ width, height }); await page.waitForTimeout(250); await shot(name);
    assert.ok(await page.evaluate(() => { const box = document.querySelector("#npc-text .diff"); return box.scrollWidth <= box.clientWidth + 1; }), `${name} 不左右捲動`);
    const go = await page.locator("#npc-options button.primary").boundingBox(); assert.ok(go && go.y + go.height <= height, `${name} 出發鈕看得到`);
  }
  await page.evaluate(() => lab.Hg(lab.st("levels"), "xmas"));
  assert.deepEqual(await page.locator("#npc-text [data-level]").allTextContents(), ["簡單", "普通"]);
  assert.deepEqual(lab.errors, []);
  console.log("PASS content-difficulty");
} catch (error) { await shot("failed").catch(() => {}); throw error; } finally { await lab.close(); }
