// 加 --jewels 時改量星盤珠寶：推薦路線最前面那條，嵌一顆滿階珠寶和沒嵌的比值。
// 星盤傷害試算：同一個滿級角色，沒點星盤與各推薦路線、各基石單獨比較。用法：node tests/star-balance.mjs [三轉 id…]
import { openLab } from "./helpers/jobs-lab.mjs";

const jewels = process.argv.includes("--jewels"), named = process.argv.slice(2).filter(a => !a.startsWith("--"));
const jobs = named.length ? named : ["rune_knight", "warlock"];
const lab = await openLab();
try {
  const page = await lab.person("star");
  for (const job of jobs) {
    const rows = await page.evaluate(async ([job, jewels]) => {
      const chart = await import(new URL("extensions/content/star/chart.js", document.baseURI));
      const L = window.jobsLab, make = () => {
        const c = L.hero(job, { third: 0 });
        for (const item of c.inventory) if (Object.values(c.equipped).includes(item.uid)) Object.assign(item, { refine: 7, star: 5 });
        return c;
      };
      const plain = make(), best = await L.bestSet(plain, 1, 8), main = best.set.find(id => !["buff", "orbit"].includes(L.world().weapons.find(w => w.id === id)?.type) && best.solo[id] > 0);
      // 流血、燃燒不走 damageEnemy，所以用遊戲自己的傷害紀錄加總。
      const total = game => { let sum = 0; for (const parts of game.dmgLog.values()) for (const v of parts.values()) sum += v; return sum; };
      const score = async c => { const out = []; for (const n of [1, 8]) { const game = await L.battle(c, n); const before = total(game); L.measure(game, best.set, 60); out.push((total(game) - before) / 60); } return out; };
      const base = await score(plain), rows = { set: best.set.join(","), main, base: base.map(Math.round) };
      const run = async (name, nodes) => { const c = make(); c.starChart = { v: 1, nodes, main }; const got = await score(c); rows[name] = got.map((v, i) => Math.round(v / base[i] * 100) / 100).join(" / "); };
      if (jewels) {
        const { JEWELS, RANKS } = await import(new URL("extensions/content/star/jewels.js", document.baseURI));
        const stash = L.stash(); for (const j of JEWELS) stash.materials[`star_jewel_${j.id}`] = RANKS.at(-1); L.saveStash(stash);
        const c0 = make(); chart.applyPlan(c0, chart.plans(plain)[0].id); const { nodes } = c0.starChart, socket = nodes.find(id => id.endsWith(".o"));
        const got = {}; for (const j of [null, ...JEWELS]) { const c = make(); c.starChart = { v: 1, nodes, main, jewels: j ? { [socket]: j.id } : {} }; got[j?.id ?? "none"] = await score(c); }
        for (const [id, v] of Object.entries(got)) rows[id] = v.map((x, i) => Math.round(x / got.none[i] * 100) / 100).join(" / ");
        return rows;
      }
      for (const plan of chart.plans(plain)) { const c = make(); chart.applyPlan(c, plan.id); await run(`plan ${plan.id}`, c.starChart.nodes); }
      for (const node of chart.NODES.values()) if (["attuned", "venom", "twin"].includes(node.effect)) { const c = make(); await run(`${node.zh}（含路上）`, chart.route(chart.starState(c), node.id)); }
      return rows;
    }, [job, jewels]);
    console.log(job, JSON.stringify(rows, null, 1));
  }
  console.log("errors", lab.errors);
} finally { await lab.close(); }
