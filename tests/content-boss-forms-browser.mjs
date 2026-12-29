// 難度的頭目打法：每一關地獄都湊得出第二隻主王、每隻頭目的新招與第二套打法都放得出來、兩隻都倒才算贏、續玩不變。
import { strict as assert } from "node:assert";
import { openStageLab } from "./helpers/stage-lab.mjs";

const lab = await openStageLab({ hook: `Object.assign(window.lab, { S1, Ec, Xe, pt, We, hellTwin, bossForm, stageMenu, Ae, ea, kn });` }), { page } = lab;
const enter = (stage, level, run) => page.evaluate(async ({ stage, level, run }) => {
  if (!lab.st("forms")) lab.hero("forms"); lab.hide();
  await lab.Zi(lab.st("forms"), run, run ? undefined : { ...lab.An, level }, stage);
  const w = lab.world(); await w.world3d.whenReady(); w.god = true; w.app.ticker.stop();
  return { bosses: w.script.bosses.map(b => b.id), twin: w.script.twin ?? null, flags: [w.t3Boss, w.bossForms] };
}, { stage, level, run });
try {
  // 資料：全部頭目都有新招與第二套打法；一般關卡都有第二隻主王，本來就有兩隻一起的除外。
  const data = await page.evaluate(() => {
    const rows = lab.stageMenu.filter(s => !s.season && lab.pt[s.id]?.bosses && !lab.pt[s.id].story && !lab.pt[s.id].arena && !lab.pt[s.id].raidLevels);
    return { bad: Object.values(lab.Xe).filter(m => m.boss && (!lab.S1[m.id]?.length || lab.bossForm[m.id]?.length !== 3)).map(m => m.id),
      twins: rows.map(s => [s.id, lab.hellTwin(s.id, lab.pt[s.id]), lab.pt[s.id].bosses.at(-1).id, lab.pt[s.id].bosses.at(-1).t === lab.pt[s.id].bosses.at(-2)?.t]) };
  });
  assert.deepEqual(data.bad, []);
  for (const [stage, twin, last, pair] of data.twins) { assert.equal(!!twin, !pair, `${stage} 的第二隻主王 ${twin}`); assert.notEqual(twin, last); }
  console.log(data.twins.map(([stage, twin]) => `${stage}:${twin}`).join(" "));

  assert.deepEqual((await enter("payon", 0)).flags, [false, false]);
  assert.deepEqual((await enter("payon", 1)).flags, [true, false]);
  const nightmare = await enter("payon", 2);
  assert.deepEqual([nightmare.flags, nightmare.twin], [[true, true], null]);
  // 惡夢：血量過半前只用原本的招加新招，過半後只剩第一招與新的三招。
  const used = await page.evaluate(async () => {
    const w = lab.world(), id = w.script.bosses.at(-1).id, native = lab.Ec[id].length, seen = { before: new Set(), after: new Set() };
    const boss = w.spawnBoss(id, w.player.x + 120, w.player.y), brain = w.bossBrains.get(boss), cast = brain.cast.bind(brain);
    let phase = "before"; brain.cast = (e, i, aim) => { if (i >= 0) seen[phase].add(i); cast(e, i, aim); };
    const run = secs => { for (let i = 0; i < secs * 30; i++) { w.player.hp = w.hp = w.stats.maxHp; (w.state = "playing", w.pendingLevelUps = 0, w.step(1 / 30)); if (!boss.dead) boss.hp = Math.max(boss.hp, phase === "before" ? boss.maxHp * .8 : boss.maxHp * .3); } };
    run(90); phase = "after"; boss.hp = boss.maxHp * .4; run(90);
    return { native, extra: lab.S1[id].length, before: [...seen.before].sort(), after: [...seen.after].sort((a, b) => a - b) };
  });
  const from = used.native + used.extra;
  assert.ok(used.before.length > 2 && used.before.every(i => i < from) && used.before.includes(used.native), JSON.stringify(used));
  assert.ok([0, 1, 2].every(i => used.after.includes(from + i)) && used.after.every(i => i === 0 || i >= from), JSON.stringify(used));

  // 戰利品：困難以上高 1 階（最後幾關掉第 9 階，威力也真的更高），地獄掉得出雙極品，普通不變。
  for (const [stage, level, tier, primes] of [["payon", 0, 2, 1], ["payon", 1, 3, 1], ["bd1_marsh_b", 2, 9, 1], ["bd1_marsh_b", 3, 9, 2]]) {
    await enter(stage, level);
    const got = await page.evaluate(() => {
      const w = lab.world(), sword = Number(Object.keys(lab.Ae).find(id => lab.Ae[id].slot === "weapon" && !lab.Ae[id].starter)), random = Math.random; Math.random = () => 0;
      try { w.collect({ kind: "loot", ref: sword, quality: 4 }); } finally { Math.random = random; }
      const drop = w.runLoot.at(-1), item = { ...drop, itemId: drop.id };
      return { tier: item.tier, name: lab.ea(item), power: lab.kn(item).atk, lower: lab.kn({ ...item, tier: item.tier - 1 }).atk };
    });
    assert.deepEqual([got.tier, got.name.split("✦").length - 1], [tier, primes], `${stage} ${level} ${got.name}`);
    assert.ok(got.power > got.lower, `第 ${tier} 階要比前一階強`);
  }
  // 地獄：兩隻同時出場，打倒一隻不算贏，第二隻主王不記過關、不掉卡片；續玩仍是同一隻。
  const hell = await enter("payon", 3);
  assert.ok(hell.twin && hell.bosses.at(-2) === hell.twin);
  const fight = await page.evaluate(() => {
    const w = lab.world(), last = w.script.bosses.at(-1); w.time = last.t + .1; w.nextBoss = w.script.bosses.length - 2;
    for (let i = 0; i < 10; i++) (w.state = "playing", w.pendingLevelUps = 0, w.step(1 / 30));
    const two = w.bosses.map(b => b.def.id), saved = JSON.parse(JSON.stringify(w.snapshot()));
    const twin = w.bosses.find(b => b.def.id === w.script.twin), main = w.bosses.find(b => b !== twin), odds = [w.cardOdds(twin), w.cardOdds(main)];
    w.killEnemy(twin); for (let i = 0; i < 10; i++) (w.state = "playing", w.pendingLevelUps = 0, w.step(1 / 30));
    const half = w.closeAt; w.killEnemy(main); for (let i = 0; i < 10; i++) (w.state = "playing", w.pendingLevelUps = 0, w.step(1 / 30));
    return { two, saved, odds, half, end: w.closeAt, mvps: w.mvpsKilled };
  });
  assert.deepEqual(fight.two, hell.bosses.slice(-2));
  assert.ok(fight.half < 0 && fight.end > 0, "兩隻都倒才算贏");
  assert.deepEqual(fight.mvps, [hell.bosses.at(-1)]);
  assert.ok(fight.odds[0] === 0 && fight.odds[1] > 0);
  assert.equal((await enter("payon", 3, fight.saved)).twin, hell.twin, "續玩同一隻");
  const { twin, ...old } = fight.saved;
  assert.equal((await enter("payon", 3, { ...old, nextBoss: 1 })).twin, null, "改版前的對局不會多一隻");
  assert.deepEqual(lab.errors, []);
  console.log("PASS content-boss-forms");
} finally { await lab.close(); }
