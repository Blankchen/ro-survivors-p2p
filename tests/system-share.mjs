// 各養成系統各貢獻多少傷害：全部配好的滿級角色，一次拿掉一套，量傷害剩幾成（單體 / 八隻）。
//   node tests/system-share.mjs rune_knight [--relics 改成每件聖物單獨換上，有特效和沒特效各一次]
import { openLab } from "./helpers/jobs-lab.mjs";
const job = process.argv[2] ?? "rune_knight", lab = await openLab();
try {
  const page = await lab.person(job);
  console.log(job, JSON.stringify(await page.evaluate(async ([job, single]) => {
    const at = name => import(new URL("extensions/content/" + name, document.baseURI));
    const { recommendedBuilds, applyRecommended } = await at("star/recommended.js"), { LEGENDS, legendAffixes } = await at("items/legends.js"), { nodeIcon } = await at("star/art.js");
    const L = window.jobsLab, { items, cards, usable, twoHanded, make: piece, cardType } = L.gear, magic = ["warlock", "sorcerer", "arch_bishop", "soul_reaper"].includes(job);
    const build = (off = "", plus = "") => {
      const c = L.hero(job, { third: 0 }), list = recommendedBuilds(c), b = list.find(x => x.use === "boss") ?? list[0];
      applyRecommended(c, b, () => Object.keys(L.skills));
      const main = c.starChart.main, base = c.inventory.find(i => i.uid === c.equipped.weapon), type = items[base.itemId].wtype;
      const all = Object.values(items).filter(d => !d.starter && !d.season && usable(c, d)), power = d => (magic ? (d.base?.matk ?? 0) * 2 + (d.base?.atk ?? 0) * .1 : d.base?.atk ?? 0) + (d.base?.def ?? 0);
      const gear = {}; for (const slot of ["weapon", "armor", "shield", "garment", "shoes", "head_top", "head_mid", "head_low", "acc"]) {
        const best = all.filter(d => d.slot === slot && (slot !== "weapon" || d.wtype === type)).sort((x, y) => power(y) - power(x))[0];
        if (best && !(slot === "shield" && twoHanded(items[base.itemId]))) for (const s of slot === "acc" ? ["acc1", "acc2"] : [slot]) gear[s] = best;
      }
      const attack = ["crit", "cd", "pierce", "area"], stat = magic ? "int" : "str"; let n = 0; c.equipped = {};
      const relics = plus ? LEGENDS.filter(l => usable(c, items[l.itemId]) && (plus === "relic" || plus.endsWith(l.name[1]))) : [], used = new Set();
      for (const [slot, def] of Object.entries(gear)) {
        const relic = relics.find(l => items[l.itemId].slot === def.slot && (slot !== "weapon" || items[l.itemId].wtype === type) && !used.has(l)); if (relic) used.add(relic);
        const id = relic?.itemId ?? def.id, item = { ...piece(id, relic ? 5 : 4), uid: "S" + slot, quality: relic ? 5 : 4, tier: 7, refine: off === "refine" ? 0 : 7, star: off === "refine" ? 0 : 5,
          affixes: relic ? (plus.startsWith("無特效") ? legendAffixes(relic, 7).toReversed() : legendAffixes(relic, 7)) : off === "affix" ? [] : [{ stat, value: 7 }, { stat: attack[n % 4], value: .07 }, { stat: attack[(n + 1) % 4], value: .07 }, { stat: "hp", value: 35 }, { stat: "skill", skill: main, value: .15 }] };
        n++;
        if (off !== "card") { const fit = Object.keys(cards).map(Number).filter(k => cards[k].compound === cardType(items[id].slot) && cards[k].bonuses?.length).sort((x, y) => (cards[y].tier ?? 0) - (cards[x].tier ?? 0) || x - y).slice(0, 12); item.cards = item.cards.map((_, i) => fit.length ? fit[(i * 5 + n * 7) % fit.length] : null); } else item.cards = item.cards.map(() => null);
        c.inventory.push(item); c.equipped[slot] = item.uid;
      }
      if (off === "crit") for (const i of c.inventory) if (i.uid[0] === "S") i.affixes = i.affixes.map(a => a.stat === "crit" ? { stat: "area", value: .07 } : a).filter((a, k, l) => l.findIndex(x => x.stat === a.stat) === k);
      if (off === "star") c.starChart = { ...c.starChart, nodes: [] };
      if (off === "gems") c.starChart = { ...c.starChart, supports: [] };
      if (off === "ascend") c.thirdJob = { ...c.thirdJob, ascend: [] };
      if (off === "third") c.thirdJob = { ...c.thirdJob, talents: {}, ascend: [] };
      if (off === "second") c.talents = {};
      return [c, b.skills];
    };
    const total = g => { let s = 0; for (const p of g.dmgLog.values()) for (const v of p.values()) s += v; return s; };
    const score = async (off, plus, picks = 6) => { const out = []; for (const n of [1, 8]) { const [c, skills] = build(off, plus), g = await L.battle(c, n); const set = skills.filter(id => L.skills[id]?.kind === "weapon" && (g.loadout.learned.includes(id) || g.loadout.advancedCatalog?.includes(id))).slice(0, g.maxSkills); L.reset(g, set, picks); const before = total(g); L.run(g, 40); out.push((total(g) - before) / 40); if (!off && !plus && n === 1 && picks === 6) out.set = [set.length, c.inventory.flatMap(i => i.cards ?? []).filter(Boolean).length]; } return out; };
    const full = await score(), rows = { full: full.map(Math.round), 技能數與卡片數: full.set };
    const each = LEGENDS.filter(l => usable(L.hero(job, { third: 0 }), items[l.itemId])).map(l => l.name[1]);
    for (const [name, ...args] of single ? each.flatMap(n => [[n, "", n], ["無特效" + n, "", "無特效" + n]]) : [["場內選卡", "", "", 0], ["強化", "refine"], ["詞條", "affix"], ["卡片", "card"], ["一二轉天賦", "second"], ["三轉天賦與技能", "third"], ["昇華", "ascend"], ["星盤", "star"], ["輔助寶石", "gems"], ["換上聖物", "", "relic"]]) { const v = await score(...args); rows[name] = v.map((x, i) => (args[1] ? x / full[i] : full[i] / x).toFixed(2)).join(" / "); }
    return rows;
  }, [job, process.argv.includes("--relics")]), null, 1));
  console.log("errors", lab.errors);
} finally { await lab.close(); }
