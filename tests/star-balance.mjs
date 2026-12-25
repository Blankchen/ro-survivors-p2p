// 天賦樹平衡：量新制或舊制的每秒傷害、HP 與減傷。用法：node tests/star-balance.mjs new|old 三轉id,三轉id
import { openLab } from "./helpers/jobs-lab.mjs";
const jobs = process.argv[3].split(","), lab = await openLab(process.argv[2] === "old" ? { rules: { skillTree: false } } : {});
try { const p = await lab.person("b");
 for (const job of jobs) console.log(process.argv[2], job, await p.evaluate(async job => { const L = jobsLab, c = L.hero(job, { third: 0 }), def = L.jobs.thirdDefs.get(job);
  const g = await L.battle(c, 6), load = g.loadout, second = L.sky().filter(r => r.job === c.job && r.tier === 2)[0]?.skills ?? [], ids = [...def.branches[0].skills.map(s => s.id), ...second.slice(0, 4)].filter(id => L.skills[id].type !== "buff" && load.learned.includes(id)).slice(0, 4);
  const six = Math.round(L.measure(g, ids, 25)); L.reset(g, ids); const s = g.stats, base = Math.round(L.measure(g, [], 15));
  const own = [def.branches[0].skills[0].id], solo = Math.round(L.measure(g, own, 20));
  return JSON.stringify({ ids: ids.length, six, solo, base, hp: Math.round(s.maxHp), red: +s.damageReduction.toFixed(2), mult: +s.damageMult.toFixed(2), haste: +(s.haste ?? 0).toFixed(2), crit: +s.critChance.toFixed(2), critX: +s.critMult.toFixed(2) }); }, job));
} catch (e) { console.log(e.message.slice(0, 500)); } finally { console.log(lab.errors.slice(0, 2)); await lab.close(); }
