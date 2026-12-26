// 無限塔能爬多高：套用推薦流派的滿級角色、起始裝備 +7、塔內強化 0 級，從第 1 層一路打到失敗；倒下會補滿並計次，每層花的秒數印成一行。
//   node tests/tower-balance.mjs minstrel 0 [塔內傷害強化等級]
import { openLab } from "./helpers/jobs-lab.mjs";
const [job = "minstrel", branch = "0", ups = "0"] = process.argv.slice(2), lab = await openLab();
try {
  const page = await lab.person("tower");
  const row = await page.evaluate(async ([job, branch, ups]) => {
    const { recommendedBuilds, applyRecommended } = await import(new URL("extensions/content/star/recommended.js", document.baseURI)), L = jobsLab;
    const c = L.hero(job, { third: branch }), list = recommendedBuilds(c), b = list.find(x => x.use === "boss") ?? list[0];
    applyRecommended(c, b, L.pool);
    c.mvpsDefeated = L.mvps(); for (const i of c.inventory) if (Object.values(c.equipped).includes(i.uid)) Object.assign(i, { refine: 7, star: 5 });
    c.promotion = c.job; c.endless = { reached: 1, best: 0, earned: 0, spent: 0, ups: ups ? { damage: ups, boss: ups, crit: ups } : {}, skills: b.skills }; L.save(c);
    // 裝備放在帳號共用的背包，只存角色會變成裸裝。
    const bag = L.stash(); bag.inventory.push(...c.inventory.map(i => ({ ...i, owner: c.id }))); L.saveStash(bag);
    const game = await L.tower(c.id), run = game.endless, floors = {}; let deaths = 0, wave = 0, from = 0, stop = performance.now() + 420000, max = 0, last = "";
    const hurt = game.hurtPlayer; game.hurtPlayer = function (...a) { const r = hurt.apply(this, a); if (this.hp < this.stats.maxHp * .05) { deaths++; this.hp = this.stats.maxHp; } return r; };
    for (let n = 0; run.state !== "done" && performance.now() < stop; n++) {
      for (let k = 0; run.offer && k < 50; k++) run.choose(0);
      if (run.wave.n !== wave) { if (wave) floors[wave] = Math.round(game.time - from); wave = run.wave.n; from = game.time; }
      if (run.state === "fight") max = wave;
      if (run.state === "fight") last = `${Math.round(run.waveScore)}/${Math.round(run.quota)} 剩 ${run.bossList.filter(e => !e.dead).map(e => Math.round(e.hp / e.maxHp * 100) + "%")}`;
      game.state = "playing"; game.pendingLevelUps = 0; game.player.dead = false; game.hp = Math.max(game.hp, 1);
      if (n % 40 === 0) game.labAngle = (game.labAngle ?? 0) + 1.3;
      game.player.x += Math.cos(game.labAngle) * 6; game.player.y += Math.sin(game.labAngle) * 6;
      game.step(.05);
      if (n % 100 === 0) await new Promise(r => setTimeout(r));
    }
    return { job, branch, main: b.main, ups, reached: max, hp: Math.round(game.stats.maxHp), failed: run.failed, last, deaths, cards: run.build.length, floors: Object.entries(floors).filter(([f]) => f % 5 === 0).map(([f, s]) => `${f}:${s}s`).join(" ") };
  }, [job, Number(branch), Number(ups)]);
  console.log(JSON.stringify(row)); if (lab.errors.length) console.error(lab.errors.slice(0, 2));
} finally { await lab.close(); }
