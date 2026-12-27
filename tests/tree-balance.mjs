// 職業星盤的輸出量測：滿級、同一套裝備，比單體與八隻的傷害。
//   node tests/tree-balance.mjs [job…] [--level=70]   推薦路線 vs 舊的推薦流派，以及各招占多少
//   node tests/tree-balance.mjs [job…] --ends         每個終點單獨點滿的輸出
//   node tests/tree-balance.mjs [job…] --relic         推薦路線換上核心聖物
//   node tests/tree-balance.mjs [job…] --cores         每條推薦路線各加一顆核心星，印出和沒點時的比例
//     加 --only=技能,技能 只量幾招
//   node tests/tree-balance.mjs --ends --write        把每個終點調到同一個水準，寫回 tree/power.js（多跑一次會更準）
import { readFile, writeFile } from "node:fs/promises";
import { openLab } from "./helpers/jobs-lab.mjs";
const args = process.argv.slice(2), jobs = args.filter(a => !a.startsWith("--")), level = Number(args.find(a => a.startsWith("--level="))?.slice(8) ?? 70), ends = args.includes("--ends"), write = args.includes("--write"), only = args.find(a => a.startsWith("--only="))?.slice(7).split(",") ?? null;
const file = new URL("../ro-survivors-frontend-2026-12-02/extensions/content/tree/power.js", import.meta.url);
const { TREES } = await import(new URL("data.js", file)), list = jobs.length ? jobs : Object.keys(TREES), lab = await openLab(), parts = ends ? 5 : 1, power = { ...(await import(file)).POWER };
/** 好幾個職業共用的招式：第一個職業用招式名，其他職業存成「職業:招式」。 */
const keyOf = (job, skill) => Object.keys(TREES).find(id => TREES[id].skills.some(r => r[2] === skill)) === job ? skill : `${job}:${skill}`;
/** 一招點滿的目標：單體、八隻的每秒傷害。三招加起來就是一套完整的配點。 */
const GOAL = [3.2e5, 13e5];

