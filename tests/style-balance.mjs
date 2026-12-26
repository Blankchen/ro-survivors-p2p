// 流派的輸出量測：滿級、同一套裝備，和原本推薦流派比單體與八隻的傷害，以及主力招式占多少。
//   node tests/style-balance.mjs guillotine_cross [warlock] [--level=70]
import { openLab } from "./helpers/jobs-lab.mjs";
const jobs = process.argv.slice(2).filter(a => !a.startsWith("--")), level = Number(process.argv.find(a => a.startsWith("--level="))?.slice(8) ?? 70), lab = await openLab();
try {
  await Promise.all((jobs.length ? jobs : ["guillotine_cross", "warlock"]).map(async job => {
    const page = await lab.person(job);
    const rows = await page.evaluate(async ([job, level]) => {
      const at = name => import(new URL("extensions/content/" + name, document.baseURI));
      const { recommendedBuilds, applyRecommended } = await at("star/recommended.js"), { stylesOf } = await at("jobs/styles.js"), { setStyle } = await at("jobs/state.js");
      const L = window.jobsLab, { items, cards, usable, twoHanded, make, cardType } = L.gear, magic = ["warlock"].includes(job), out = [];
      const dress = (c, main) => {
        const base = c.inventory.find(i => i.uid === c.equipped.weapon), type = items[base.itemId].wtype, two = twoHanded(items[base.itemId]);
        const all = Object.values(items).filter(d => !d.starter && !d.season && usable(c, d)), power = d => (magic ? (d.base?.matk ?? 0) * 2 + (d.base?.atk ?? 0) * .1 : d.base?.atk ?? 0) + (d.base?.def ?? 0);
        const attack = ["crit", "cd", "pierce", "area"]; let n = 0; c.equipped = {};
        for (const slot of ["weapon", "armor", "shield", "garment", "shoes", "head_top", "head_mid", "head_low", "acc1", "acc2"]) {
          const kind = slot.startsWith("acc") ? "acc" : slot, best = all.filter(d => d.slot === kind && (slot !== "weapon" || d.wtype === type)).sort((x, y) => power(y) - power(x))[0];
          if (!best || slot === "shield" && two) continue;
          const item = { ...make(best.id, 4), uid: "S" + slot, quality: 4, tier: 7, refine: 7, star: 5, affixes: [{ stat: magic ? "int" : "str", value: 7 }, { stat: attack[n % 4], value: .07 }, { stat: attack[(n + 1) % 4], value: .07 }, { stat: "hp", value: 35 }, { stat: "skill", skill: main, value: .15 }] };
          n++;
          const fit = Object.keys(cards).map(Number).filter(k => cards[k].compound === cardType(items[best.id].slot) && cards[k].bonuses?.length).sort((x, y) => (cards[y].tier ?? 0) - (cards[x].tier ?? 0) || x - y).slice(0, 12);
          item.cards = item.cards.map((_, i) => fit.length ? fit[(i * 5 + n * 7) % fit.length] : null);
          c.inventory.push(item); c.equipped[slot] = item.uid;
        }
      };
      const make1 = () => L.hero(job, { third: 0 }), variants = recommendedBuilds(make1()).map(b => ["舊 " + b.use, c => { applyRecommended(c, b, hero => L.pool(hero)); return c.starChart.main; }]);
      for (const s of stylesOf(job)) variants.push([s.zh, c => { c.thirdJob.level = level; if (!setStyle(c, s.key, hero => L.pool(hero))) throw Error(s.key); return "third_" + s.main; }]);
      for (const [name, prepare] of variants) {
        const c = make1(), main = prepare(c), row = [name]; dress(c, main);
        for (const n of [1, 8]) {
          const g = await L.battle(c, n), known = new Set([...g.loadout.learned, ...g.loadout.advancedCatalog ?? []]), set = c.runSkills.filter(id => known.has(id)).slice(0, g.maxSkills);
          L.reset(g, set, 6);
          const by = () => Object.fromEntries([...g.dmgLog].map(([src, parts]) => [src, [...parts.values()].reduce((a, b) => a + b, 0)])), before = by();
          L.run(g, 60);
          const now = by(), rows = Object.entries(now).map(([k, v]) => [k, v - (before[k] ?? 0)]).sort((a, b) => b[1] - a[1]), sum = rows.reduce((a, r) => a + r[1], 0);
          row.push(`${n}隻 ${(sum / 60 / 1e6).toFixed(2)}M [${rows.slice(0, 4).map(([k, v]) => k.replace("third_", "*").replace("advanced_", "") + " " + Math.round(v / sum * 100) + "%").join(", ")}] 帶${set.length}`);
        }
        out.push(row.join(" | "));
      }
      return out;
    }, [job, level]);
    console.log([job, ...rows].join("\n"));
  }));
  if (lab.errors.length) { console.log("errors", lab.errors); process.exitCode = 1; }
} finally { await lab.close(); }
