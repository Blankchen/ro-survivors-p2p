// 傳奇特效的傷害試算：同一件裝備、同樣數值，有特效和沒特效的比值（單體 / 八隻）。
// 木樁不會死也不會打人，所以擊倒、閃避、受傷類的特效這裡只看得到代價。用法：node tests/legend-balance.mjs [三轉 id…]
import { openLab } from "./helpers/jobs-lab.mjs";

const named = process.argv.slice(2), jobs = named.length ? named : ["rune_knight", "warlock"];
const lab = await openLab();
try {
  await Promise.all(jobs.map(async job => {
    const page = await lab.person(job);
    const rows = await page.evaluate(async job => {
      const { LEGENDS, legendAffixes } = await import(new URL("extensions/content/items/legends.js", document.baseURI));
      const L = window.jobsLab, { items, usable } = L.gear, make = () => L.hero(job, { third: 0 });
      const plain = make(), best = await L.bestSet(plain, 1, 6);
      const total = game => { let sum = 0; for (const parts of game.dmgLog.values()) for (const v of parts.values()) sum += v; return sum; };
      const score = async c => { const out = []; for (const n of [1, 8]) { const game = await L.battle(c, n), before = total(game); L.measure(game, best.set, 40); out.push(total(game) - before); } return out; };
      // 每秒傷害是攻擊力的幾倍：爆發類特效的倍率照這個抓。
      const game = await L.battle(plain, 1), before = total(game), hits = [], native = game.damageEnemy;
      game.damageEnemy = function (e, ...rest) { const hp = e.hp; native.call(this, e, ...rest); hits.push([game.time, hp - e.hp]); };
      L.measure(game, best.set, 40);
      const rows = { set: best.set.join(","), perPower: Math.round((total(game) - before) / 40 / Math.max(game.stats.atk, game.stats.matk) * 10) / 10, casts: game.weapons.reduce((n, w) => n + (w.casts ?? 0), 0) / 40, heavy: 0 };
      const dps = (total(game) - before) / 40, tops = []; for (let at = 100; at < 140; at += 5) tops.push(Math.max(...hits.filter(([t]) => t >= at && t < at + 5).map(h => h[1])));
      rows.heavy = `${Math.round(tops.reduce((a, b) => a + b, 0) / tops.length / dps * 100)}% of 1 s, armor ${Math.round(game.stats.armor * 10) / 10}`;
      const wtype = items[plain.inventory.find(i => i.uid === plain.equipped.weapon)?.itemId]?.wtype;
      const wear = (list, on) => {
        const c = make();
        for (const legend of list) {
          const def = items[legend.itemId], slot = def.slot === "acc" ? c.equipped.acc1?.startsWith("L") ? "acc2" : "acc1" : def.slot;
          const affixes = legendAffixes(legend, 6), inst = { ...L.gear.make(legend.itemId, 5), uid: `L${legend.itemId}`, quality: 5, tier: 6, affixes: on ? affixes : affixes.toReversed() };
          c.inventory.push(inst); c.equipped[slot] = inst.uid;
        }
        return c;
      };
      const usableList = LEGENDS.filter(l => usable(plain, items[l.itemId]) && (items[l.itemId].slot !== "weapon" || items[l.itemId].wtype === wtype));
      const seen = new Set(), all = usableList.filter(l => { const s = items[l.itemId].slot; if (s !== "acc" && seen.has(s)) return false; seen.add(s); return true; }).filter((l, i, a) => items[l.itemId].slot !== "acc" || a.filter(x => items[x.itemId].slot === "acc").indexOf(l) < 2);
      for (const [name, list] of [...usableList.map(l => [l.name[1], [l]]), [`整身 ${all.map(l => l.name[1]).join("")}`, all]]) {
        const off = await score(wear(list, false)), on = await score(wear(list, true));
        rows[name] = on.map((v, i) => Math.round(v / off[i] * 100) / 100).join(" / ");
      }
      return rows;
    }, job);
    console.log(job, JSON.stringify(rows, null, 1));
  }));
  console.log("errors", lab.errors);
} finally { await lab.close(); }
