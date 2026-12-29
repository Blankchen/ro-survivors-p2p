// 各轉招式跨職業比較：滿級、同一套裝備、沒有技能詞條，每招在單體與八隻標靶上的每秒傷害。
//   node tests/tier-balance.mjs [職業…] [--ends=ab]  每招印一行 JSON：{ job, tier, skill, end, one, eight }
// 「一轉的招式」只跟別的職業的一轉招式比，二轉、三轉也一樣；三個階級之間本來就該有高低。整理與改寫倍率用 tests/tier-tune.mjs。
// 會追加別招的打法自己單獨量，追加出來的傷害都算在它頭上；其他的六招一組。
// 標靶不會死也不會還手，擊倒、挨打才發動的打法這裡量不到。
import { openLab } from "./helpers/jobs-lab.mjs";
const args = process.argv.slice(2), only = args.filter(a => !a.startsWith("--")), ends = args.find(a => a.startsWith("--ends="))?.slice(7) ?? "a";
const content = "../ro-survivors-frontend-2026-12-02/extensions/content/tree/", { WHEELS, KIT_SIZE } = await import(content + "wheel.js"), { TREES } = await import(content + "data.js"), { tierOf } = await import("./helpers/tier-power.mjs"), { skillsInRule } = await import(content + "../jobs/rules.js");
const lab = await openLab(), todo = [];
for (const job of Object.keys(WHEELS).filter(id => !only.length || only.includes(id))) for (const tier of [1, 2, 3]) {
  const list = TREES[job].skills.filter(row => row[3].includes("d") && tierOf(job, row[2]) === tier).map(row => row[2]);
  for (const end of ends) {
    const chained = id => TREES[job].skills.find(row => row[2] === id)[end === "b" ? 5 : 4].slice(2).some(rule => skillsInRule(rule).some(other => other !== id)), group = list.filter(id => !chained(id));
    for (const id of list.filter(chained)) todo.push([job, tier, [id], end]);
    for (let i = 0; i < group.length; i += KIT_SIZE) todo.push([job, tier, group.slice(i, i + KIT_SIZE), end]);
  }
}
async function inPage([job, tier, ids, end]) {
  const at = name => import(new URL("extensions/content/" + name, document.baseURI));
  const { TREES, routeNodes } = await at("tree/chart.js"), { STYLES, give } = await at("tree/styles.js"), { wheelNodes } = await at("tree/wheel.js"), level = 70;
  const L = window.jobsLab, { items, cards, usable, twoHanded, make, cardType } = L.gear, magic = ["warlock", "arch_bishop", "sorcerer", "soul_reaper"].includes(job), bow = ["ranger", "minstrel", "rebellion"].includes(job), out = [];
  const dress = (c, main) => {
    const base = c.inventory.find(i => i.uid === c.equipped.weapon), type = items[base.itemId].wtype, two = twoHanded(items[base.itemId]);
    const all = Object.values(items).filter(d => !d.starter && !d.season && usable(c, d)), power = d => (magic ? (d.base?.matk ?? 0) * 2 + (d.base?.atk ?? 0) * .1 : d.base?.atk ?? 0) + (d.base?.def ?? 0);
    const attack = ["crit", "cd", "pierce", "area"]; let n = 0; c.equipped = {};
    for (const slot of ["weapon", "armor", "shield", "garment", "shoes", "head_top", "head_mid", "head_low", "acc1", "acc2"]) {
      const kind = slot.startsWith("acc") ? "acc" : slot, best = all.filter(d => d.slot === kind && (slot !== "weapon" || d.wtype === type)).sort((x, y) => power(y) - power(x))[0];
      if (!best || slot === "shield" && two) continue;
      const item = { ...make(best.id, 4), uid: "S" + slot, quality: 4, tier: 7, refine: 7, star: 5, affixes: [{ stat: magic ? "int" : bow ? "dex" : "str", value: 7 }, { stat: attack[n % 4], value: .07 }, { stat: attack[(n + 1) % 4], value: .07 }, { stat: "hp", value: 35 }] };
      n++;
      const fit = Object.keys(cards).map(Number).filter(k => cards[k].compound === cardType(items[best.id].slot) && cards[k].bonuses?.length).sort((x, y) => (cards[y].tier ?? 0) - (cards[x].tier ?? 0) || x - y).slice(0, 12);
      item.cards = item.cards.map((_, i) => fit.length ? fit[(i * 5 + n * 7) % fit.length] : null);
      c.inventory.push(item); c.equipped[slot] = item.uid;
    }
  };
  async function fight(c, count, seconds) {
    const g = await L.battle(c, count);
    // 場內選招的職業進場時還沒有招式，直接帶齊這條流派。
    const skills = L.tree.lit(c) ?? c.runSkills.filter(id => new Set([...g.loadout.learned, ...g.loadout.advancedCatalog ?? []]).has(id)).slice(0, g.maxSkills);
    L.reset(g, skills, 6);
    for (const r of g.stats.ext.rules ?? []) if (r[0] === "hurt") r.splice(0, 2, "every", Math.max(1.5, r[1]) * 1.3); else if (r[0] === "kill") { r.splice(0, 3, "every", r[1] * 1.5); }
    const sum = () => Object.fromEntries([...g.dmgLog].map(([src, rows]) => [src, [...rows.values()].reduce((a, b) => a + b, 0)])), before = sum(), x = g.origin.x;
    for (let i = 0; i < seconds * 20; i++) { if (i % 30 === 0) for (const w of g.weapons) w.onPlayerHit?.(g, g.labMobs[0]); g.origin.x = x + Math.abs(i % 40 - 20) * 5 - 50; g.stillTime = Math.min(g.stillTime, 2.5); L.run(g, .05); }
    const rows = Object.entries(sum()).map(([k, v]) => [k, (v - (before[k] ?? 0)) / seconds]).sort((a, b) => b[1] - a[1]);
    return { total: rows.reduce((a, r) => a + r[1], 0), rows, skills };
  }
  const c = L.hero(job, { third: 0 }), route = TREES[job].routes[0].key; c.thirdJob.level = level;
  L.tree.switchTree(c, true);
  L.tree.setStars(c, [], route);
  if (!L.tree.setKit(c, ids.map(id => [id, end]))) throw Error(`帶不了：${job} ${ids}`);
  dress(c);
  for (const i of c.inventory) i.cards = i.cards.map(id => id && L.gear.bossOf(id) === "mvp" ? null : id);
  const [one, eight] = [Object.fromEntries((await fight(c, 1, 30)).rows), Object.fromEntries((await fight(c, 8, 30)).rows)];
  const sum = (rows, id) => Math.round(ids.length > 1 ? rows[id] ?? 0 : Object.entries(rows).reduce((n, [src, v]) => src === "otros" || src.startsWith("atk_") ? n : n + v, 0));
  for (const id of ids) out.push({ job, tier, skill: id, end, one: sum(one, id), eight: sum(eight, id) });
  return out;
}
try {
  await Promise.all(Array.from({ length: Math.min(6, todo.length) }, async (_, i) => { const page = await lab.person("p" + i); for (let next; next = todo.shift();) for (const row of await page.evaluate(inPage, next)) console.log(JSON.stringify(row)); }));
  if (lab.errors.length) { console.error("errors", lab.errors); process.exitCode = 1; }
} finally { await lab.close(); }
