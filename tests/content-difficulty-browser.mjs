// 出發視窗：不選難度、列出三波的打法與掉落；舊的難度紀錄換成波數、舊的地獄對局照原本打完、手機放得下。
import { strict as assert } from "node:assert";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { LEVELS } from "../ro-survivors-frontend-2026-12-02/extensions/content/items/difficulty.js";
import { openStageLab } from "./helpers/stage-lab.mjs";

const lab = await openStageLab({ hook: `Object.assign(window.lab, { Hg, Pt, Yo, beatenOn, settleLevel, codex, ea });` }), { page } = lab;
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
  // 出發視窗沒有難度可選，列出三波的打法與掉落；紀錄照舊，第一次撐過第 3 波送一件沒收集過的聖物。
  const open = stage => page.evaluate(stage => { lab.hide(); lab.Hg(lab.st("levels"), stage); }, stage);
  const marks = async () => { await open("payon"); return page.locator("#npc-text [data-wave]").evaluateAll(list => list.map(li => li.className)); };
  await page.evaluate(() => lab.hero("levels"));
  assert.deepEqual(await marks(), ["open", "open", "open"]);
  assert.equal(await page.locator("#npc-text [data-level], #npc-text [data-easy]").count(), 0, "沒有難度與簡單模式");
  const win = level => page.evaluate(level => {
    const game = { stageId: "payon", script: {}, difficulty: { level } }, had = lab.codex.missing(lab.Pt()).length;
    lab.settleLevel(game, lab.st("levels"), lab.beatenOn("payon"));
    return [lab.Pt().levels.payon, game.levelReward?.best, had - lab.codex.missing(lab.Pt()).length];
  }, level);
  assert.deepEqual([await win(0), await win(1), await win(2), await win(3), await win(3)], [[0, undefined, 0], [1, 1, 0], [2, 2, 0], [3, 3, 1], [3, undefined, 0]]);
  assert.deepEqual(await marks(), ["done", "done", "done"]);
  const text = await page.locator("#npc-text .diff").innerText();
  for (const line of ["兩隻頭目一起上", "半血後換一套打法", "雙極品", "裝備高 1 階", "還沒有的聖物", "提早叫主王", "只會失去那一波"]) assert.ok(text.includes(line), `視窗要寫 ${line}`);
  await shot("window");
  // 以前的困難、惡夢、地獄紀錄，重新整理後就是第 1、2、3 波。
  await page.evaluate(() => lab.Yo({ ...lab.Pt(), levels: { payon: 2, labyrinth: 3 } }));
  await fresh(); assert.deepEqual(await marks(), ["done", "done", "open"]);
  for (const stage of ["payon", "labyrinth"]) {
    // 舊的地獄對局照原本的倍率打完；新的一場從最弱的開始。
    await open(stage); await page.locator("#npc-options button.primary").click();
    await page.waitForFunction(stage => lab.world()?.stageId === stage, stage);
    const normal = await read(); assert.equal(await page.evaluate(() => lab.world().difficulty.waves), 1); await fresh();
    const old = async run => { await page.evaluate(async ({ stage, run }) => { lab.hide(); await lab.Zi(lab.st("levels"), run, run ? undefined : { ...lab.An, level: 3 }, stage); }, { stage, run }); return read(); };
    const hell = await old();
    assert.deepEqual([normal.level, normal.count, normal.flags], [0, 1, [false, false, false, false]], stage);
    assert.deepEqual([hell.level, hell.count, hell.flags], [3, 1, [true, false, false, false]], stage);
    assert.ok(Math.abs(hell.mob / normal.mob - 1.8) < .01, `${stage} 小怪血量 ${hell.mob / normal.mob}`);
    assert.ok(Math.abs(hell.boss / normal.boss - 1.8 * 1.75 * LEVELS[3].boss.hp) < .1, `${stage} 頭目血量 ${hell.boss / normal.boss}`);
    const run = await page.evaluate(() => JSON.parse(JSON.stringify(lab.world().snapshot())));
    await fresh();
    assert.deepEqual((await old(run)).flags, [true, false, false, false], `${stage} 續玩`);
    assert.deepEqual(await page.evaluate(() => [lab.world().waves, lab.world().waveNo]), [null, 0], "舊對局沒有波次");
    await fresh();
  }
  // 以前沒有分級的舊對局照原本的倍率。
  await page.evaluate(async () => { lab.hero("levels"); lab.hide(); await lab.Zi(lab.st("levels"), undefined, { ...lab.An, hp: 2, revenge: 1 }, "labyrinth"); });
  assert.deepEqual([(await read()).flags, await page.evaluate(() => lab.world().difficulty.hp)], [[false, true, false, false], 2]);
  await fresh();
  await page.evaluate(() => { lab.hide(); lab.Hg(lab.st("levels"), "labyrinth"); });
  for (const [name, width, height] of [["phone", 390, 844], ["narrow", 320, 640]]) {
    await page.setViewportSize({ width, height }); await page.waitForTimeout(250); await shot(name);
    assert.ok(await page.evaluate(() => { const box = document.querySelector("#npc-text .diff"); return box.scrollWidth <= box.clientWidth + 1; }), `${name} 不左右捲動`);
    const go = await page.locator("#npc-options button.primary").boundingBox(); assert.ok(go && go.y + go.height <= height, `${name} 出發鈕看得到`);
  }
  await page.evaluate(() => lab.Hg(lab.st("levels"), "xmas"));
  assert.equal(await page.locator("#npc-text [data-level], #npc-text [data-wave]").count(), 0, "節慶關卡照原本一場打完");
  assert.deepEqual(lab.errors, []);
  console.log("PASS content-difficulty");
} catch (error) { await shot("failed").catch(() => {}); throw error; } finally { await lab.close(); }
