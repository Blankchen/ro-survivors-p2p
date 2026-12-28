// 天賦星盤與套卡的輸出量測：滿級、同一套裝備，和舊星盤的同一條流派比單體與八隻的傷害。
//   node tests/style-balance.mjs [warlock|guillotine_cross] [流派]
// 每一列是「多了這個效果」和沒有時的比例；擊倒、挨打才發動的效果這裡量不到（標靶不會死也不會還手），要看 content-balance。
import { openLab } from "./helpers/jobs-lab.mjs";
const only = process.argv.includes("--wheel"), args = process.argv.slice(2).filter(a => !a.startsWith("--")), { WHEELS } = await import("../ro-survivors-frontend-2026-12-02/extensions/content/tree/wheel.js"), { STYLES } = await import("../ro-survivors-frontend-2026-12-02/extensions/content/tree/styles.js"), { TREES } = await import("../ro-survivors-frontend-2026-12-02/extensions/content/tree/data.js");
const lab = await openLab(), todo = [];
for (const job of Object.keys(WHEELS).filter(id => !args.length || args.includes(id))) {
  const routes = TREES[job].routes.map(r => r.key).filter(key => args.length < 2 || args.includes(key));
  for (const route of routes) todo.push(...["classic", "none", "wheel"].filter(kind => !only || kind === "wheel").map(kind => [job, route, kind]));
  if (only) continue;
  const route = routes.at(-1); // 雷霆與靈魂毀滅打得密，量起來最穩
  for (const tag of WHEELS[job].arms) todo.push([job, route, "arm", tag]);
  if (args.length) for (const tag of Object.keys(STYLES)) for (const kind of ["2", "4", "6", "core"]) todo.push([job, route, kind, tag]);
}
async function inPage([job, route, kind, tag]) {
  const at = name => import(new URL("extensions/content/" + name, document.baseURI));
  const { TREES, routeNodes } = await at("tree/chart.js"), { STYLES, give } = await at("tree/styles.js"), { pathKit, wheelNodes } = await at("tree/wheel.js"), level = 70;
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
  async function fight(c, count, seconds) {
    const g = await L.battle(c, count);
    // 場內選招的職業進場時還沒有招式，直接帶齊這條流派。
    if (g.paths?.build) { g.paths.build(pathKit(job, route)); g.recomputeStats(); }
    const skills = L.tree.lit(c) ?? c.runSkills.filter(id => new Set([...g.loadout.learned, ...g.loadout.advancedCatalog ?? []]).has(id)).slice(0, g.maxSkills);
    L.reset(g, skills, 6);
    for (const r of g.stats.ext.rules ?? []) if (r[0] === "hurt") r.splice(0, 2, "every", Math.max(1.5, r[1]) * 1.3); else if (r[0] === "kill") { r.splice(0, 3, "every", r[1] * 1.5); }
    const sum = () => Object.fromEntries([...g.dmgLog].map(([src, rows]) => [src, [...rows.values()].reduce((a, b) => a + b, 0)])), before = sum(), x = g.origin.x;
    for (let i = 0; i < seconds * 20; i++) { if (i % 30 === 0) for (const w of g.weapons) w.onPlayerHit?.(g, g.labMobs[0]); g.origin.x = x + Math.abs(i % 40 - 20) * 5 - 50; g.stillTime = Math.min(g.stillTime, 2.5); L.run(g, .05); }
    const rows = Object.entries(sum()).map(([k, v]) => [k, (v - (before[k] ?? 0)) / seconds]).sort((a, b) => b[1] - a[1]);
    return { total: rows.reduce((a, r) => a + r[1], 0), rows, skills };
  }
  const c = L.hero(job, { third: 0 }), main = TREES[job].routes.find(r => r.key === route).targets[0].slice(0, -2); c.thirdJob.level = level;
  L.tree.switchTree(c, true);
  if (kind === "classic") { L.tree.setClassic(c, true); L.tree.setStars(c, routeNodes(job, route, level)); }
  else L.tree.setStars(c, kind === "wheel" ? wheelNodes(job, route, level) : kind === "arm" ? ["1", "2", "a", "3", "b", "4", "k"].map(k => `${tag}.${k}`) : [], route);
  dress(c, main);
  for (const i of c.inventory) i.cards = i.cards.map(id => id && L.gear.bossOf(id) === "mvp" ? null : id);
  if (tag && kind !== "arm") {
    // 套卡效果直接加在能力上，不受手上有哪些卡影響。6 張包含 2、4 張。
    const parts = kind === "core" ? [STYLES[tag].core] : ["2", "4", "6"].filter(n => n <= kind).map(n => STYLES[tag].set[n]), battle = L.battle;
    L.battle = async (...a) => { const g = await battle(...a), apply = g.loadout.applyStats; g.loadout.applyStats = function (s) { apply.call(this, s); for (const p of parts) give(s, p); }; g.recomputeStats(); return g; };
  }
  const got = []; for (const n of [1, 8]) got.push((await fight(c, n, 30)).total);
  return got;
}
try {
  const base = {}, rows = [];
  await Promise.all(Array.from({ length: 8 }, async (_, i) => { const page = await lab.person("p" + i); for (let next; next = todo.shift();) rows.push([next, await page.evaluate(inPage, next)]); }));
  for (const [[job, route, kind], got] of rows) if (kind === "none") base[job + route] = got;
  for (const [[job, route, kind, tag], got] of rows.sort((a, b) => a[0].join().localeCompare(b[0].join()))) console.log(`${job} ${route} ${tag ?? ""} ${kind}`.padEnd(44), got.map(v => (v / 1e6).toFixed(2) + "M").join(" / "), got.map((v, i) => (v / (base[job + route]?.[i] ?? 1e6)).toFixed(2)).join(" / "));
  if (lab.errors.length) { console.log("errors", lab.errors); process.exitCode = 1; }
} finally { await lab.close(); }