async function inPage([job, level, ends, part, parts, only, relics, cores]) {
  const at = name => import(new URL("extensions/content/" + name, document.baseURI));
  const { recommendedBuilds, applyRecommended } = await at("star/recommended.js"), { TREES, treeGraph, route, makeState, routeNodes } = await at("tree/chart.js"), { fullPower } = await at("tree/effects.js");
  const L = window.jobsLab, { items, cards, usable, twoHanded, make, cardType } = L.gear, magic = ["warlock", "arch_bishop", "sorcerer", "soul_reaper"].includes(job), bow = ["ranger", "minstrel", "rebellion"].includes(job), out = [];
  const dress = (c, main) => {
    const base = c.inventory.find(i => i.uid === c.equipped.weapon), type = items[base.itemId].wtype, two = twoHanded(items[base.itemId]);
    const all = Object.values(items).filter(d => !d.starter && !d.season && usable(c, d)), power = d => (magic ? (d.base?.matk ?? 0) * 2 + (d.base?.atk ?? 0) * .1 : d.base?.atk ?? 0) + (d.base?.def ?? 0);
    const attack = ["crit", "cd", "pierce", "area"]; let n = 0; c.equipped = {};
    for (const slot of ["weapon", "armor", "shield", "garment", "shoes", "head_top", "head_mid", "head_low", "acc1", "acc2"]) {
      const kind = slot.startsWith("acc") ? "acc" : slot, best = all.filter(d => d.slot === kind && (slot !== "weapon" || d.wtype === type)).sort((x, y) => power(y) - power(x))[0];
      if (!best || slot === "shield" && two) continue;
      const item = { ...make(best.id, 4), uid: "S" + slot, quality: 4, tier: 7, refine: 7, star: 5, affixes: [{ stat: magic ? "int" : bow ? "dex" : "str", value: 7 }, { stat: attack[n % 4], value: .07 }, { stat: attack[(n + 1) % 4], value: .07 }, { stat: "hp", value: 35 }, { stat: "skill", skill: main, value: .15 }] };
      n++;
      const fit = Object.keys(cards).map(Number).filter(k => cards[k].compound === cardType(items[best.id].slot) && cards[k].bonuses?.length).sort((x, y) => (cards[y].tier ?? 0) - (cards[x].tier ?? 0) || x - y).slice(0, 12);
      item.cards = item.cards.map((_, i) => fit.length ? fit[(i * 5 + n * 7) % fit.length] : null);
      c.inventory.push(item); c.equipped[slot] = item.uid;
    }
  };
  const fresh = nodes => { const c = L.hero(job, { third: 0 }); c.thirdJob.level = level; if (bow) Object.assign(c.stats, { str: 40, dex: 70 }); if (nodes) { L.tree.switchTree(c, true); L.tree.setStars(c, nodes); } return c; };
  /** 一半時間在走路、最多站定 2.5 秒；挨打與擊倒改成固定每隔一段時間發生。 */
  async function fight(c, count, seconds) {
    const g = await L.battle(c, count), skills = L.tree.lit(c) ?? c.runSkills.filter(id => new Set([...g.loadout.learned, ...g.loadout.advancedCatalog ?? []]).has(id)).slice(0, g.maxSkills);
    L.reset(g, skills, 6);
    for (const r of g.stats.ext.rules ?? []) if (r[0] === "hurt") r.splice(0, 2, "every", Math.max(1.5, r[1]) * 1.3); else if (r[0] === "kill") { r.splice(0, 3, "every", r[1] * 1.5); }
    const sum = () => Object.fromEntries([...g.dmgLog].map(([src, rows]) => [src, [...rows.values()].reduce((a, b) => a + b, 0)])), before = sum(), x = g.origin.x;
    for (let i = 0; i < seconds * 20; i++) { if (i % 30 === 0) for (const w of g.weapons) w.onPlayerHit?.(g, g.labMobs[0]); g.origin.x = x + Math.abs(i % 40 - 20) * 5 - 50; g.stillTime = Math.min(g.stillTime, 2.5); L.run(g, .05); }
    const rows = Object.entries(sum()).map(([k, v]) => [k, (v - (before[k] ?? 0)) / seconds]).sort((a, b) => b[1] - a[1]);
    return { total: rows.reduce((a, r) => a + r[1], 0), rows, skills };
  }
  if (ends) {
    const graph = treeGraph(job), bare = {}, reach = id => route(makeState(job, 1e3, []), id);
    for (const [i, [lane, , skill]] of TREES[job].skills.filter(row => !only || only.includes(row[2])).entries()) {
      if (i % parts !== part) continue;
      const paths = reach(skill).slice(0, -1), key = lane + paths.length;
      bare[key] ??= await (async () => { const c = fresh(paths); dress(c, skill); return [(await fight(c, 1, 12)).total, (await fight(c, 8, 12)).total]; })();
      for (const end of ["a", "b"]) {
        const c = fresh(reach(`${skill}.${end}`)); dress(c, skill);
        const got = []; for (const n of [1, 8]) got.push((await fight(c, n, skill.includes("comet") ? 40 : 22)).total - bare[key][n === 1 ? 0 : 1]);
        out.push({ skill, end, got, power: fullPower(skill, end, job) });
      }
    }
    return out;
  }
  if (cores) {
    const { CORES } = await at("tree/cores.js");
    for (const r of TREES[job].routes) {
      const row = [`${job} ${r.key}`]; let base;
      for (const core of [null, ...Object.keys(CORES)]) {
        const c = fresh([...routeNodes(job, r.key, level), ...core ? ["core." + core] : []]); dress(c, r.targets[0].slice(0, -2));
        const got = [(await fight(c, 1, 20)).total, (await fight(c, 8, 20)).total]; base ??= got;
        row.push(core ? `${core} ${got.map((v, i) => (v / base[i]).toFixed(2)).join("/")}` : got.map(v => (v / 1e6).toFixed(2) + "M").join("/"));
      }
      out.push(row.join(" | "));
    }
    return out;
  }
  const variants = recommendedBuilds(fresh()).map(b => ["舊 " + b.use, () => { const c = fresh(); applyRecommended(c, b, hero => L.pool(hero)); return [c, c.starChart.main]; }]);
  const { bondOf } = await at("tree/bonds.js"), { LEGENDS, legendAffixes } = await at("items/legends.js");
  for (const r of TREES[job].routes) variants.push([r.zh, () => [fresh(routeNodes(job, r.key, level)), r.targets[0].slice(0, -2)]]);
  for (const [name, prepare] of variants) {
    const [c, main] = prepare(), row = [name]; dress(c, main);
    const bond = relics && bondOf(job, TREES[job].routes.find(r => r.zh === name)?.key); // --relic：把同部位換成這條路線的核心聖物
    if (bond) { const kind = items[bond.item].slot, slot = kind === "acc" ? "acc1" : kind; const item = { ...make(bond.item, 5), uid: "R" + slot, quality: 5, tier: 7, refine: 7, star: 5, affixes: legendAffixes(LEGENDS.find(l => l.itemId === bond.item), 7) }; item.cards = c.inventory.find(i => i.uid === "S" + slot)?.cards ?? item.cards; c.inventory.push(item); c.equipped[slot] = item.uid; row.push(L.gear.usable(c, items[bond.item]) ? slot : "不能穿!"); }
    for (const n of [1, 8]) { const r = await fight(c, n, 60); row.push(`${n}隻 ${(r.total / 1e6).toFixed(2)}M [${r.rows.slice(0, 5).map(([k, v]) => k.replace("third_", "*").replace("advanced_", "") + " " + Math.round(v / r.total * 100) + "%").join(", ")}] 帶${r.skills.length}`); }
    out.push(row.join(" | "));
  }
  return out;
}
try {
  // 同時最多開 18 頁，做完一份再接下一份。
  const queue = list.flatMap(job => Array.from({ length: parts }, (_, part) => [job, part])), done = [];
  await Promise.all(Array.from({ length: 18 }, async () => {
    for (let next; next = queue.shift();) {
      const [job, part] = next, page = await lab.person(job + part);
      done.push([job, await page.evaluate(inPage, [job, level, ends, part, parts, only, args.includes("--relic"), args.includes("--cores")])]);
      await page.close();
    }
  }));
  for (const job of list) {
    const rows = done.filter(d => d[0] === job).flatMap(d => d[1]);
    if (!ends) { console.log([job, ...rows].join("\n")); continue; }
    console.log(job);
    for (const { skill, end, got, power: old } of rows) {
      // 只打一隻或只會清怪的招式，看比較拿手的那一邊多一點。
      const [a, b] = got.map((v, i) => Math.max(0, v) / GOAL[i]), score = .65 * Math.max(a, b) + .35 * Math.min(a, b), next = score < .008 ? 1 : Math.min(12, Math.max(.35, old / score));
      console.log(`${skill}.${end}`.padEnd(34), got.map(v => (v / 1e6).toFixed(3)).join(" / "), "score", score.toFixed(2), "power", old, "→", next.toFixed(2));
      const key = keyOf(job, skill);
      if (write) (power[key] = [...power[key] ?? [1, 1]])[end === "a" ? 0 : 1] = Math.round(next * 100) / 100;
    }
  }
  if (write) {
    const head = (await readFile(file, "utf8")).split("\n").slice(0, 1).join("\n");
    await writeFile(file, `${head}\nexport const POWER = Object.freeze({\n${Object.entries(power).filter(([k, v]) => k.includes(":") || v.some(x => x !== 1)).map(([k, v]) => `  ${k.includes(":") ? JSON.stringify(k) : k}: [${v.join(", ")}],`).join("\n")}\n});\n`);
  }
  if (lab.errors.length) { console.log("errors", lab.errors); process.exitCode = 1; }
} finally { await lab.close(); }
