// 打贏後，地上的戰利品自己飛向玩家；沒打贏前照舊要走過去撿。提早結算也不會漏掉還在飛的。
import { strict as assert } from "node:assert";
import { openStageLab } from "./helpers/stage-lab.mjs";

const lab = await openStageLab({ hook: `Object.assign(window.lab, { Pt, Yo });` }), { page } = lab;
try {
  const run = skip => page.evaluate(async skip => {
    const hero = lab.hero(skip ? "lootskip" : "lootwin");
    lab.Yo({ ...lab.Pt(), cards: {}, cardPity: {} });
    await lab.Zi(lab.st(hero.id), undefined, { ...lab.An }, "prontera");
    const w = lab.world(); await w.world3d.whenReady();
    w.god = true;
    let shown = 0, result = null;
    w.events.onDrop = () => { shown++; w.state = "playing"; };
    w.events.onGameOver = won => { result = won; };
    w.state = "playing";
    w.enemies.forEach(e => { e.removed = true; }); w.pickups.forEach(p => { p.dead = true; }); w.sweepPickups();
    const { x, y } = w.player, left = kind => w.pickups.filter(p => p.kind === kind && !p.dead).length;
    w.dropPickup("loot", x + 700, y, 0, 1201, 2, "", true);
    w.dropPickup("loot", x - 700, y, 0, 1201, 3, "", true);
    w.dropPickup("card", x, y + 600, 0, 4001, 4, "", true);
    w.dropPickup("chest", x + 500, y, 0, 0, -1, "", true);
    const start = [w.runLoot.length, w.runCards.length];
    for (let i = 0; i < 120; i++) w.updatePickups(1 / 60);
    const before = [w.runLoot.length - start[0], w.runCards.length - start[1]];
    // 主王都倒了：交給真正的 step() 判定勝利
    w.nextBoss = w.script.bosses.length; w.rareWait = false; w.bosses = [];
    w.spawnEnemy = () => null;
    const step = () => { if (w.state !== "over") { w.state = "playing"; w.step(1 / 60); } };
    let ticks = 0;
    while (w.lootUntil < 0 && ticks++ < 600) step();
    const won = w.lootUntil >= 0;
    if (skip) { w.finishLoot(); for (let i = 0; i < 3; i++) step(); }
    else for (let i = 0; i < 120; i++) step();
    return { before, won, got: [w.runLoot.length - start[0], w.runCards.length - start[1]], loot: left("loot"), card: left("card"), chest: left("chest"), shown, state: w.state, result };
  }, skip);
  const flown = await run(false);
  console.log(JSON.stringify(flown));
  assert.deepEqual(flown.before, [0, 0], "打贏前不會自己飛過來");
  assert.ok(flown.won);
  assert.deepEqual(flown.got, [2, 1], "全部入帳且不重複");
  assert.deepEqual([flown.loot, flown.card, flown.chest], [0, 0, 1]);
  assert.equal(flown.shown, 3);
  assert.notEqual(flown.state, "over");
  const skipped = await run(true);
  console.log(JSON.stringify(skipped));
  assert.deepEqual(skipped.got, [2, 1], "按提早結算也不漏");
  assert.equal(skipped.result, true);
  assert.deepEqual(lab.errors, []);
  console.log("PASS content-victory-loot");
} finally { await lab.close(); }
