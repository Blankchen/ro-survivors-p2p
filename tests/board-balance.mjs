// 大星盤的強度量測：全部職業在一轉 1/25/50、二轉 1/50/100、三轉 1/35/70 級，每條推薦路線的單體、八隻傷害與血量（同階裝備）。
//   node tests/board-balance.mjs 輸出.jsonl [t1,t2,t3] [職業…]
//   node tests/board-balance.mjs --compare 舊.jsonl 新.jsonl   每一格的平均倍率，只和自己同一轉比；結果用來調 board/tune.js
// 單次量測約有 ±5% 的亂數，調數值前先量兩次。
import { openLab } from "./helpers/jobs-lab.mjs";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
if (process.argv[2] === "--compare") { compare(...process.argv.slice(3)); process.exit(0); }
const [file, tiers = "t1,t2,t3", ...only] = process.argv.slice(2);
const lab = await openLab({ patch: s => s + "\n;window.B={OI,II,pt,Wi,fillBuild,recommendedBuilds:typeof recommendedBuilds>'u'?null:recommendedBuilds,nativeTowerSkills,savedSkills,fillSkills,thirdJobs,glastAdvancement,ao,Wt,za,zi,zo};" });
writeFileSync(file, "");
async function list() {
  const at = name => import(new URL("extensions/content/" + name, document.baseURI)), { TREES } = await at("tree/data.js");
  let L = null; try { L = (await at("board/save.js")).LINES; } catch {}
  const first = ["swordsman", "merchant", "thief", "archer", "mage", "acolyte", "ninja", "gunslinger", "taekwon"], second = B.za.map(j => j.id), out = [];
  for (const job of first) for (const jl of [1, 25, 50]) out.push(["t1", job, jl]);
  for (const job of [...second, "ninja", "gunslinger"]) for (const jl of [1, 50, 100]) out.push(["t2", job, jl]);
  for (const job of Object.keys(TREES)) for (const jl of [1, 35, 70]) out.push(["t3", job, jl]);
  return { out, isNew: !!L };
}
async function one([tier, job, jl, isNew]) {
  const at = name => import(new URL("extensions/content/" + name, document.baseURI)), { TREES } = await at("tree/data.js"), T = B.thirdJobs, L = window.jobsLab, { items, cards, usable, twoHanded, make, cardType } = L.gear;
  const step = tier === "t1" ? [0, 1, 2][[1, 25, 50].indexOf(jl)] : tier === "t2" ? [2, 3, 5][[1, 50, 100].indexOf(jl)] : 5, frac = [.15, .3, .5, .75, 1, 1][step], ilv = [1, 2, 3, 5, 7, 7][step], lv = [5, 30, 50, 75, 99, 99][step];
  const build = () => {
    let c;
    if (tier === "t3") { c = L.hero(job, { third: 0 }); c.thirdJob.level = jl; if (isNew) delete c.board; }
    else { c = { ...B.OI(job, true), id: "jobs-lab", slot: 0, name: "Lab", job, look: { gender: "m", hair: 1, hairColor: 0, cloth: 0 }, record: B.II(), createdAt: 1, level: lv, jobLevel: 1, stats: B.zi(), stagesCleared: tier === "t1" ? [] : Object.keys(B.pt) };
      if (jl > 50) { const s = B.glastAdvancement(c); if (s) c.advancedJob = s.id; } c.jobLevel = Math.min(jl, B.Wi(job, c)); }
    c.autoBuild = { stats: true, talents: false, stars: false }; if (tier !== "t3") B.fillBuild(c);
    return c;
  };
  const dress = c => {
    const line = tier === "t3" ? job : T.boardLine?.(c)?.id ?? "", magic = /mage|wizard|sage|warlock|sorcerer|priest|acolyte|arch_bishop|soul/.test(job), bow = /archer|hunter|bard|ranger|minstrel|gunslinger|rebellion/.test(job);
    const base = c.inventory.find(i => i.uid === c.equipped.weapon), type = items[base.itemId].wtype, two = twoHanded(items[base.itemId]);
    const all = Object.values(items).filter(d => !d.starter && !d.season && usable(c, d)), power = d => (magic ? (d.base?.matk ?? 0) * 2 + (d.base?.atk ?? 0) * .1 : d.base?.atk ?? 0) + (d.base?.def ?? 0), attack = ["crit", "cd", "pierce", "area"]; let n = 0; c.equipped = {};
    for (const slot of ["weapon", "armor", "shield", "garment", "shoes", "head_top", "head_mid", "head_low", "acc1", "acc2"]) {
      const kind = slot.startsWith("acc") ? "acc" : slot, own = all.filter(d => d.slot === kind && (slot !== "weapon" || d.wtype === type)).sort((x, y) => power(x) - power(y)), best = own[Math.round((own.length - 1) * frac)];
      if (!best || slot === "shield" && two) continue;
      const item = { ...make(best.id, step > 3 ? 4 : 2), uid: "S" + slot, tier: ilv, refine: ilv, star: step > 3 ? 5 : 0, affixes: step < 2 ? [] : [{ stat: magic ? "int" : bow ? "dex" : "str", value: ilv }, { stat: attack[n % 4], value: .01 * ilv }, { stat: attack[(n + 1) % 4], value: .01 * ilv }, { stat: "hp", value: 5 * ilv }] };
      n++;
      const fit = step < 3 ? [] : Object.keys(cards).map(Number).filter(k => cards[k].compound === cardType(items[best.id].slot) && cards[k].bonuses?.length).sort((x, y) => (cards[y].tier ?? 0) - (cards[x].tier ?? 0) || x - y).slice(0, 12);
      item.cards = item.cards.map((_, i) => { const id = fit.length ? fit[(i * 5 + n * 7) % fit.length] : null; return id && L.gear.bossOf(id) === "mvp" ? null : id; });
      c.inventory.push(item); c.equipped[slot] = item.uid;
    }
  };
  async function fight(c, count, seconds) {
    const g = await L.battle(c, count), skills = L.tree.lit(c) ?? B.fillSkills(c, B.nativeTowerSkills(c, B.savedSkills(c)));
    L.reset(g, skills, step > 3 ? 6 : 3);
    for (const r of g.stats.ext.rules ?? []) if (r[0] === "hurt") r.splice(0, 2, "every", Math.max(1.5, r[1]) * 1.3); else if (r[0] === "kill") r.splice(0, 3, "every", r[1] * 1.5);
    const each = () => new Map([...g.dmgLog].map(([src, rows]) => [src, [...rows.values()].reduce((a, b) => a + b, 0)])), before = each(), x = g.origin.x;
    for (let i = 0; i < seconds * 20; i++) { if (i % 30 === 0) for (const w of g.weapons) w.onPlayerHit?.(g, g.labMobs[0]); g.origin.x = x + Math.abs(i % 40 - 20) * 5 - 50; g.stillTime = Math.min(g.stillTime, 2.5); L.run(g, .05); }
    const gain = [...each()].map(([src, v]) => [src, v - (before.get(src) ?? 0)]), total = gain.reduce((n, [, v]) => n + v, 0);
    return { dps: total / seconds, share: Object.fromEntries(gain.map(([src, v]) => [src, +(v / Math.max(1, total)).toFixed(3)]).filter(row => row[1] > .01)), hp: Math.round(g.stats.maxHp / (1 - g.stats.damageReduction)), skills };
  }
  const probe = build(), rows = [], keys = isNew ? T.treeState(probe).graph.data.routes.map(r => r.key) : tier === "t3" ? TREES[job].routes.map(r => r.key) : [...new Set(B.recommendedBuilds((() => { const c = build(); c.autoBuild = { stats: true, talents: true, stars: true }; B.fillBuild(c); return c; })()).map(b => b.plan))].slice(0, 3);
  for (const key of keys.length ? keys : [""]) {
    const c = build();
    if (isNew) { delete c.board; T.setPath(c, key); }
    else if (tier === "t3") { const { wheelNodes } = await at("tree/wheel.js"); T.switchTree(c, true); T.setStars(c, wheelNodes(job, key, jl), key); }
    else { c.autoBuild = { stats: true, talents: true, stars: true, plan: key }; B.fillBuild(c); }
    dress(c);
    const a = await fight(c, 1, 20), b = await fight(c, 8, 20);
    rows.push({ tier, job, jl, key, one: Math.round(a.dps), eight: Math.round(b.dps), hp: a.hp, skills: a.skills.join(" "), share: [a.share, b.share] });
  }
  return rows;
}
try {
  const pages = await Promise.all([0, 1, 2, 3, 4].map(i => lab.person("p" + i))), { out, isNew } = await pages[0].evaluate(list), todo = out.filter(r => tiers.split(",").includes(r[0]) && (!only.length || only.includes(r[1])));
  await Promise.all(pages.map(async page => { for (let next; next = todo.shift();) try { for (const row of await page.evaluate(one, [...next, isNew])) appendFileSync(file, JSON.stringify(row) + "\n"); } catch (e) { console.log(next.join(), e.message.slice(0, 400)); } }));
  if (lab.errors.length) console.log("errors", lab.errors.slice(0, 5));
} finally { await lab.close(); }
process.exit(0);
function compare(...files) {
  const group = file => { const map = new Map(); for (const r of readFileSync(file, "utf8").trim().split("\n").map(JSON.parse)) { const k = `${r.tier} ${r.job} ${r.jl}`; map.set(k, [...map.get(k) ?? [], r]); } return map; };
  const mean = list => Math.exp(list.reduce((s, v) => s + Math.log(Math.max(1, v)), 0) / list.length), score = r => Math.sqrt(Math.max(1, r.one) * Math.max(1, r.eight));
  const [old, now] = files.map(group);
  for (const [k, rows] of [...now].sort((a, b) => a[0].localeCompare(b[0]))) { const was = old.get(k); if (!was) continue; const x = of => (mean(rows.map(of)) / mean(was.map(of))).toFixed(2);
    console.log(k.padEnd(24), `平均 ${x(score)}`, `單體 ${x(r => r.one)}`, `八隻 ${x(r => r.eight)}`, `血量 ${x(r => r.hp)}`, rows.map(r => `${r.key} ${(score(r) / mean(was.map(score))).toFixed(2)}`).join(" ")); }
}
