// 推薦流派搜尋與職業強弱總表：每個三轉職業的每個分支，找出打王（1 隻）與清怪（8 隻）最好的主修、星盤、輔助寶石與昇華。
// 用法：node tests/build-search.mjs [第幾份] [共幾份] [--only=職業,職業]；每職業印一行 JSON，build-search-table 收集成總表。
import { openLab } from "./helpers/jobs-lab.mjs";

const args = process.argv.slice(2), nums = args.filter(a => !a.startsWith("--")).map(Number), part = nums[0] ?? 0, of = nums[1] ?? 1;
const only = args.find(a => a.startsWith("--only="))?.slice(7).split(",");
const lab = await openLab();
try {
  let page = await lab.person("search");
  const all = (await page.evaluate(() => [...jobsLab.jobs.thirdDefs.keys()].sort())).filter(id => !only || only.includes(id)).filter((_, i) => i % of === part);
  for (const job of all) for (const branch of [-1, 0, 1, 2]) {
    if (branch >= await page.evaluate(job => jobsLab.jobs.thirdDefs.get(job).branches.length, job)) continue;
    const run = () => page.evaluate(async ([job, branch]) => {
      const at = name => import(new URL(`extensions/content/${name}`, document.baseURI));
      const [chart, S, A] = await Promise.all([at("star/chart.js"), at("star/supports.js"), at("jobs/ascend.js")]), L = jobsLab;
      const third = branch < 0 ? false : branch, make = () => {
        const c = L.hero(job, { third });
        for (const item of c.inventory) if (Object.values(c.equipped).includes(item.uid)) Object.assign(item, { refine: 7, star: 5 });
        return c;
      };
      const c = make(), out = { job, branch, from: c.job };
      // 流血、燃燒不走 damageEnemy，所以用遊戲自己的傷害紀錄加總。
      const total = game => { let sum = 0; for (const parts of game.dmgLog.values()) for (const v of parts.values()) sum += v; return sum; };
      for (const n of [1, 8]) {
        const best = await L.bestSet(make(), n, 6), set = best.set, attack = id => L.skills[id].type !== "buff" && L.skills[id].type !== "orbit";
        const game = await L.battle(c, n), score = (seconds = 10) => { game.loadout = L.loadout(c); const before = total(game); L.measure(game, set, seconds); return (total(game) - before) / seconds; };
        c.starChart = undefined; if (c.thirdJob) c.thirdJob.ascend = [];
        const plain = score(20); let top = 0, pick = null;
        const mains = set.filter(attack).sort((a, b) => best.solo[b] - best.solo[a]).slice(0, 2), slots = third === false ? 2 : 3;
        for (const main of mains) {
          const base = make(); let now = { v: 1, main, supports: [] }, value = 0, plan = null, ascend = [];
          const test = (star, asc) => { c.starChart = star; if (c.thirdJob) c.thirdJob.ascend = asc; return score(); };
          for (const p of chart.plans(base)) { chart.applyPlan(base, p.id); const star = { ...now, nodes: [...base.starChart.nodes] }, v = test(star, []); if (v > value) { value = v; plan = p.id; now = star; } }
          for (let i = 0; i < slots; i++) { let add = null; for (const s of S.SUPPORTS) { const star = { ...now, supports: [...now.supports, s.id] }; c.starChart = star; if (S.activeSupports(c, main).length !== star.supports.length) continue; const v = test(star, []); if (v > value * 1.01) { value = v; add = star; } } if (!add) break; now = add; }
          if (third !== false) { const keys = A.ASCENDANCIES[job].map(r => r[0]), before = value; value = 0; for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) { const v = test(now, [keys[i], keys[j]]); if (v > value) { value = v; ascend = [keys[i], keys[j]]; } } value = Math.max(value, before); }
          if (value > top) { top = value; pick = { main, plan, supports: now.supports, ascend }; c.starChart = now; if (c.thirdJob) c.thirdJob.ascend = ascend; pick.dps = Math.round(score(40)); }
        }
        out[n] = { plain: Math.round(plain), ...pick, set, solo: Object.fromEntries(Object.entries(best.solo).sort((a, b) => b[1] - a[1]).slice(0, 6)) };
      }
      return out;
    }, [job, branch]);
    // 長時間連續試算偶爾會卡住：久沒結果就換新頁面重算。
    for (let retry = 0; retry < 3; retry++) {
      const got = run(); got.catch(() => {});
      const row = await Promise.race([got.catch(e => ({ job, branch, error: e.message.slice(0, 200) })), new Promise(r => setTimeout(r, 90000, null))]);
      if (row && !row.error) { console.log(JSON.stringify(row)); break; }
      if (row) console.error(JSON.stringify(row));
      await page.context().browser().close().catch(() => {}); page = await lab.person("search");
    }
  }
  if (lab.errors.length) console.error("errors", lab.errors.slice(0, 5));
} finally { await lab.close(); }
