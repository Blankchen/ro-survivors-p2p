// 給關卡 ID 就能在真瀏覽器跑完整張：進場、每種怪物、每隻頭目與每一招、過關、解鎖下一張。
//   node tests/content-stages-browser.mjs                 已開放的全部新關卡與補過怪物的既有關卡
//   node tests/content-stages-browser.mjs c2_glast c2_nif 指定關卡
//   node tests/content-stages-browser.mjs --try c3_thor   還沒寫進章節檔的關卡，也能先用預設招式試跑
import { strict as assert } from "node:assert";
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { openStageLab, runStage } from "./helpers/stage-lab.mjs";

const out = new URL("../test-results/", import.meta.url), data = new URL("../ro-survivors-frontend-2026-12-02/extensions/content/data/", import.meta.url);
await mkdir(out, { recursive: true });
const args = process.argv.slice(2), attempt = args.includes("--try"), ids = args.filter(a => !a.startsWith("--"));
const { stages, additions } = JSON.parse(await readFile(new URL("stages-maps.json", data), "utf8"));
const modules = {};
if (attempt) { // 依難度順序把到這一關為止的關卡都掛上，前置條件才接得起來
  const last = Math.max(...ids.map(id => stages.findIndex(s => s.id === id)));
  const list = stages.slice(0, last + 1).filter(s => s.chapter !== 2).map(s => s.id);
  modules["extensions/content/stages/endless.js"] = `export default { id: "endless", stages: ${JSON.stringify(list)} };`;
  for (const name of ["chapter3", "chapter4", "chapter5"]) modules[`extensions/content/stages/${name}.js`] = `export { default } from "./chapter1.js"; `.replace("chapter1.js", "empty.js");
  modules["extensions/content/stages/empty.js"] = `export default { id: "empty" };`;
}
const lab = await openStageLab({ modules });
let failed = 0;
try {
  const { page, errors } = lab;
  const open = await page.evaluate(() => lab.We.filter(s => s.chapter).map(s => s.id));
  const patched = Object.keys(additions).filter(id => additions[id].monsters.length + additions[id].bosses.length && id !== "abyss_03");
  for (const id of ids.length ? ids : [...open, ...patched]) {
    const begun = Date.now(), fresh = open.includes(id), seen = errors.length;
    try {
      const r = await runStage(page, id, { shot: name => page.screenshot({ path: fileURLToPath(new URL(`stage-${id}-${name}.png`, out)) }) });
      if (fresh) {
        assert.deepEqual(r.gates, { withoutPrevious: false, lowGear: false, open: true, nextBefore: false }, "解鎖條件");
        assert.ok(r.after.next.every(n => n.open), "過關後要解鎖下一張：" + JSON.stringify(r.after.next));
      }
      assert.ok(r.start.walkable && r.start.room >= 2, "起點要能走動：" + JSON.stringify(r.start));
      for (const [mob, m] of Object.entries(r.mobs.list)) assert.ok(m.spawned && m.loaded && !m.inWall && m.hp > 0 && m.drops && m.name !== mob, mob + " " + JSON.stringify(m));
      assert.ok(r.mobs.stuck.length <= r.mobs.alive * .03, "怪物卡在牆裡：" + r.mobs.stuck);
      for (const b of r.bosses) {
        assert.deepEqual(b.errors, [], b.id);
        assert.ok(b.skills.length >= 2 && b.brain && !b.inWall && b.drops && b.name !== b.id, JSON.stringify(b));
        assert.ok(b.skills.every(name => /[\u4e00-\u9fff]/.test(name) || !fresh), b.skills.join());
      }
      assert.ok(r.after.defeated && r.after.cleared, "過關紀錄");
      assert.deepEqual(errors.slice(seen), []);
      console.log(`ok  ${id}  ${((Date.now() - begun) / 1000).toFixed(0)}s  怪物 ${Object.keys(r.mobs.list).length}  頭目 ${r.bosses.map(b => `${b.name}(${b.skills.length}招)`).join("、")}`);
    } catch (error) {
      failed++;
      console.error(`FAIL ${id}: ${error.stack}\n${errors.slice(seen).join("\n").slice(0, 3000)}`);
      await page.screenshot({ path: fileURLToPath(new URL(`stage-${id}-fail.png`, out)) });
      await page.reload(); await page.waitForFunction(() => window.lab && document.querySelector("#sp-play")?.disabled === false, null, { timeout: 120000 }); await page.evaluate(() => lab.hide());
    }
  }
} finally { await lab.close(); }
assert.equal(failed, 0, `${failed} 張關卡沒過`);
console.log("PASS");
