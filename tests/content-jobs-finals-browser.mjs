// 每條分支的四個終極天賦在真的遊戲裡各試一次：node tests/content-jobs-finals-browser.mjs <職業 ID…>
// 同一個角色只差那一點天賦，比較有沒有發生該終極天賦說的事。
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";

const ids = process.argv.slice(2);
if (!ids.length) throw Error("用法：node tests/content-jobs-finals-browser.mjs <職業 ID…>");
const lab = await openLab(), failed = [];
try {
  const page = await lab.person();
  for (const id of ids) for (const branch of [0, 1, 2]) for (const row of await page.evaluate(async ([id, branch]) => {
    const rows = [], def = jobsLab.jobs.thirdDefs.get(id);
    for (const path of ["a", "b"]) {
      const results = [];
      for (const without of [true, false]) {
        const hero = jobsLab.hero(id, { third: branch, picks: [path, path] });
        const finals = def.branches[branch].nodes.filter(n => n.key.endsWith("f") && hero.thirdJob.talents[n.id]);
        if (finals.length !== 2) throw Error(`${id} ${branch}${path}: ${finals.length} finals`);
        if (without) for (const n of finals) delete hero.thirdJob.talents[n.id];
        const game = await jobsLab.battle(hero, 6);
        for (const n of finals) results.push([n, trial(game, n)]);
      }
      const half = results.length / 2;
      for (let i = 0; i < half; i++) rows.push({ kind: results[i][0].kind, zh: results[i][0].zh, skill: results[i][0].skill.zh, off: results[i][1], on: results[i + half][1] });
    }
    return rows;

    /** 回傳一個數字，終極天賦有作用時會明顯變大。 */
    function trial(game, node) {
      const skill = node.skill.id, hits = [], native = game.damageEnemy;
      jobsLab.reset(game, [skill], 0);
      const cast = game.weapons.find(w => w.id === skill), stats = game.stats;
      stats.doubleChance = 0; stats.critChance = -9; game.recomputeStats = () => {};
      game.damageEnemy = function (e, d, o) { const hp = e.hp, r = native.call(this, e, d, o); if (o.src === skill) hits.push({ e, part: o.part, dealt: Math.max(0, hp - e.hp), stun: e.stunUntil > game.time }); return r; };
      const sum = keep => hits.filter(keep).reduce((n, h) => n + h.dealt, 0), once = seconds => { cast.timer = 0; jobsLab.run(game, seconds); };
      // 法球、精靈這類不是增益狀態的技能：放一次就好，看總共打了幾下。
      const alone = () => { if ([...game.buffs.values()].some(b => b.skill === skill)) return -Infinity; cast.timer = 1e9; jobsLab.run(game, 40); return hits.length; };
      try {
        switch (node.kind) {
          case "heavy": once(2); return sum(h => !h.part);
          case "more": once(2); return hits.filter(h => !h.part).length;
          case "quick": return 100 / cast.finalCooldown(game);
          case "echo": once(node.skill.castTime ? 1 + node.skill.castTime * 1.5 : 1); // 要唸咒的技能落下得比較晚
            return hits.filter(h => !h.part).length;
          case "long": { once(0.1); return Math.max(...[...game.buffs.values()].filter(b => b.skill === skill && !b.charges).map(b => b.until - game.time), alone()); }
          case "empower": once(0.5); return 1 + game.buffValue("damage");
          case "control": once(2); return new Set(hits.filter(h => h.stun).map(h => h.e)).size;
          case "chain": once(2); return hits.filter(h => h.part === "Rebote").length;
          case "field": once(5); return hits.filter(h => h.part === "Zona").length;
          case "leech": { game.hp = 1; cast.timer = 0; jobsLab.run(game, 0.8, false); return game.hp; }
          case "execute": { for (const e of game.labMobs) e.hp = e.maxHp * 0.15; cast.timer = 0; jobsLab.run(game, 0.8, false); return game.labMobs.filter(e => e.dead).length; }
          case "refresh": { for (const e of game.labMobs) e.hp = 10; cast.timer = 0; const before = cast.casts; jobsLab.run(game, 0.8, false); return cast.casts - before + (cast.timer < 1); } // 冷卻完成就會立刻再放一次；敵人全倒時沒有目標，改看冷卻是否縮短
          case "auto": { cast.timer = 1e9; const random = Math.random; Math.random = () => 0.05; try { jobsLab.run(game, 4); } finally { Math.random = random; } return hits.length; } // 只靠普通攻擊觸發
          default: throw Error(node.kind);
        }
      } finally { delete game.damageEnemy; delete game.recomputeStats; }
    }
  }, [id, branch])) {
    const works = row.on > row.off * 1.1;
    if (!works) failed.push(`${id} ${row.zh}`);
    console.log(works ? "OK  " : "FAIL", id, branch, row.skill, `${row.zh}（${row.kind}）`, `${Math.round(row.off * 100) / 100} → ${Math.round(row.on * 100) / 100}`);
  }
  assert.deepEqual(failed, [], "沒有作用的終極天賦");
  assert.deepEqual(lab.errors, []);
} finally { await lab.close(); }
