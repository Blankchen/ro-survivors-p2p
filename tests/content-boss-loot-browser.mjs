// 首領必掉裝備：每一關的每隻首領在運氣最差時仍掉一件；無限塔過層就把裝備放進背包，重複入帳不會再給。
import { strict as assert } from "node:assert";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { freshPage, openStageLab } from "./helpers/stage-lab.mjs";

const hook = `Object.assign(window.lab, { Pt, Yo, qi, xn, ju, Ps, Rm, rf, gA, transport: () => Qt, store: standaloneTower });`;
const lab = await openStageLab({ hook }), { page } = lab;
const out = new URL("../test-results/", import.meta.url);
await mkdir(out, { recursive: true });
try {
  const rows = await page.evaluate(async () => {
    const hero = lab.hero("boss-loot"), out = [];
    await lab.Zi(lab.st(hero.id), undefined, { ...lab.An }, "prontera");
    const w = lab.world(); await w.world3d.whenReady();
    w.god = true;
    for (const stage of lab.We) {
      const script = lab.pt[stage.id];
      if (!script || stage.season || stage.storyOnly || script.arena || !stage.map || stage.id === "abyss_03") continue;
      const world = Object.create(w, { stageId: { value: stage.id, writable: true }, script: { value: script, writable: true }, t3Loot: { value: lab.xn(stage.id) >= 3, writable: true } });
      const ids = new Set([...stage.minis.map(m => m.id), ...script.bosses.map(b => b.id)]);
      for (const id of ids) {
        const drops = [], def = lab.Xe[id];
        world.pickups = drops;
        world.dropPickup = (kind, x, y, value, ref, quality) => drops.push({ kind, ref, quality });
        world.guaranteeBossGear({ def, x: 0, y: 0 }, def.boss === "mvp" ? 2 : 1, 0);
        const first = drops.length;
        world.guaranteeBossGear({ def, x: 0, y: 0 }, 2, 0);
        out.push({ stage: stage.id, id, first, again: drops.length, tier: world.itemTier(), quality: drops[0]?.quality, known: !!lab.Ae[drops[0]?.ref] });
      }
    }
    // 真的打死一隻，原本的判定全部落空。
    const e = w.spawnEnemy("mastering", 1, false, { x: w.player.x + 300, y: w.player.y }), at = w.pickups.length;
    w.dropEnemyGear = w.dropExtraGear = () => {};
    w.killEnemy(e, true);
    return { out, real: w.pickups.slice(at).filter(p => p.kind === "loot").length };
  });
  assert.equal(rows.real, 1);
  assert.ok(rows.out.length > 150, `${rows.out.length}`);
  assert.deepEqual(rows.out.filter(r => r.first !== 1 || r.again !== 1 || !r.known), [], "每隻首領剛好補一件，已經掉過就不補");
  let tier = 0;
  for (const row of rows.out) { assert.ok(row.tier >= tier, `${row.stage} 的裝備階級比前一關低`); tier = row.tier; }

  // 無限塔：真的把第 1～10 層打過。
  await freshPage(page);
  const tower = await page.evaluate(async () => {
    const mvps = lab.Ps.map(p => p.mvp.id);
    lab.hero("tower-loot", mvps, { stagesCleared: ["prt_castle"], level: 60, jobLevel: 50, advancedJob: undefined });
    lab.Yo({ ...lab.Pt(), inventory: [] });
    await lab.Zi(lab.st("tower-loot"), undefined, { ...lab.An }, "endless", null, 1, null, null, null);
    const w = lab.world(), n = w.endless; await w.world3d.whenReady();
    const seen = [], drop = w.events.onDrop;
    w.events.onDrop = d => { seen.push(d.id); drop(d); };
    const bag = [];
    for (let guard = 0; n.wave.n <= 10 && guard < 30; guard++) {
      for (let k = 0; n.offer && k < 20; k++) { lab.rf(); n.choose(0); }
      lab.rf();
      const wave = n.wave.n, bosses = n.wave.bosses.length;
      n.startWave_(); n.clearWave();
      bag.push([wave, bosses, lab.Pt().inventory.length]);
      if (wave === 10) lab.transport().clearFloor(10, 4);
    }
    window.towerSeen = seen;
    return { bag, early: seen.length, items: lab.Pt().inventory.map(i => [i.itemId, i.quality, i.tier, i.src, i.affixes.length]) };
  });
  let total = 0;
  for (const [floor, bosses, bag] of tower.bag) { total += bosses; assert.equal(bag, total, `第 ${floor} 層`); }
  assert.ok(total >= 5);
  assert.equal(tower.early, 0, "選卡時先不顯示");
  await page.evaluate(() => { const n = lab.world().endless; for (let k = 0; n.offer && k < 20; k++) { lab.rf(); n.choose(0); } lab.rf(); });
  await page.waitForFunction(total => window.towerSeen.length === total, total);
  assert.equal(tower.items.length, total, "同一層重複入帳不會再給");
  assert.ok(tower.items.every(([id, quality, tier]) => id && quality >= 1 && tier === 1));
  await page.locator("#party-loot-feed .party-loot").first().waitFor();
  await page.waitForTimeout(700);
  await page.screenshot({ path: fileURLToPath(new URL("boss-loot-tower.png", out)) });
  assert.deepEqual(lab.errors, []);
  console.log(`boss loot browser: ok (${rows.out.length} bosses, ${total} tower pieces)`);
} finally { await lab.close(); }
