// 三轉昇華稽核：每個職業的每個昇華真的觸發、不出錯，並量測對傷害的影響；輔助寶石同樣逐顆量。用法：node tests/ascend-audit.mjs [第幾份] [共幾份]
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";
const part = Number(process.argv[2] ?? 0), of = Number(process.argv[3] ?? 1), lab = await openLab();
try {
  const page = await lab.person("ascend");
  const out = await page.evaluate(async ({ part, of }) => {
    const L = jobsLab, base = new URL("extensions/content/", document.baseURI), A = await import(new URL("jobs/ascend.js", base)), S = await import(new URL("star/supports.js", base)), rows = [], bad = [], gems = [];
    for (const [id, def] of [...L.jobs.thirdDefs].sort(([a], [b]) => a < b ? -1 : 1).filter((_, i) => i % of === part)) {
      if (A.ASCENDANCIES[id]?.length !== 4) { bad.push(`${id}: 4 choices`); continue; }
      const c = L.hero(id, { third: 0 }), game = await L.battle(c, 6), carried = [...new Set(def.branches.flatMap(b => b.skills.map(s => s.id)))];
      const arm = ascend => { c.thirdJob.ascend = ascend; game.loadout = L.loadout(c); return game; };
      const dps = () => Math.round(L.measure(game, carried, 25));
      arm([]); const plain = dps(), alone = {};
      for (const [key] of A.ASCENDANCIES[id]) { arm([key]); alone[key] = dps(); }
      for (const [key, zh, , ...rules] of A.ASCENDANCIES[id]) {
        for (const text of rules.flat(2)) if (typeof text === "string" && !["after", "every", "hurt", "kill", "basic", "spread", "expose", "skill", "stats"].includes(text) && !L.skills[A.skillId(text)]) bad.push(`${id}.${key}: no skill ${text}`);
        c.thirdJob.ascend = [key]; const value = alone[key], note = [];
        for (const rule of rules) {
          const kind = rule[0], cast = { after: 2, every: 2, hurt: 2, kill: 3, basic: 2 }[kind];
          if (!cast) continue;
          // 只帶觸發用的招式，追加的招式不帶，確認沒帶也放得出來。
          const free = A.skillId(rule[cast]), trigger = kind === "after" ? [A.skillId(rule[1])] : [], native = L.skills[free].create, made = [];
          L.skills[free].create = () => { const w = native(), fire = w.fireBoosted; w.fireBoosted = function (...a) { made.push(a[2]); return fire.apply(this, a); }; return w; };
          try {
            const clean = await L.battle(c, 6); clean.loadout = L.loadout(c); L.reset(clean, trigger);
            for (let i = 0; i < 6; i++) {
              if (kind === "hurt") { delete clean.hurtPlayer; clean.hurtPlayer(5, clean.labMobs[1]); }
              if (kind === "kill") { const e = clean.spawnEnemy("poring", 1, false, { x: clean.player.x + 60, y: clean.player.y }); clean.damageEnemy(e, 1e9, { src: "bash" }); }
              L.run(clean, 4);
            }
            note.push(`${kind}×${made.length}`);
            if (!made.length) bad.push(`${id}.${key}: ${kind} never cast ${free}`);
          } catch (e) { bad.push(`${id}.${key}: ${e.stack.split("\n").slice(0, 3).join(" ")}`); } finally { L.skills[free].create = native; }
        }
        rows.push(`${id} ${zh} ${(value / plain).toFixed(2)} ${note}`);
      }
      const keys = A.ASCENDANCIES[id].map(r => r[0]); let best = 0; const g2 = await L.battle(c, 6); c.thirdJob.ascend = []; g2.loadout = L.loadout(c); const short = L.measure(g2, carried, 12);
      for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) { c.thirdJob.ascend = [keys[i], keys[j]]; g2.loadout = L.loadout(c); best = Math.max(best, L.measure(g2, carried, 12)); }
      rows.push(`${id} ＝最強兩個 ${(best / short).toFixed(2)} （原 ${plain}）`);
      // 輔助寶石：主修第一招
      c.thirdJob.ascend = []; const main = def.branches[0].skills.find(s => s.damage)?.id ?? def.branches[1].skills[0].id, line = [];
      const solo = supports => { c.starChart = { v: 1, main, supports }; g2.loadout = L.loadout(c); const n = L.measure(g2, [main], 20); return n; };
      const none = solo([]) - L.measure(g2, [], 20) || 1, floor = L.measure(g2, [], 20);
      for (const s of S.SUPPORTS) { c.starChart = { v: 1, main, supports: [s.id] }; if (S.activeSupports(c, main).length) line.push(`${s.zh}${((solo([s.id]) - floor) / none).toFixed(2)}`); }
      const pairs = ["heavy", "focus", "multi", "bleed", "twice", "chain"]; let top = 0, which = "";
      for (const a of pairs) for (const b of pairs) for (const d of pairs) if (a < b && b < d) { const list = [a, b, d]; c.starChart = { v: 1, main, supports: list }; if (S.activeSupports(c, main).length < 3) continue; const n = (solo(list) - floor) / none; if (n > top) { top = n; which = list.join("+"); } }
      gems.push(`${main}: ${line.join(" ")} ｜三顆最強 ${which} ${top.toFixed(2)}`);
    }
    return { rows, bad, gems };
  }, { part, of });
  console.log(out.rows.join("\n")); console.log(out.gems.join("\n")); console.log("BAD", out.bad);
  assert.deepEqual(out.bad, []); assert.deepEqual(lab.errors, []); console.log("PASS");
} finally { await lab.close(); }
