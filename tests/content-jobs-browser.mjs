// 三轉的完整流程：介面轉職、配點、施放、重整、匯出匯入、舊存檔、兩個瀏覽器組隊。
// node tests/content-jobs-browser.mjs [party]  （party：只跑最後的組隊）
import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { startRelay } from "./fixtures/nostr-relay.mjs";
import { openLab } from "./helpers/jobs-lab.mjs";

const relay = await startRelay(), begun = Date.now();
const say = (...text) => console.log(`[${((Date.now() - begun) / 1000).toFixed(1)}s]`, ...text);
const lab = await openLab({ rules: { skipStory: false, openAll: false }, route: page => page.route("**/extensions/mesh/config.js", r => r.fulfill({ contentType: "text/javascript",
  body: `export default { appId: "jobs-test", relays: ["${relay.url}"], turn: [] };` })) });
const yes = page => page.locator("#npc-options button.primary").click();
try {
  const [page, mate] = await Promise.all(["Rune", "Mate"].map(lab.person));
  const talents = async () => {
    await page.waitForFunction(() => jobsLab.plaza());
    await page.evaluate(() => jobsLab.openCharacter());
    await page.locator('[data-tab="talents"]').first().click();
    await page.locator("#cp-trees .bd .tm-svg").waitFor();
  };

  if (!process.argv.includes("party")) {
  // ── 條件不足不能轉職，符合後由騎士轉成盧恩騎士 ──
  await page.evaluate(() => { const c = jobsLab.hero("rune_knight"); c.stagesCleared = ["prt_castle", "glast_heim"]; return jobsLab.enter(c); });
  await talents();
  await page.locator(".bd-third > summary").click();
  assert.equal(await page.locator(".third-change").isDisabled(), true);
  assert.equal(await page.locator(".third-needs li:not(.met)").count(), 1);
  await lab.shot(page, "jobs-ui-1-locked");
  const old = await page.evaluate(() => { const c = jobsLab.read(); c.stagesCleared.push("geffen_dungeon"); jobsLab.save(c); return { name: jobsLab.name(c), third: "thirdJob" in c }; });
  assert.deepEqual(old, { name: "騎士領主", third: false });
  await page.reload();
  await page.waitForFunction(() => window.jobsLab && !document.querySelector("#sp-play")?.disabled);
  assert.equal(await page.evaluate(() => jobsLab.name(jobsLab.read())), "騎士領主", "a save without the new field loads as before");
  await page.evaluate(() => jobsLab.enter(jobsLab.read()));
  await talents();
  await page.locator(".bd-third > summary").click();
  await page.click(".third-change");
  await yes(page);
  await page.locator(".bd .third-exp").waitFor();
  assert.match(await page.innerText("#cp-title"), /盧恩騎士/);
  assert.match(await page.innerText(".bd .tm-head"), /盧恩騎士 Lv 1/);
  say("a knight became a rune knight in the character panel");

  // 一轉直接轉三轉的角色，城堡結局不能再把他轉成二轉。
  assert.deepEqual(await page.evaluate(() => [{}, { thirdJob: { id: "super_novice" } }].map(x => jobsLab.awaitsPromotion({ job: "swordsman", ...x }, "prt_castle"))), [true, false]);

  await page.evaluate(() => { const c = jobsLab.read(); c.thirdJob.level = 70; jobsLab.save(c); return jobsLab.enter(c); });
  await talents();

  // ── 配點：換一條路線、重置、復原，點數與帶的招都對得上（逐項操作另有 board-browser） ──
  const chart = () => page.evaluate(() => { const c = jobsLab.read(), s = jobsLab.jobs.chartState(c); return { spent: s.spent, left: s.left, path: s.path, learned: jobsLab.loadout(c).learned.filter(id => id.startsWith("third_")) }; });
  if (!await page.locator("[data-route]").count()) await page.locator('.bd [data-do="routes"]').click();
  await page.locator('[data-route="spear"]').click(); let now = await chart(); assert.deepEqual([now.spent, now.left, now.path], [50, 0, "spear"]); assert.ok(now.learned.length >= 2, now.learned.join());
  await lab.shot(page, "jobs-ui-2-board");
  await page.locator('.bd [data-do="reset"]').click(); assert.deepEqual([(await chart()).spent, (await chart()).left], [0, 50]);
  await page.locator('.bd [data-do="undo"]').click(); assert.equal((await chart()).spent, 50);
  say("suggested build, reset and undo work");

  // ── 配點真的改變傷害 ──
  const damage = await page.evaluate(async () => {
    const measure = async edit => {
      const c = jobsLab.hero("rune_knight", { third: 0 });
      delete c.board; jobsLab.jobs.setKit(c, [["third_ignition_break", "a"]]); edit(c);
      const game = await jobsLab.battle(c, 6);
      return jobsLab.measure(game, ["third_ignition_break"], 90) - jobsLab.measure(game, [], 90);
    };
    const full = await measure(() => {}), bare = await measure(c => jobsLab.jobs.setStars(c, []));
    return { full, bare };
  });
  say("ignition break dps", damage);
  assert.ok(damage.full > damage.bare * 1.5);

  // 擊倒時重置冷卻：施放當下就擊倒也要有效。
  const cooldown = await page.evaluate(async () => {
    const game = await jobsLab.battle(jobsLab.hero("rune_knight", { third: 0 }), 3), id = "third_ignition_break", left = [];
    for (const flag of [0, 1]) {
      jobsLab.reset(game, [id], 0);
      game.stats.ext["third.refresh." + id] = flag;
      for (const e of game.labMobs) e.hp = 1;
      const w = game.weapons.find(w => w.id === id);
      w.timer = 0;
      for (let i = 0; i < 4; i++) { game.state = "playing"; game.step(0.05); }
      left.push(w.timer);
    }
    return left;
  });
  assert.ok(cooldown[0] > 3 && cooldown[1] <= 0.3, JSON.stringify(cooldown));

  // ── 六招 ──
  for (const i of [0, 1, 2]) for (const row of await page.evaluate(i => jobsLab.castAll("rune_knight", i), i))
    assert.ok(row.casts > 0 && (row.damage > 0 || row.buffs.length > 0), JSON.stringify(row));
  say("all six skills had an effect");

  // ── 匯出、改壞、匯入 ──
  await page.reload();
  await page.waitForFunction(() => window.jobsLab && !document.querySelector("#sp-play")?.disabled);
  const saved = await page.evaluate(() => { const c = jobsLab.hero("rune_knight", { third: 0, name: "Rune" }); delete c.board; jobsLab.jobs.setPath(c, "spear"); jobsLab.save(c); const { thirdJob, board } = jobsLab.read(); return { thirdJob, board }; });
  assert.equal(saved.board.nodes.length, 50);
  await page.click("#sp-play");
  await page.locator("#charselect:not(.hidden)").waitFor();
  await page.locator("#save-export").evaluate(e => e.click());
  const [file] = await Promise.all([page.waitForEvent("download"), yes(page)]);
  const bytes = await readFile(await file.path());
  await page.evaluate(() => { const c = jobsLab.read(); delete c.thirdJob; delete c.board; jobsLab.save(c); });
  await page.locator("#save-import-file").setInputFiles({ name: "save.json", mimeType: "application/json", buffer: bytes });
  await yes(page);
  await page.locator("#npc-text").filter({ hasText: "存檔已匯入" }).waitFor();
  assert.deepEqual(await page.evaluate(() => { const { thirdJob, board } = jobsLab.read(); return { thirdJob, board }; }), saved);
  await page.click("#npc-options button:first-of-type");
  await lab.shot(page, "jobs-ui-3-select");
  assert.match(await page.innerText("#charselect"), /盧恩騎士/);
  say("export and import kept the job, level and star chart");

  }

  // ── 兩個瀏覽器用房號連線 ──
  for (const p of [page, mate]) {
    await p.reload();
    await p.waitForFunction(() => window.jobsLab && !document.querySelector("#sp-play")?.disabled);
    await p.click("#sp-mesh");
    await p.locator("#mesh-form").waitFor();
  }
  await page.click("#mesh-new");
  await page.locator("#mesh-room").waitFor();
  await mate.fill("#mesh-code", await page.innerText("#mesh-shown"));
  await mate.click("#mesh-join");
  for (const p of [page, mate]) { await p.waitForFunction(() => document.querySelector("#mesh-status").textContent.includes("房間 2/8")); await p.click("#mesh-done"); }
  await page.evaluate(() => jobsLab.enter(jobsLab.hero("rune_knight", { third: 0, name: "Rune" })));
  await mate.evaluate(() => jobsLab.enter(jobsLab.hero("rune_knight", { name: "Mate" })));
  for (const p of [page, mate]) await p.waitForFunction(() => jobsLab.plaza()?.others.size === 1);
  await page.evaluate(() => { const l = jobsLab.plaza(); l.openMenu({ id: [...l.others.keys()][0], name: "Mate" }, { x: 400, y: 320 }); });
  await page.locator(".player-menu button").filter({ hasText: /邀請組隊|邀請加入隊伍/ }).click();
  await mate.waitForFunction(() => jobsLab.plaza().partyAsk);
  await yes(mate);
  for (const p of [page, mate]) await p.waitForFunction(() => jobsLab.plaza().partyMembers().length === 2);
  await mate.waitForFunction(() => document.body.innerText.includes("盧恩騎士"));
  await lab.shot(mate, "jobs-party-1-plaza");
  // 私人廣場沒有轉送「查看」；這裡用同一份資料經過同一個檢查函式後開啟查看面板。
  const profile = await page.evaluate(() => jobsLab.profile(jobsLab.read()));
  await mate.evaluate(async p => { const { sanitizeInspectProfile } = await import("./standalone-town-inspect-protocol.js");
    jobsLab.inspect("Rune", [...jobsLab.plaza().others.values()][0].look, sanitizeInspectProfile(JSON.parse(JSON.stringify(p)))); }, profile);
  await mate.locator("#inspect:not(.hidden)").waitFor();
  assert.match(await mate.innerText("#inspect"), /盧恩騎士/);
  await lab.shot(mate, "jobs-party-2-inspect");
  await mate.evaluate(() => jobsLab.closeInspect());
  say("the other player sees the third job in the party list and the inspect panel");
  await mate.evaluate(() => {
    window.seen = [];
    const skill = jobsLab.skills.third_ignition_break, create = skill.create;
    skill.create = () => { const w = create(), fire = w.fire; w.fire = function (g, aim, visual) { const ok = fire.call(this, g, aim, visual); if (visual) seen.push([aim?.kind, ok]); return ok; }; return w; };
  });
  await page.evaluate(() => jobsLab.captain());
  await page.click('.stg-card[data-i="0"]');
  await page.click("#stg-go");
  await yes(page);
  await mate.waitForFunction(() => jobsLab.plaza().tripAsk);
  await yes(mate);
  for (const p of [page, mate]) await p.waitForFunction(() => jobsLab.world()?.coop?.started && jobsLab.world().coop.mates.size === 1, null, { timeout: 90000 });
  await page.evaluate(() => { const g = jobsLab.world(); g.addWeapon("third_ignition_break");
    setInterval(() => { const g = jobsLab.world(); if (!g) return; for (const w of g.weapons) if (w.id === "third_ignition_break") w.timer = Math.min(w.timer, 1); if (g.enemies.length < 6) g.spawnEnemy("poring", 1, false, { x: g.player.x + 60, y: g.player.y + 20 }); }, 500); });
  await mate.waitForFunction(() => seen.length > 1);
  assert.ok((await mate.evaluate(() => seen)).every(s => s[1]), "the remote cast is drawn");
  assert.ok(await mate.evaluate(() => document.body.innerText.includes("盧恩騎士")), "party frame");
  await lab.shot(mate, "jobs-party-3-battle");
  say("the other player sees the third job skill in battle");
  // 卡片保底各算各的：隊友差一隻就滿，房主從 0 開始；房主打死一隻，只有隊友拿到卡。
  // 場上的招式隨時會打死波利，所以房主先歸零，再設定隊友。
  await page.evaluate(() => { const g = jobsLab.world(); g.cardPity.restore([]); g.runCards.length = 0; });
  await mate.evaluate(() => { jobsLab.world().cardPity.restore([["poring", 1999.9, 0]]); });
  await page.evaluate(() => { const g = jobsLab.world(), e = g.spawnEnemy("poring", 1, false, { x: g.player.x + 60, y: g.player.y }); setTimeout(() => g.killEnemy(e), 1500); });
  await mate.waitForFunction(() => jobsLab.world().runCards.length === 1);
  await page.waitForFunction(() => jobsLab.world().cardPity.count("poring") > 0); // 隊友打死的怪會先在隊友端算，房主晚一點收到
  const counts = [];
  for (const p of [page, mate]) counts.push(await p.evaluate(() => [jobsLab.world().runCards.length, jobsLab.world().cardPity.count("poring")]));
  assert.ok(counts[0][0] === 0 && counts[0][1] > 0 && counts[0][1] < 200, `host ${counts[0]}`);
  assert.ok(counts[1][1] < 200, `mate ${counts[1]}`);
  say("each party member has their own card count");
  // 首領必掉：運氣最差時仍掉一件，撿起來後兩個人各拿一份，附加屬性各自隨機。
  for (const p of [page, mate]) await p.evaluate(() => { const g = jobsLab.world(); g.runLoot.length = 0; });
  const dropped = await page.evaluate(() => {
    const g = jobsLab.world(), e = g.spawnEnemy("mastering", 1, false, { x: g.player.x + 60, y: g.player.y });
    g.dropEnemyGear = g.dropExtraGear = () => {};
    const from = g.pickups.length;
    g.killEnemy(e, true);
    const loot = g.pickups.slice(from).filter(p => p.kind === "loot");
    for (const p of loot) { p.x = g.player.x; p.y = g.player.y; }
    return loot.map(p => p.ref);
  });
  assert.equal(dropped.length, 1);
  for (const p of [page, mate]) {
    await p.waitForFunction(id => jobsLab.world().runLoot.some(l => l.id === id && l.src === "mastering"), dropped[0]);
    assert.equal(await p.evaluate(() => jobsLab.world().runLoot.filter(l => l.src === "mastering").length), 1);
  }
  say("each party member gets their own copy of the boss gear");
  assert.deepEqual(lab.errors, []);
  say("PASS");
} catch (error) {
  for (const p of lab.pages) {
    await lab.shot(p, `jobs-failed-${p.name}`).catch(() => {});
    console.log(p.name, await p.evaluate(() => document.querySelector("#chat-log")?.textContent).catch(e => e.message));
  }
  throw error;
} finally { await lab.close(); relay.close(); }
