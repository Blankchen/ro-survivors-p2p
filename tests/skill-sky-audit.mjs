// 天賦樹技能稽核：各自點亮全部職業的每一招，實際放一次；不能出錯，攻擊技能要打得出傷害。用法：node tests/skill-sky-audit.mjs [knight 三轉 id]
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";
const job = process.argv[2] ?? "rune_knight", part = Number(process.argv[3] ?? 0), of = Number(process.argv[4] ?? 1);
const lab = await openLab();
try {
  const page = await lab.person("sky");
  const result = await page.evaluate(async ({ job, part, of }) => {
    const C = await import(new URL("extensions/content/star/chart.js", document.baseURI)), L = jobsLab, c = L.hero(job, { third: 0 }), all = L.sky().flatMap(row => row.skills.map(id => ({ id, tier: row.tier, line: row.line }))), out = { total: all.length, bad: [], none: [], hits: {} };
    const game = await L.battle(c, 6);
    for (const { id } of all.filter((_, i) => i % of === part)) {
      c.skillTree = { v: 1, nodes: [], asc: [0, 0, 0] }; if (C.nodeOf(id)) C.take(c, id);
      try {
        const load = L.loadout(c);
        if (!load.learned.includes(id) && !L.native(c).includes(id)) out.bad.push(`${id}: not granted`);
        game.loadout = load;
        L.reset(game, [id], 0);
        const seen = game.dmgLog.get(id) ? [...game.dmgLog.get(id).values()].reduce((a, b) => a + b, 0) : 0, weapon = game.weapons.find(w => w.id === id);
        weapon.timer = 0; L.run(game, 9);
        const dealt = Math.round(([...(game.dmgLog.get(id)?.values() ?? [])].reduce((a, b) => a + b, 0) - seen) / 9);
        out.hits[id] = dealt;
        if (!weapon.casts) out.none.push(`${id}: never cast`);
        else if (!dealt && !["buff", "control"].includes(weapon.type)) out.none.push(`${id} (${weapon.type}): no damage`);
      } catch (error) { out.bad.push(`${id}: ${error.stack.split("\n").slice(0, 3).join(" ")}`); }
    }
    return out;
  }, { job, part, of });
  console.log(job, "total", result.total, "\nBAD", result.bad, "\nNONE", result.none);
  const top = Object.entries(result.hits).sort((a, b) => b[1] - a[1]); console.log("TOP", top.slice(0, 14).join(" | "), "\nmedian", top.filter(x => x[1]).at(top.filter(x => x[1]).length >> 1));
  assert.deepEqual(result.bad, []); assert.deepEqual(lab.errors, []);
} finally { await lab.close(); }
