// 影狼／朧、叛亂者、超級初心者：每條分支的四個終極天賦、男女差異、舊符咒不疊加。
//   node tests/content-jobs-expanded-browser.mjs [職業]          檢查（一次跑一個職業約 1～3 分鐘）
//   node tests/content-jobs-expanded-browser.mjs [職業] --shots  只存每招三個時間點的畫面到 test-results/
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";

const args = process.argv.slice(2), shots = args.includes("--shots");
const jobs = args.filter(a => !a.startsWith("--")), list = jobs.length ? jobs : ["kagerou", "rebellion", "super_novice"];
const lab = await openLab({ rules: { skipStory: false, openAll: false } });
try {
  const page = await lab.person();
  // 記錄一招在 seconds 秒內的傷害，依「直接命中、餘波、彈射、處決」分開。
  await page.evaluate(() => {
    window.trace = (game, skill, { seconds = 3, cards = 0, prepare, hold = true } = {}) => {
      jobsLab.reset(game, [skill], cards);
      const weapon = game.weapons.find(w => w.id === skill), native = game.damageEnemy, parts = {}, casts = [];
      weapon.timer = 0;
      game.stats.doubleChance = 0; // 隨機的連續施放會蓋過「必定連續施放」的差別
      game.stats.critChance = 0; // 只打兩三下的技能，暴擊與否會蓋過傷害天賦的差別
      prepare?.(game, weapon);
      game.damageEnemy = function (e, d, o) {
        const hp = e.hp, r = native.call(this, e, d, o);
        if (o.src === skill) { const p = parts[o.part ?? "hit"] ??= { n: 0, sum: 0 }; p.n++; p.sum += Math.max(0, hp - e.hp); }
        return r;
      };
      const fire = weapon.fire;
      weapon.fire = function (g, ...rest) { const ok = fire.call(this, g, ...rest); if (ok !== false) casts.push(g.time); return ok; };
      try { jobsLab.run(game, seconds, hold); } finally { delete game.damageEnemy; }
      return { parts, casts: casts.length, first: casts[0], second: casts[1], cooldown: weapon.finalCooldown(game), damage: game.buffValue("damage"), dead: game.labMobs.filter(m => m.dead).length };
    };
  });

  if (!shots) for (const job of list) for (const picks of [["a", "a"], ["b", "b"]]) {
    const branches = await page.evaluate(id => jobsLab.jobs.thirdDefs.get(id).branches.length, job);
    for (let third = 0; third < branches; third++) {
      const rows = await page.evaluate(async ([job, third, picks]) => {
        const c = jobsLab.hero(job, { third, picks }), plain = structuredClone(c), def = jobsLab.jobs.thirdDefs.get(job);
        const finals = def.branches[third].nodes.filter(n => /f$/.test(n.key) && c.thirdJob.talents[n.id]);
        for (const n of finals) delete plain.thirdJob.talents[n.id];
        const run = async hero => {
          const game = await jobsLab.battle(hero, 6);
          return finals.map(n => trace(game, n.skill.id, n.kind === "execute" ? { hold: false, seconds: 1.5, prepare: g => { for (const m of g.labMobs) { m.maxHp = 1e9; m.hp = 1.9e8; } } }
            : n.kind === "refresh" ? { hold: false, seconds: 2.5, prepare: (g, w) => { g.weapons = [w]; for (const m of g.labMobs) m.maxHp = m.hp = 1; } } : {}));
        };
        const before = await run(plain), after = await run(c);
        return finals.map((n, i) => ({ kind: n.kind, zh: n.zh, skill: n.skill.zh, before: before[i], after: after[i] }));
      }, [job, third, picks]);
      assert.equal(rows.length, 2, `${job} ${third} 應該點得到兩個終極天賦`);
      for (const { kind, zh, skill, before, after } of rows) {
        const sum = t => t.parts.hit?.sum ?? 0;
        const works = { heavy: () => sum(after) > sum(before) * 1.3 || after.damage > before.damage, quick: () => after.cooldown < before.cooldown * 0.9,
          echo: () => after.casts > before.casts, field: () => after.parts.Zona?.n > 0, chain: () => after.parts.Rebote?.n > 0,
          execute: () => after.dead > 0 && before.dead === 0, refresh: () => after.casts > before.casts, empower: () => after.damage > before.damage }[kind]();
        console.log(works ? "OK  " : "FAIL", job, third, `${zh}（${kind}）`, skill, JSON.stringify([before, after].map(t => ({ 命中: t.parts, 施放: t.casts, 冷卻: +t.cooldown.toFixed(2), 增傷: +t.damage.toFixed(2), 擊倒: t.dead }))));
        assert.ok(works, `${job} ${zh} 沒有作用`);
      }
    }
  }

  if (!shots && list.includes("kagerou")) {
    const r = await page.evaluate(async () => {
      const out = {};
      for (const gender of ["m", "f"]) {
        const game = await jobsLab.battle(jobsLab.hero("kagerou", { third: 2, gender }), 6);
        out[gender] = trace(game, "third_shadow_warrior", { seconds: 1 }).parts.hit.n;
      }
      // 冷卻比持續時間短時，新符咒要換掉舊的。
      const game = await jobsLab.battle(jobsLab.hero("kagerou", { third: 0, picks: ["a", "a"] }), 1);
      out.charm = trace(game, "third_spirit_charm", { seconds: 30 }).parts.hit.n;
      return out;
    });
    console.log("男、女影武者命中與 30 秒符咒命中", r);
    assert.ok(r.f > r.m, "朧的月影要波及周圍");
    assert.ok(r.charm <= 30 / 2 + 6, "符咒不可疊加");
  }

  if (!shots && list.includes("kagerou")) assert.deepEqual(await page.evaluate(() => ["m", "f"].map(gender => jobsLab.name(jobsLab.hero("kagerou", { third: 0, gender })))), ["影狼", "朧"]);

  // 六個一轉職業都能轉超級初心者，並拿到六系技能與自己的兩招。
  if (!shots && list.includes("super_novice")) for (const from of ["swordsman", "mage", "archer", "acolyte", "thief", "merchant"]) {
    const r = await page.evaluate(async from => {
      const def = jobsLab.jobs.thirdDefs.get("super_novice"), hero = jobsLab.hero("super_novice"), adapter = { cap: () => 50, stageName: id => id };
      Object.assign(hero, { job: from, talents: {}, equipped: {}, inventory: [], jobLevel: 50, stagesCleared: [] });
      // 弓箭手沒有弓時，遊戲本來就不讓任何技能施放。
      if (from === "archer") Object.assign(hero, { inventory: [{ uid: "lab-bow", itemId: 1701, quality: 0, affixes: [], cards: [] }], equipped: { weapon: "lab-bow" } });
      const early = jobsLab.jobs.changeToThird(hero, def, adapter);
      hero.stagesCleared = ["payon_cave"];
      const ok = jobsLab.jobs.changeToThird(hero, def, adapter);
      hero.thirdJob.level = 20;
      for (const n of def.branches[0].nodes.filter(n => n.kind === "learn" || n.row < 3 && !n.path)) for (let i = 0; i < n.maxRank; i++) jobsLab.jobs.addTalent(hero, n, 1);
      const game = await jobsLab.battle(hero, 3), learned = game.loadout.learned;
      return { early, ok, missing: game.loadout.missingWeapon, name: jobsLab.name(hero), grants: def.grants.every(id => learned.includes(id)),
        hits: trace(game, "third_sn_breakthrough", { seconds: 1 }).parts.hit?.n ?? 0, buff: trace(game, "third_sn_limit_break", { seconds: 1 }).damage };
    }, from);
    console.log(from, JSON.stringify(r));
    assert.ok(!r.early && r.ok && r.name === "超級初心者" && r.grants && r.hits > 0 && r.buff >= 0.2, from);
  }

  if (shots) for (const job of list) for (const gender of job === "kagerou" ? ["m", "f"] : ["m"]) {
    const branches = await page.evaluate(id => jobsLab.jobs.thirdDefs.get(id).branches.map(b => b.skills.map(s => s.id)), job);
    for (const [third, ids] of branches.entries()) {
      await page.evaluate(async ([job, third, gender]) => { const g = await jobsLab.battle(jobsLab.hero(job, { third, gender }), 8); g.addNumber = () => {}; g.critFx = () => {}; }, [job, third, gender]);
      for (const id of ids) for (const ms of [180, 420, 700]) {
        // 固定步進到指定時間再停格，畫面才不受電腦負載影響。
        await page.evaluate(async ([id, ms]) => {
          const g = jobsLab.world();
          for (const f of g.fx.splice(0)) { f.update(1e6); f.view.destroy({ children: true }); }
          jobsLab.reset(g, [id], 0);
          g.weapons.find(w => w.id === id).timer = 0;
          for (let t = 0; t < ms; t += 20) { g.pendingLevelUps = 0; g.state = "playing"; g.step(0.02); }
          g.state = "paused";
          jobsLab.play();
          await new Promise(done => setTimeout(done, 60));
        }, [id, ms]);
        await lab.shot(page, `x-${job}-${gender}-${id.slice(6)}-${ms}`);
      }
    }
  }
  assert.deepEqual(lab.errors, []);
} finally { await lab.close(); }
