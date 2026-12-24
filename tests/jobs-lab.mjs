// 三轉職業試驗：node tests/jobs-lab.mjs <職業 ID> [--damage] [--shots]
//   不加參數  施放每招並確認有效果
//   --damage  另外試算滿配點傷害，與同角色停在進階二轉時比較（目標 1.3～1.6 倍）
//   --mix     把 70 點用不同比例分給各分支，最高的混搭不可超過單一分支最高的 1.3 倍（單隻與 12 隻的幾何平均）
//   --shots   另外把每招的畫面存到 test-results/
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";

const [job, ...flags] = process.argv.slice(2);
if (!job) throw Error("用法：node tests/jobs-lab.mjs <職業 ID> [--damage] [--mix] [--shots]");
const lab = await openLab();
try {
  let page = await lab.person();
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
  if (flags.includes("--mix")) {
    const n = branches.length, splits = [];
    for (let i = 0; i < n; i++) { const s = Array(n).fill(0); s[i] = 70; splits.push(s); }
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j) for (const [a, b] of i < j ? [[35, 35], [48, 22]] : [[48, 22]]) { const s = Array(n).fill(0); s[i] = a; s[j] = b; splits.push(s); }
    if (n === 3) for (let i = 0; i < 3; i++) { const s = [18, 18, 18]; s[i] = 34; splits.push(s); }
    // 長時間連續試算偶爾會卡在載入關卡（原因未明，正常進出關卡重現不了）：60 秒沒結果就換新頁面重算這一筆。
    const best = async (...args) => {
      for (let retry = 0; retry < 3; retry++) {
        const run = page.evaluate(([id, mix, stats, n, only]) => jobsLab.bestSet(jobsLab.hero(id, { mix, stats }), n, 20, only), args);
        run.catch(() => {});
        let timer;
        const result = await Promise.race([run, new Promise(resolve => { timer = setTimeout(resolve, 60000); })]);
        clearTimeout(timer);
        if (result) return result;
        console.log("卡住，換新頁面重算", args.slice(1, 4).join(" "));
        const old = page;
        page = await lab.person();
        await old.close().catch(() => {});
      }
      throw Error(`${job} 連續三次卡住`);
    };
    const rows = [], useful = new Set(); // 單一分支先跑，混搭只從當時有用的技能裡挑，不必每次重試全部技能
    for (const mix of splits) for (const stats of [false, true]) {
      const dps = [];
      let set;
      for (const count of [1, 12]) { const found = await best(job, mix, stats, count, mix.includes(70) ? undefined : [...useful]);
        if (mix.includes(70)) for (const id of [...found.set, ...Object.entries(found.solo).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([id]) => id)]) useful.add(id);
        dps.push(found.dps); set = found.set;
      }
      if (flags.includes("--verbose")) console.log(mix.join("/"), stats, dps.join(" "), `${Math.round(performance.now() / 1000)} 秒`);
      rows.push({ mix, stats, single: mix.includes(70), dps, both: Math.sqrt(dps[0] * dps[1]), set });
    }
    const top = single => rows.filter(r => r.single === single).sort((a, b) => b.both - a.both)[0], one = top(true), mixed = top(false);
    const show = r => `${r.mix.join("/")}${r.stats ? "（先點共用天賦）" : ""} 單隻 ${r.dps[0]} 12 隻 ${r.dps[1]} ${r.set.join(" ")}`;
    console.log(`\n單一分支最高 ${show(one)}`);
    if (mixed) {
      const ratio = mixed.both / one.both;
      console.log(`混搭最高 ${show(mixed)}\n${ratio <= 1.3 ? "OK  " : "OUT "} ${job} 混搭 ${ratio.toFixed(2)} 倍`);
      assert.ok(ratio <= 1.3, `${job} 混搭超過單一分支最高的 1.3 倍`);
    }
  }
  assert.deepEqual(failed, [], "沒有效果的技能");
  assert.deepEqual(lab.errors, []);
} finally { await lab.close(); }
