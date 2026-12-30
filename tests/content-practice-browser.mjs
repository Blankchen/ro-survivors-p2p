// 自由練習（電腦與手機）：從測試場進出，用星盤的職業選流派、其他職業自己挑招式，看得到每秒傷害與各技能占比，離開後存檔一個位元組都沒變。
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";

for (const [size, viewport] of Object.entries({ desktop: { width: 1180, height: 800 }, phone: { width: 390, height: 844 } })) {
  const lab = await openLab({ viewport });
  try {
    const page = await lab.person(size);
    page.setDefaultTimeout(30000);
    const plaza = () => page.waitForFunction(() => jobsLab.plaza() && document.querySelector("#loading").classList.contains("hidden"));
    await page.evaluate(async () => jobsLab.enter(jobsLab.hero("guillotine_cross", { third: 0 })));
    await plaza();
    const saved = () => page.evaluate(async () => { const { progressStorage } = await import("./save-storage.js"); return Object.fromEntries([...progressStorage.keys()].sort().map(key => [key, progressStorage.getItem(key)])); });
    const world = () => page.evaluate(() => { const g = jobsLab.world(); return g && { time: g.time, state: g.state, slots: g.slots.length, basic: g.weapons.some(w => w.id === g.basicAttack) && !!g.dmgLog.get(g.basicAttack), free: !!g.config?.free, count: g.enemies.filter(e => !e.dead).length, total: g.meter.read(g.time).total,
      logged: [...g.dmgLog.values()].flatMap(m => [...m.values()]).reduce((a, b) => a + b, 0), kills: g.kills, exp: g.exp, base: g.charExp.base, job: g.charExp.job, loot: g.runLoot.length + g.runCards.length + g.pickups.length, ranks: g.weapons.filter(w => w.id !== g.basicAttack).map(w => w.rank) }; });
    const inside = async selector => { const b = await page.locator(selector).boundingBox(); assert.ok(b && b.x >= 0 && b.x + b.width <= viewport.width + 1 && b.y >= 0 && b.y + b.height <= viewport.height + 1, `${selector} ${JSON.stringify(b)}`); };

    // 測試場 NPC → 還沒選技能 → 選技能 → 回到測試場。
    await page.evaluate(() => jobsLab.plaza().npcs.find(n => n.id === "skilltest").onTalk());
    await page.locator(".free-setup").waitFor();
    // 沒選技能也能打：只有普通攻擊。
    await page.locator(".free-start").click();
    await page.waitForFunction(() => jobsLab.world()?.meter?.read(jobsLab.world().time).total > 0);
    assert.deepEqual((({ slots, basic }) => [slots, basic])(await world()), [0, true]);
    await page.locator(".free-change").click();
    await page.getByRole("button", { name: "離開練習" }).click();
    await plaza();
    await page.evaluate(() => jobsLab.plaza().npcs.find(n => n.id === "skilltest").onTalk());
    assert.equal(await page.locator('.free-setup [data-free="path"]').count(), 0, "沒有星盤就沒有流派可選");
    await page.locator(".free-pick").click();
    for (let i = 0; i < 7; i++) await page.locator('.free-picker .tk-tile[aria-pressed="false"]:not([disabled])').first().click();
    await lab.shot(page, `practice-${size}-1-skills`);
    await page.locator(".free-pick").click();
    assert.ok(!await page.locator(".free-picker").isVisible());
    assert.equal(await page.locator(".free-skills img").count(), 7);
    await page.locator('.free-setup [data-free="count"] [data-value="12"]').click();
    await lab.shot(page, `practice-${size}-2-setup`);
    const before = await saved();
    await page.locator(".free-start").click();
    await page.locator(".free-bar").waitFor();
    await page.waitForFunction(() => jobsLab.world()?.time > 12, undefined, { timeout: 90000 });
    const run = await world();
    assert.deepEqual([run.free, run.slots, run.basic, run.count, run.kills], [true, 7, true, 12, 0], JSON.stringify(run));
    assert.ok(run.total > 0 && Math.abs(run.total - run.logged) < 1, JSON.stringify(run));
    assert.ok(run.ranks.every(rank => rank >= 2), "每招都帶了升級卡");
    assert.match(await page.locator(".free-bar > span").innerText(), /^DPS [\d.]+[kM]?.*平均 [\d.]+.*總傷害 [\d.]+/);
    const rows = page.locator(".free-shares .dmg-row");
    assert.ok(await rows.count() >= 2);
    const percent = (await rows.locator(".dmg-share").allInnerTexts()).map(text => Number(/([\d.,]+)%/.exec(text)[1].replace(",", "."))).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(percent - 100) < 5, `${percent}`);
    for (const id of [".free-toggle", ".free-reset", ".free-change"]) await inside(id);
    await lab.shot(page, `practice-${size}-3-battle`);

    // 收起、歸零、換設定重來。
    await page.locator(".free-toggle").click();
    assert.ok(!await page.locator(".free-shares").isVisible());
    await page.locator(".free-reset").click();
    assert.ok((await world()).total < run.total);
    await page.locator(".free-change").click();
    const frozen = await world(); await page.waitForTimeout(400);
    assert.equal((await world()).time, frozen.time, "設定時暫停");
    await lab.shot(page, `practice-${size}-4-settings`);
    await page.locator('.skill-test [data-free="count"] [data-value="1"]').click();
    await page.locator('.skill-test [data-free="cards"] [data-value="0"]').click();
    await page.getByRole("button", { name: "套用並重新開始" }).click();
    await page.waitForFunction(() => jobsLab.world()?.config?.count === 1 && jobsLab.world().time > 1);
    const again = await world();
    assert.deepEqual([again.count, again.ranks.every(rank => rank === 1)], [1, true], JSON.stringify(again));

    // 就算有技能或效果想給東西，也不會進存檔；很久以後也不會自己結束。
    const later = await page.evaluate(() => {
      const g = jobsLab.world(), e = g.enemies[0];
      g.gainExp(9999); g.dropPickup("loot", 0, 0, 0, 2311, 4); g.collect({ kind: "card", ref: 4115, quality: 1 }); g.dropGem(0, 0, 50);
      g.damageEnemy(e, 1e9, { src: "sonic_blow", final: true });
      for (let i = 0; i < 400; i++) g.tick(.05);
      g.time = 4000; for (let i = 0; i < 40; i++) g.tick(.05);
      return { dead: e.dead, state: g.state, gather: g.gather?.sites?.length ?? 0 };
    });
    assert.deepEqual([later.dead, later.state], [false, "playing"], JSON.stringify(later));
    const end = await world();
    assert.deepEqual([end.exp, end.base, end.job, end.loot, end.kills], [0, 0, 0, 0, 0], JSON.stringify(end));
    assert.deepEqual(await saved(), before);

    // 暫停選單離開，回到廣場。
    await page.keyboard.press("Escape");
    await page.locator("#btn-quit").click();
    await plaza();
    assert.equal(await page.locator(".free-bar").count(), 0);
    assert.deepEqual(await saved(), before);

    // 用星盤的職業：每條流派帶的招式不同，也能在練習中換；練完一般遠征照常。warlock 是場內選招，rune_knight 是職業星盤。
    for (const job of ["warlock", "rune_knight"]) {
      await page.evaluate(async job => { let c = jobsLab.hero(job, { third: 0 }); jobsLab.tree.switchTree(c, true); if (job === "rune_knight") c = jobsLab.tree.tryPath(c, jobsLab.tree.paths(c).list[0].key); await jobsLab.enter(c); }, job);
      await plaza();
      const kept = await saved();
      await page.evaluate(() => jobsLab.plaza().npcs.find(n => n.id === "skilltest").onTalk());
      const paths = page.locator('.free-setup [data-free="path"] button'), icons = () => page.locator(".free-skills img").evaluateAll(list => list.map(i => i.title).join());
      const count = await paths.count(), kits = [];
      assert.ok(count >= 3, `${job} ${count}`);
      for (let i = 0; i < count; i++) { await paths.nth(i).click(); kits.push(await icons()); }
      assert.ok(kits.every(Boolean) && new Set(kits).size >= count - 1, `${job} ${JSON.stringify(kits)}`);
      if (size === "desktop") await lab.shot(page, `practice-${size}-5-${job}`);
      await page.locator(".free-start").click();
      await page.waitForFunction(() => jobsLab.world()?.time > 6 && jobsLab.world().meter.read(jobsLab.world().time).total > 0, undefined, { timeout: 90000 });
      const names = () => page.evaluate(() => jobsLab.world().weapons.filter(w => w.id !== jobsLab.world().basicAttack).map(w => w.id));
      const first = await names();
      assert.equal(first.length, kits.at(-1).split(",").length, JSON.stringify(first));
      await page.locator(".free-change").click();
      await page.locator('.skill-test [data-free="path"] button').first().click();
      await page.getByRole("button", { name: "套用並重新開始" }).click();
      await page.waitForFunction(old => { const g = jobsLab.world(); return g?.time > 1 && g.time < old; }, 6, { timeout: 60000 });
      assert.notDeepEqual(await names(), first, "練習中可以換流派");
      // 拿掉天賦星盤再打：和剛才同樣設定的那一場比。
      await page.waitForFunction(() => jobsLab.world()?.time > 12, undefined, { timeout: 90000 });
      const [chart, kit] = await page.evaluate(() => [Object.keys(jobsLab.world().stats.ext.arms ?? {}).length, jobsLab.world().weapons.map(w => w.id).sort()]);
      if (chart) {
        await page.locator(".free-change").click();
        await page.locator('.skill-test [data-free="without"] [data-value="tree"]').click();
        await page.getByRole("button", { name: "套用並重新開始" }).click();
        await page.waitForFunction(() => jobsLab.world()?.config?.without === "tree" && jobsLab.world().time > 11, undefined, { timeout: 90000 });
        assert.match(await page.locator(".free-gap").innerText(), /^拿掉天賦星盤後，傷害 [−+]\d+%$/);
        assert.deepEqual(await page.evaluate(() => [Object.keys(jobsLab.world().stats.ext.arms ?? {}).length, jobsLab.world().weapons.map(w => w.id).sort()]), [0, kit], "招式照舊，只少了星星");
        await lab.shot(page, `practice-${size}-6-${job}-without`);
      }
      await page.locator(".free-change").click();
      await page.getByRole("button", { name: "離開練習" }).click();
      await plaza();
      assert.deepEqual(await saved(), kept);
      console.log(`${size} ${job}: ${count} 條流派`);
    }
    await page.evaluate(() => jobsLab.launch("jobs-lab", "payon"));
    assert.equal(await page.evaluate(() => !!jobsLab.world().isSkillTest), false);
    assert.equal(await page.locator(".free-bar").count(), 0);
    if (lab.errors) assert.deepEqual(lab.errors, []);
    console.log(`PASS ${size} DPS ${Math.round(run.total / run.time).toLocaleString()} ${percent.toFixed(1)}%`);
  } catch (error) { if (lab.pages[0]) await lab.shot(lab.pages[0], `practice-${size}-failed`); throw error; } finally { await lab.close(); }
}
