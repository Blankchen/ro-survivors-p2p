// 聖物特效在真的戰鬥裡觸發、裝備說明；預設組合存整套流派，並用代碼帶到另一個角色。
import assert from "node:assert/strict";
import { openLab } from "./helpers/jobs-lab.mjs";

const lab = await openLab({ viewport: { width: 390, height: 844 } });
try {
  const page = await lab.person("legend");
  const fought = await page.evaluate(async () => {
    const { LEGENDS, legendAffixes } = await import(new URL("extensions/content/items/legends.js", document.baseURI));
    const { POWERS, SRC } = await import(new URL("extensions/content/items/legend-powers.js", document.baseURI));
    const L = window.jobsLab, { items, usable } = L.gear, rows = {};
    const c = L.hero("rune_knight", { third: 0 }), legends = LEGENDS.filter(l => usable(c, items[l.itemId]));
    const put = (c, ...ids) => ids.forEach((id, i) => { const inst = { ...L.gear.make(id, 5), uid: `L${id}`, quality: 5, tier: 6, affixes: legendAffixes(LEGENDS.find(l => l.itemId === id), 6) }; c.inventory.push(inst); const slot = items[id].slot; c.equipped[slot === "acc" ? "acc1" : slot] = inst.uid; });
    // 每件都真的打一場：會死的怪、受傷、閃避都有。
    for (const { itemId } of legends) {
      const hero = L.hero("rune_knight", { third: 0 });
      put(hero, itemId);
      const game = await L.battle(hero, 6);
      if (!game.stats.ext.legends?.powers.includes(POWERS[itemId])) throw Error(`${itemId} not active`);
      delete game.hurtPlayer;
      L.reset?.(game, ["bash", "pierce"]);
      if (!game.weapons.some(w => w.id === "bash")) game.addWeapon("bash");
      for (let i = 0; i < 240; i++) {
        game.state = "playing"; game.pendingLevelUps = 0; game.hp = Math.max(game.hp, game.stats.maxHp * .5);
        if (i % 20 === 0) { game.stats.flee = i % 40 ? 1 : 0; game.hurtPlayer(30, game.labMobs[0]); const mob = game.spawnEnemy("poring", 1, false, { x: game.player.x + 60, y: game.player.y }); mob.damage = 0; }
        game.player.x += i % 40 < 20 ? 8 : -8;
        game.step(.05);
      }
      rows[itemId] = [...game.dmgLog.get(SRC)?.values() ?? []].reduce((a, b) => a + b, 0);
    }
    const shield = L.hero("rune_knight", { third: 0 }); put(shield, 2375);
    const game = await L.battle(shield, 1); delete game.hurtPlayer;
    game.stats.flee = 0; game.stats.revives = 0; game.hp = 20; game.pickShieldUntil = 0; game.hurtPlayer(1e6, game.labMobs[0]);
    return { rows, saved: [game.hp > game.stats.maxHp * .29, game.player.dead], tip: L.tip(shield.inventory.at(-1), shield) };
  });
  console.log(JSON.stringify(fought.rows));
  for (const id of [2524, 5548, 2475]) assert.ok(fought.rows[id] > 0, `${id} dealt damage`);
  assert.deepEqual(fought.saved, [true, false]);
  assert.match(fought.tip, /legend-power/); assert.match(fought.tip, /不會倒下/);

  // 兩個同職業角色：第一個存好流派、產生代碼，第二個貼上並載入。
  await page.evaluate(async () => {
    const chart = await import(new URL("extensions/content/star/chart.js", document.baseURI));
    const { toggleAscend } = await import(new URL("extensions/content/jobs/ascend.js", document.baseURI));
    const L = window.jobsLab, a = L.hero("rune_knight", { third: 0, name: "Alpha" }), b = L.hero("rune_knight", { third: 1, name: "Beta" });
    a.id = "build-a"; b.id = "build-b"; b.slot = 1;
    a.starChart = { v: 1, main: "bash", supports: ["heavy"] }; chart.applyPlan(a, chart.plans(a)[0].id);
    toggleAscend(a, "runes", true); a.runSkills = ["bash", "pierce"]; a.runBans = ["endure"];
    L.save(a); L.save(b);
    L.presets("build-a");
  });
  await page.locator('#ps-list [data-save="0"]').click();
  await page.locator('#ps-list [data-share="0"]:not([disabled])').waitFor();
  assert.match(await page.locator("#ps-list .ps-build").innerText(), /主修 .+ · 星盤 30.+ · 輔助 蓄力重擊 · 昇華 符文連鎖/);
  await lab.shot(page, "build-presets");
  await page.locator('#ps-list [data-share="0"]').click();
  await page.locator("#ps-code").waitFor();
  const code = await page.locator("#ps-code").inputValue();
  console.log("code length", code.length);
  assert.match(code, /^ROB1\./);
  await lab.shot(page, "build-code");
  await page.locator("#npc-options button", { hasText: /關閉/ }).click();
  await page.locator("#ps-close").click();
  const before = await page.evaluate(() => { const c = jobsLab.find("build-b"); jobsLab.presets("build-b"); return c.equipped; });
  const paste = async text => { await page.locator('#ps-list [data-paste="1"]:not([disabled])').click(); await page.locator("#ps-code").fill(text); await page.locator("#npc-options .primary").click(); };
  await paste("hello");
  await page.locator("#ps-note .error").waitFor();
  await paste(code);
  await page.locator('#ps-list [data-load="1"]:not([disabled])').click();
  const [a, b] = await page.evaluate(() => ["build-a", "build-b"].map(id => jobsLab.find(id)));
  for (const key of ["nodes", "main", "supports"]) assert.deepEqual(b.starChart[key], a.starChart[key], key);
  for (const key of ["runSkills", "runBans", "talents", "stats"]) assert.deepEqual(b[key], a[key], key);
  assert.deepEqual(b.thirdJob.talents, a.thirdJob.talents); assert.deepEqual(b.thirdJob.ascend, ["runes"]);
  assert.deepEqual(b.equipped, before, "裝備沒有被動到");
  await lab.shot(page, "build-loaded");
  assert.deepEqual(lab.errors, []);
  console.log("legend and build checks passed");
} finally { await lab.close(); }
