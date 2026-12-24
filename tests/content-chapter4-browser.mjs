// 第四章與兩張節慶關卡：用章節檔真正的招式跑完整張，頭目每一招在三種血量各放一次。
//   node tests/content-chapter4-browser.mjs [關卡ID…]
// 難度試算在 content-chapter4-balance.mjs。
import { strict as assert } from "node:assert";
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { freshPage, openStageLab, runStage } from "./helpers/stage-lab.mjs";
import chapter4 from "../ro-survivors-frontend-2026-12-02/extensions/content/stages/chapter4.js";

const out = new URL("../test-results/", import.meta.url), root = new URL("../ro-survivors-frontend-2026-12-02/extensions/content/", import.meta.url);
await mkdir(out, { recursive: true });
const args = process.argv.slice(2), picked = args.filter(a => !a.startsWith("--"));
const ids = picked.length ? picked : chapter4.stages;
const { stages } = JSON.parse(await readFile(new URL("data/stages-maps.json", root), "utf8"));
// 前一章可能還沒開放，測試時補上，前置關卡才接得起來。
const source = await readFile(new URL("stages/chapter3.js", root), "utf8");
const modules = { "extensions/content/stages/chapter3.js": source.replace("export default {", "const chapter = {") +
  `\nexport default { ...chapter, stages: ${JSON.stringify(stages.filter(s => s.chapter === 3).map(s => s.id))} };` };
const lab = await openStageLab({ modules });
let failed = 0;

// 另外進場一次，不干擾正常流程的過關判定。
async function phases(page, id) {
  await freshPage(page);
  return page.evaluate(async id => {
    const stage = lab.We.find(s => s.id === id), hero = lab.hero("phase-" + id, [lab.We.find(s => s.id === stage.after).mvp.id]);
    await lab.Zi(lab.st(hero.id), undefined, { ...lab.An, bank: 1 }, id);
    const w = lab.world(); await w.world3d.whenReady(); w.god = true;
    while (w.enemies.length < 5) await new Promise(r => setTimeout(r, 100));
    const bosses = lab.pt[id].bosses, wait = ms => new Promise(r => setTimeout(r, ms)), errors = [];
    for (const { id } of bosses) {
      const p = w.spawnPoint(), b = p && w.spawnBoss(id, p.x, p.y, false);
      if (!b) { errors.push(id + ": 無法生成"); continue; }
      for (const part of [.6, .3]) for (const skill of lab.Ec[id]) {
        b.hp = b.maxHp * part; b.hiddenUntil = 0;
        try {
          const secs = skill.run(w, b, { aim: () => ({ x: w.player.x, y: w.player.y }), rnd: Math.random });
          if (!(secs > 0 && secs < 12)) errors.push(`${id} ${skill.name}: ${secs} 秒`);
        } catch (error) { errors.push(`${id} ${skill.name}: ${error.stack}`); }
        await wait(120);
      }
      await wait(1500);
      w.vanishEnemy(b);
    }
    return errors;
  }, id);
}

try {
  const { page, errors } = lab;
  for (const id of ids) {
    const seen = errors.length;
    try {
      const broken = await phases(page, id);
      const r = await runStage(page, id, { shot: name => page.screenshot({ path: fileURLToPath(new URL(`stage-${id}-${name}.png`, out)) }) });
      assert.deepEqual(broken, [], "低血量招式");
      assert.deepEqual(r.gates, { withoutPrevious: false, lowGear: false, open: true, nextBefore: false }, "解鎖條件");
      assert.ok(r.start.walkable && r.start.room >= 2, "起點要能走動");
      for (const [mob, m] of Object.entries(r.mobs.list)) assert.ok(m.spawned && m.loaded && !m.inWall && m.hp > 0 && m.drops && m.name !== mob, mob + " " + JSON.stringify(m));
      assert.ok(r.mobs.stuck.length <= r.mobs.alive * .03, "怪物卡在牆裡：" + r.mobs.stuck);
      const plans = chapter4.skills(new Proxy({}, { get: () => () => 0 }));
      const names = new Set(Object.values(plans).flat().map(s => s[0]));
      for (const b of r.bosses) {
        assert.deepEqual(b.errors, [], b.id);
        assert.ok(b.skills.length >= (b.boss === "mvp" ? 4 : 3) && b.brain && b.drops, JSON.stringify(b));
        for (const name of b.skills) assert.ok(names.has(name), `${b.id} 沒有用到章節檔的招式：${name}`);
      }
      assert.ok(r.after.defeated && r.after.cleared, "過關紀錄");
      assert.ok(r.after.next.every(n => n.open), "解鎖下一張");
      assert.deepEqual(errors.slice(seen), []);
      console.log(`ok  ${id}  頭目 ${r.bosses.map(b => `${b.name}(${b.skills.length}招)`).join("、")}`);
    } catch (error) {
      failed++;
      console.error(`FAIL ${id}: ${error.stack}\n${errors.slice(seen).join("\n").slice(0, 2500)}`);
      console.error(await page.evaluate(() => { const w = lab.world(); return w && JSON.stringify({ time: w.time, state: w.state, closeAt: w.closeAt, mvpUntil: w.mvpUntil, nextBoss: w.nextBoss, dead: w.player.dead, bosses: w.bosses.map(b => [b.def.id, b.hp, b.dead]) }); }));
      await page.screenshot({ path: fileURLToPath(new URL(`stage-${id}-fail.png`, out)) });
    }
  }
} finally { await lab.close(); }
assert.equal(failed, 0, `${failed} 張關卡沒過`);
console.log("DONE");
