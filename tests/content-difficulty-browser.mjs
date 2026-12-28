// 進場難度四級：從視窗選地獄進場、怪物與頭目照表變強、續玩維持同級、節慶只有簡單與普通、手機放得下。
import { strict as assert } from "node:assert";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { openStageLab } from "./helpers/stage-lab.mjs";

const lab = await openStageLab({ hook: `Object.assign(window.lab, { Hg });` }), { page } = lab;
const out = new URL("../test-results/", import.meta.url), shot = name => page.screenshot({ path: fileURLToPath(new URL(`difficulty-${name}.png`, out)) });
await mkdir(out, { recursive: true });
const fresh = async () => { await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForFunction(() => window.lab && document.querySelector("#sp-play")?.disabled === false); };
const read = () => page.evaluate(async () => {
  const w = lab.world(); await w.world3d.whenReady(); w.god = true;
  const mob = w.spawnEnemy(w.script.waves[0].pool[0], w.mobHp, false), boss = w.spawnEnemy(w.script.bosses.at(-1).id, w.mobHp, false);
  return { level: w.difficulty.level, count: w.difficulty.count, flags: [w.t3Boss, w.t3Revenge, w.t3Totem, w.t3Caster], mob: mob.maxHp, hit: mob.damage, boss: boss.maxHp, bossHit: boss.damage };
});
try {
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
    assert.deepEqual([hell.level, hell.count, hell.flags], [3, 1, [true, true, true, true]], stage);
    assert.ok(Math.abs(hell.mob / normal.mob - 1.8) < .05, `${stage} 小怪血量 ${hell.mob / normal.mob}`);
    assert.ok(Math.abs(hell.hit - normal.hit * 2.2) <= 1.7, `${stage} 小怪傷害 ${hell.hit / normal.hit}`);
    assert.ok(Math.abs(hell.boss / normal.boss - 1.8 * 1.75 * 1.35) < .1, `${stage} 頭目血量 ${hell.boss / normal.boss}`);
    assert.ok(hell.bossHit > normal.bossHit * 3.5, `${stage} 頭目傷害`);
    // 續玩：同一級，下次開視窗也記得地獄。
    const run = await page.evaluate(() => JSON.parse(JSON.stringify(lab.world().snapshot())));
    await fresh();
    await page.evaluate(async ({ stage, run }) => { lab.hide(); await lab.Zi(lab.st("levels"), run, undefined, stage); }, { stage, run });
    assert.deepEqual((await read()).flags, [true, true, true, true], `${stage} 續玩`);
    await fresh();
  }
  // 以前沒有分級的舊對局照原本的倍率。
  await page.evaluate(async () => { lab.hero("levels"); lab.hide(); await lab.Zi(lab.st("levels"), undefined, { ...lab.An, hp: 2, revenge: 1 }, "labyrinth"); });
  assert.deepEqual([(await read()).flags, await page.evaluate(() => lab.world().difficulty.hp)], [[false, true, false, false], 2]);
  await fresh();
  await page.evaluate(() => { lab.hide(); lab.Hg(lab.st("levels"), "labyrinth"); });
  assert.equal(await page.locator("#npc-text .diff-levels .active").innerText(), "地獄", "記得上次選的等級");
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
