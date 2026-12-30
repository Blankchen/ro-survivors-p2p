// 真瀏覽器：召喚王與卡片轉蛋。扣卡、退還、獎勵入帳；戰鬥中重整、關頁、連點、別的分頁先花掉卡，都不會多扣或多拿。
import { strict as assert } from "node:assert";
import { mkdir } from "node:fs/promises";
import { openStageLab } from "./helpers/stage-lab.mjs";
const hook = `
Object.assign(progress, { skipStory: true, gates: false, openAll: false });
window._pause = () => _c();
window.uses = {
  make() { const c = lab.hero("uses", We.map(r => r.mvp?.id).filter(Boolean), { stats: { str: 99, agi: 60, vit: 60, int: 1, dex: 40, luk: 40 } }); this.set({}); return c.id; },
  set(cards) { const s = Pt(); s.cards = cards; Yo(s); }, go: () => os("uses"), shop: () => KU(() => {}, "uses"), saved: () => progressSaved(),
  pool: id => { const s = summonStages("uses").find(r => r.id === id), all = [...s.cards]; return { small: all.filter(c => !zU(c)), boss: all.filter(c => zU(c)) }; },
  bag: () => { const s = Pt(); return { cards: Object.values(s.cards).reduce((a, b) => a + b, 0), kinds: { ...s.cards }, gear: s.inventory.length, orbs: Object.values(s.materials).reduce((a, b) => a + b, 0), jewels: Object.values(s.jewels ?? {}).reduce((a, b) => a + b, 0) }; },
  start: plan => startSummon("uses", plan), g: () => W, inPlaza: () => !W && !X0 && !!ce,
  wear(card) { const s = Pt(), item = { ...Lh(+Object.keys(Ae)[0], 1), quality: 0 }; item.cards = [card]; s.inventory.push(item); Yo(s); },
};`;
await mkdir("test-results", { recursive: true });
for (const [size, options] of [["pc", { viewport: { width: 1280, height: 720 } }], ["phone", { viewport: { width: 390, height: 844 }, mobile: true }]]) {
  const lab = await openStageLab({ ...options, hook }), { page } = lab; page.setDefaultTimeout(30000);
  const bag = () => page.evaluate(() => uses.bag()), plaza = () => page.waitForFunction(() => uses.inPlaza() && document.querySelector("#loading").classList.contains("hidden"), null, { timeout: 60000 });
  const enter = async () => { await page.evaluate(() => uses.go()); await plaza(); };
  const reload = async () => { await page.reload(); await page.waitForFunction(() => window.lab && document.querySelector("#sp-play")?.disabled === false, null, { timeout: 120000 }); };
  const fighting = () => page.waitForFunction(() => uses.g()?.state === "playing" && uses.g().called, null, { timeout: 60000 });
  const openTab = async mode => { await page.evaluate(() => uses.shop()); await page.locator('#shop [data-shop="swap"]').click(); await page.locator(`#shop-swap [data-mode="${mode}"]`).click(); };
  const dialog = () => page.locator("#npc-dialog:not(.hidden)"), closeDialog = () => page.locator("#npc-options button").last().click();
  const shot = name => page.screenshot({ path: `test-results/card-uses-${size}-${name}.png` });
  try {
    await page.evaluate(() => uses.make()); const { small, boss } = await page.evaluate(() => uses.pool("prontera"));
    const cards = { [small[0]]: 5, [small[1]]: 4, [small[2]]: 4, [small[3]]: 1, ...boss[0] ? { [boss[0]]: 3 } : {} };
    await page.evaluate(c => uses.set(c), cards); await enter();
    // 選卡：混搭、自動放入只放小怪卡、每種留一張
    await openTab("summon"); await page.locator("#shop-swap select").selectOption("prontera");
    await page.locator('[data-wager="high"]').click(); assert.ok(await page.locator("#shop-swap [data-go]").isDisabled());
    assert.equal(await page.locator(`#shop-swap .cu-root [data-card="${small[3]}"]`).count(), 0, "只有一張的卡不能用");
    await page.locator("#shop-swap [data-auto]").click(); assert.match(await page.locator("#shop-swap .cu-root .box-title").innerText(), /8／8/);
    if (boss[0]) assert.equal(await page.locator(`#shop-swap .cu-root [data-card="${boss[0]}"].sel`).count(), 0, "王卡不自動放入");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await shot("summon");
    const before = await bag();
    await page.locator("#shop-swap [data-go]").click(); await dialog().waitFor(); await shot("confirm");
    // 確認鈕連點也只開一場
    await page.evaluate(() => { const b = [...document.querySelectorAll("#npc-options button")].at(-1); b.click(); b.click(); });
    await fighting(); assert.equal((await bag()).cards, before.cards, "開打時不扣卡"); await shot("fight");
    assert.equal(await page.evaluate(() => uses.g().enemies.filter(e => !e.dead && !e.def.boss).length), 0, "沒有小怪");
    // 戰鬥中重整：全部退還
    await page.evaluate(() => uses.saved()); await reload(); assert.deepEqual(await bag(), before, "重整後卡片都還在，也沒有獎勵");
    // 中途關掉整個分頁，再從新的分頁進來
    await enter(); await page.evaluate(([a, b, c]) => { uses.start({ stage: "prontera", wager: "high", picked: [a, a, a, b, b, b, c, c] }); }, small); await fighting();
    { const context = page.context(), url = page.url(), other = await context.newPage(); await other.route(/^https:/, r => r.abort()); await other.goto(url, { waitUntil: "domcontentloaded" }); await other.close(); }
    await reload(); assert.deepEqual(await bag(), before);
    // 打贏：扣 8 張、給 3 件裝備與通貨石；結算重複觸發只算一次
    await enter(); await page.evaluate(([a, b, c]) => { uses.start({ stage: "prontera", wager: "high", picked: [a, a, a, b, b, b, c, c] }); }, small); await fighting();
    await page.evaluate(() => { const g = uses.g(); g.hurtPlayer = () => {}; g.damageEnemy(g.called, 1e12, {}); }); await page.waitForFunction(() => uses.g()?.result === "win" || uses.inPlaza());
    await page.evaluate(() => { const g = uses.g(); if (g) { g.finish("win"); g.finish("quit"); g.exitPractice(); } });
    await plaza(); await dialog().waitFor(); await shot("win");
    let now = await bag(); assert.ok([8, 7].includes(before.cards - now.cards), "花 8 張，10% 拿回一張小頭目卡"); assert.equal(now.gear - before.gear, 3); assert.ok(now.orbs > before.orbs); await closeDialog();
    await page.evaluate(() => uses.saved()); await reload(); assert.deepEqual(await bag(), now, "重整後獎勵還在，也沒有再給一次");
    // 放棄與打輸：退一半、沒有獎勵
    for (const [why, act] of [["quit", g => g.exitPractice()], ["dead", g => { g.player.dead = true; }], ["time", g => { g.time = 179.99; }]]) {
      await page.evaluate(c => uses.set(c), cards); await enter(); const start = await bag();
      await page.evaluate(a => { uses.start({ stage: "prontera", wager: "mid", picked: [a[0], a[0], a[0], a[1], a[1]] }); }, small); await fighting();
      if (why === "quit") { await page.evaluate(() => uses.g().state === "playing" && _pause()); assert.match(await page.locator("#btn-quit").innerText(), /放棄（退回 2 張卡）/); await shot("pause"); await page.locator("#btn-quit").click(); }
      else await page.evaluate(`(${act})(uses.g())`);
      await plaza(); await dialog().waitFor(); assert.match(await page.locator("#npc-text").innerText(), /退回 2 張/); await closeDialog();
      const end = await bag(); assert.deepEqual([start.cards - end.cards, end.gear - start.gear, end.orbs - start.orbs], [3, 0, 0], why);
    }
    // 打到一半，卡片在別的地方花掉了：不給獎勵也不多扣
    await page.evaluate(c => uses.set(c), cards); await enter(); await page.evaluate(a => { uses.start({ stage: "prontera", wager: "low", picked: [a, a, a] }); }, small[0]); await fighting();
    await page.evaluate(a => { uses.set({ [a]: 2 }); }, small[0]); const poor = await bag();
    await page.evaluate(() => { const g = uses.g(); g.hurtPlayer = () => {}; g.damageEnemy(g.called, 1e12, {}); }); await plaza(); await dialog().waitFor(); assert.match(await page.locator("#npc-text").innerText(), /已經在別的地方用掉/); await closeDialog(); assert.deepEqual(await bag(), poor);
    // 轉蛋：自動放入、排除、連點只轉一次、鑲著的不算
    await page.evaluate(a => { uses.set({ [a[0]]: 9, [a[1]]: 9, [a[2]]: 9, [a[3]]: 1 }); uses.wear(a[3]); }, small);
    await openTab("gacha"); await page.locator("#shop-swap [data-skip]").click(); await page.locator(`#shop-swap .cu-root [data-card="${small[0]}"]`).click(); await page.locator("#shop-swap [data-skip]").click();
    await page.locator("#shop-swap [data-auto]").click(); assert.match(await page.locator("#shop-swap .cu-root .box-title").innerText(), /10／10/); assert.equal(await page.locator(`#shop-swap .cu-root [data-card="${small[0]}"].sel`).count(), 0, "排除的不放"); await shot("gacha");
    let pull = await bag(); await page.evaluate(() => { const go = document.querySelector("#shop-swap [data-go]"); go.click(); go.click(); document.querySelector("#shop-swap [data-go]").click(); });
    now = await bag(); assert.equal(pull.cards - now.cards, 9); assert.ok(now.kinds[small[0]] >= 9 && now.kinds[small[1]] >= 1 && now.kinds[small[2]] >= 1); await page.locator("#shop-swap .cu-won").waitFor(); await shot("gacha-won");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.evaluate(() => uses.saved()); await reload(); assert.deepEqual((await bag()).kinds, now.kinds); await enter(); await openTab("gacha"); assert.equal(await page.locator(`#shop-swap .cu-root .cu-off[data-card="${small[0]}"]`).count(), 1, "排除清單有記住");
    // 舊的指定兌換照舊能用
    await page.locator('#shop-swap [data-mode="swap"]').click(); await page.locator("#shop-swap .cu-swap .cx-targets").waitFor();
    assert.deepEqual(lab.errors, []); console.log("PASS", size);
  } catch (error) { await shot("failed").catch(() => {}); throw error; } finally { await lab.close(); }
}
