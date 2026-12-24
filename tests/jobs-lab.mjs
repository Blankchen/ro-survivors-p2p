// 三轉職業試驗：node tests/jobs-lab.mjs <職業 ID> [--damage] [--shots]
//   不加參數  施放每招並確認有效果
//   --damage  另外試算滿配點傷害，與同角色停在進階二轉時比較（目標 1.3～1.6 倍）
//   --shots   另外把每招的畫面存到 test-results/
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";

const [job, ...flags] = process.argv.slice(2);
if (!job) throw Error("用法：node tests/jobs-lab.mjs <職業 ID> [--damage] [--shots]");
const lab = await openLab();
try {
  const page = await lab.person();
  const branches = await page.evaluate(id => { const d = jobsLab.jobs.thirdDefs.get(id); return d && d.branches.map(b => b.zh); }, job);
  assert.ok(branches, `${job} 尚未完成，或載入時出錯（見上方 [jobs] 訊息）`);
  const failed = [];
  for (const [i, branch] of branches.entries()) for (const row of await page.evaluate(([id, i]) => jobsLab.castAll(id, i), [job, i])) {
    const works = row.casts > 0 && (row.damage > 0 || row.buffs.length > 0 || row.healed > 0 || row.status.length > 0);
    if (!works) failed.push(row.skill);
    console.log(works ? "OK  " : "FAIL", branch, row.zh, `命中 ${row.hits} 傷害 ${row.damage} 冷卻 ${row.cooldown}`, row.buffs.join(" "), row.status.join(","), row.healed ? `治療 ${row.healed}` : "");
  }
  if (flags.includes("--shots")) for (const [i] of branches.entries()) {
    const ids = await page.evaluate(async ([id, i]) => {
      const game = await jobsLab.battle(jobsLab.hero(id, { third: i }), 8);
      return jobsLab.jobs.thirdDefs.get(id).branches[i].skills.map(s => s.id);
    }, [job, i]);
    for (const id of ids) {
      await page.evaluate(id => { const g = jobsLab.world(); jobsLab.reset(g, [id], 0); g.weapons.find(w => w.id === id).timer = 0; jobsLab.play(); }, id);
      await page.waitForFunction(id => jobsLab.world().weapons.find(w => w.id === id)?.casts > 0, id);
      await page.waitForTimeout(120);
      await lab.shot(page, `jobs-${job}-${id.slice(6)}`);
    }
  }
  if (flags.includes("--damage")) {
    const ratios = [];
    for (const count of [1, 12]) {
      const before = await page.evaluate(([id, n]) => jobsLab.bestSet(jobsLab.hero(id), n, 60), [job, count]);
      console.log(`\n敵人 ${count} 隻  進階二轉 ${before.dps}  普攻 ${before.base}`, before.set.join(" "));
      for (const [i, branch] of branches.entries()) {
        const after = await page.evaluate(([id, i, n]) => jobsLab.bestSet(jobsLab.hero(id, { third: i }), n, 60), [job, i, count]);
        ratios.push([branch, count, after.dps / before.dps]);
        console.log(`  ${branch} ${after.dps}（${(after.dps / before.dps).toFixed(2)} 倍）`, after.set.join(" "));
        console.log("    單獨 DPS", Object.entries(after.solo).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${k}=${v}`).join(" "));
      }
    }
    console.log("\n分支平均倍率（單體與群體的平均，目標 1.3～1.6）");
    for (const branch of branches) { const r = ratios.filter(x => x[0] === branch).map(x => x[2]); console.log(" ", branch, (r.reduce((a, b) => a + b, 0) / r.length).toFixed(2)); }
  }
  assert.deepEqual(failed, [], "沒有效果的技能");
  assert.deepEqual(lab.errors, []);
} finally { await lab.close(); }
