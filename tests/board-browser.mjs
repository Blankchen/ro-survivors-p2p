// 大星盤（手機與電腦）：改版通知、一鍵點好、點一顆連同整條路點亮、復原、重置、搜尋、換招、嵌珠寶、重新整理後還在、
// 打贏掉珠寶、進場帶的招與星盤一致、流派代碼帶得過去、自動往下點。
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";

const SIZES = { phone: [{ width: 390, height: 844 }, true, "guillotine_cross", "execute"], pc: [{ width: 1280, height: 800 }, false, "warlock", "comet"] };
await Promise.all(Object.entries(SIZES).filter(([size]) => !process.argv[2] || size === process.argv[2]).map(async ([size, [viewport, mobile, job, route]]) => {
  const lab = await openLab({ viewport, mobile });
  try {
    const page = await lab.person("board"); page.setDefaultTimeout(20000);
    const saved = () => page.evaluate(() => jobsLab.read().board), left = async () => Number(await page.locator(".tm-bar strong b").innerText());
    const plaza = () => page.waitForFunction(() => window.jobsLab?.plaza() && document.querySelector("#loading").classList.contains("hidden"), null, { timeout: 120000 });
    const talents = async () => { await page.evaluate(() => { jobsLab.openCharacter(); document.querySelector('[data-tab="talents"]').click(); }); await page.locator(".bd .tm-svg").waitFor(); await page.waitForTimeout(400); };
    const press = name => page.locator(`.bd [data-do="${name}"]`).click();
    const fits = async where => {
      const at = await page.evaluate(() => ({ wide: document.documentElement.scrollWidth <= innerWidth, text: document.querySelector(".bd").innerText, small: [...document.querySelectorAll(".bd button")].filter(b => b.offsetParent && !b.closest(".tm-map")).map(b => [b.innerText, b.getBoundingClientRect().height]).filter(b => b[1] < 39.5) }));
      assert.ok(at.wide, `${where}：不可左右捲動`); assert.doesNotMatch(at.text, /undefined|NaN|天賦點|昇華|獨奏|舊版/, where); if (mobile) assert.deepEqual(at.small, [], `${where}：按鈕太小`);
    };
    /** 真的用手指或滑鼠點那顆星。 */
    const tap = async id => {
      const at = await page.evaluate(id => { const star = document.querySelector(`[data-star="${id}"]`); star.scrollIntoView({ block: "center", inline: "center" }); const r = star.querySelector(".tm-ring").getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, id);
      if (mobile) await page.touchscreen.tap(...at); else await page.mouse.click(...at);
      await page.locator(`[data-star="${id}"].picked`).waitFor();
    };

    // 改版前的存檔：打開就換好最像的路線，通知只出現一次，舊資料原封不動。
    await page.evaluate(async job => { const c = jobsLab.hero(job, { third: 0 }); delete c.board; await jobsLab.enter(c); }, job); await plaza();
    const old = () => page.evaluate(() => { const c = jobsLab.read(); return JSON.stringify([c.talents, c.spec, c.thirdJob]); }), kept = await old(), ready = async () => { await page.reload(); await page.waitForFunction(() => window.jobsLab && !document.querySelector("#sp-play")?.disabled, null, { timeout: 120000 }); };
    await ready(); await page.evaluate(() => jobsLab.enter(jobsLab.read())); await plaza(); assert.equal(await old(), kept, "舊點數原封不動留著");
    await talents(); await fits("通知"); await lab.shot(page, `board-${size}-1-news`);
    assert.match(await page.locator(".bd-news").innerText(), /星盤換新了/);
    await press("seen"); assert.equal(await page.locator(".bd-news").count(), 0); assert.equal((await saved()).news, undefined);

    // 一鍵點好 → 重置 → 點一顆連路點亮 → 復原兩次回到一鍵點好的樣子。
    if (!await page.locator("[data-route]").count()) await press("routes");
    assert.ok(await page.locator("[data-route]").count() >= 3); await fits("推薦路線"); await lab.shot(page, `board-${size}-2-routes`);
    await page.locator(`[data-route="${route}"]`).click();
    const plan = (await saved()).nodes; assert.equal(plan.length, 50); assert.equal(await left(), 0); assert.equal((await saved()).path, route);
    await page.waitForTimeout(300); await lab.shot(page, `board-${size}-3-filled`);
    await press("reset"); assert.equal(await left(), 50);
    await tap("stun.B"); const cost = await page.locator("[data-on]").innerText(), n = Number(cost.match(/(\d+) 點/)[1]); assert.ok(n > 1, cost);
    assert.equal(await page.locator(".tm-star.plan").count(), n, "先畫出要走的路"); await lab.shot(page, `board-${size}-4-path`);
    await page.locator("[data-on]").click(); assert.equal(await left(), 50 - n); assert.equal((await saved()).nodes.length, n);
    await press("undo"); assert.equal(await left(), 50); await press("undo"); assert.equal(await left(), 50 - n, "復原也能退回來");
    await page.locator("[data-off]").click(); assert.equal(await left(), 50 - n + 1);
    if (!await page.locator("[data-route]").count()) await press("routes");
    await page.locator(`[data-route="${route}"]`).click(); assert.deepEqual((await saved()).nodes, plan);

    // 搜尋只標亮，不動配點；放大縮小與回到自己這邊。
    await page.locator(".bd-find").fill("暴擊"); assert.ok(await page.locator(".tm-star.hit").count() > 5); assert.match(await page.locator(".bd-hits").innerText(), /找到 \d+ 顆/);
    await page.locator(".bd-find").press("Enter"); await lab.shot(page, `board-${size}-5-find`); await page.locator(".bd-find").fill("");
    const width = () => page.evaluate(() => +document.querySelector(".tm-svg").getAttribute("width")), wide = await width();
    await page.locator('[data-zoom="1.35"]').click(); assert.ok(await width() > wide); await page.locator('[data-zoom="0"]').click(); const all = await width(); assert.ok(all <= viewport.width); await page.locator('[data-zoom="home"]').click(); assert.ok(await width() > all);

    // 四個縮放按鈕不蓋到圖；手機橫放看全圖也一樣。
    const clear = () => page.evaluate(() => document.querySelector(".tm-zoom").getBoundingClientRect().top >= document.querySelector(".tm-map").getBoundingClientRect().bottom);
    assert.ok(await clear(), "縮放按鈕擋到星星");
    if (mobile) {
      await page.setViewportSize({ width: viewport.height, height: viewport.width }); await page.locator('[data-zoom="0"]').click(); await page.locator(".tm-frame").scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
      assert.ok(await clear(), "橫放時縮放按鈕擋到星星"); await fits("橫放"); await lab.shot(page, `board-${size}-5b-landscape`); await page.setViewportSize(viewport); await page.locator('[data-zoom="home"]').click();
    }
    assert.equal(await page.locator('#charpanel [data-tab="talents"]').innerText(), "星盤");

    // 換一招、換打法、重置帶進場。
    const lit = () => page.evaluate(() => jobsLab.tree.lit(jobsLab.read())), was = await lit(); assert.equal(was.length, 6);
    await page.locator("#cp-opening [data-pick]").click(); await page.locator("[data-kit-row]").first().waitFor(); assert.equal(await page.locator("[data-kit-row].on").count(), 6);
    assert.ok(await page.locator("[data-kit-row]:not(.on) [data-kit]").first().isDisabled(), "帶滿就不能再加");
    await page.locator(`[data-kit-row="${was[5]}"] [data-kit].on`).click(); assert.equal((await lit()).length, 5);
    const fresh = page.locator("[data-kit-row]:not(.on):not(.none)").first(), id = await fresh.getAttribute("data-kit-row"); await fresh.locator("[data-kit]").first().click();
    assert.ok((await lit()).includes(id)); await fits("換招"); await lab.shot(page, `board-${size}-6-kit`);
    await press("kitback"); assert.deepEqual(await lit(), was); await press("kit"); assert.equal(await page.locator("[data-kit-row]").count(), 0);
    assert.deepEqual((await saved()).nodes, plan, "換招不動星星");

    // 打輸不掉珠寶；第一次打贏一定掉一顆，結算寫得出來。
    const finish = win => page.evaluate(async win => { const L = jobsLab, game = await L.battle(L.read(), 1); game.time = 300; game.state = "over"; game.events.onGameOver(win); }, win);
    const owned = () => page.evaluate(() => Object.entries(jobsLab.stash().materials).filter(([id, n]) => id.startsWith("star_jewel_") && n));
    await finish(false); await page.waitForSelector("#go-stats .go-box"); assert.deepEqual(await owned(), []);
    await finish(true); await page.waitForSelector(".go-jewel"); assert.equal((await owned()).length, 1); assert.match(await page.locator(".go-jewel").innerText(), /獲得珠寶/);
    await page.locator(".go-jewel").scrollIntoViewIfNeeded(); await lab.shot(page, `board-${size}-7-drop`);

    // 嵌珠寶：能力真的變，重新整理後星盤、珠寶都還在，通知不再出現。
    await ready();
    await page.evaluate(async () => { const L = jobsLab, s = L.stash(); Object.assign(s.materials, { star_jewel_stone: 6, star_jewel_focus: 3 }); L.saveStash(s); await L.enter(L.read()); });
    await plaza(); await talents(); assert.deepEqual((await saved()).nodes, plan); assert.equal(await page.locator(".bd-news").count(), 0);
    let gem = plan.find(id => /gem/.test(id));
    if (!gem) { await press("reset"); gem = await page.locator(".tm-star.gem:not(.closed)").first().getAttribute("data-star"); await tap(gem); await page.locator("[data-on]").click(); } else await tap(gem);
    const stats = () => page.evaluate(() => { const s = jobsLab.stats(jobsLab.read()); delete s.ext; return JSON.stringify(s); }), before = await stats(), pick = (await saved()).jewels?.[gem] === "stone" ? "focus" : "stone"; // 自動配點會先嵌好，換成另一顆
    await page.locator(`[data-jewel="${pick}"]`).click(); assert.equal((await saved()).jewels[gem], pick); assert.notEqual(await stats(), before); await fits("珠寶"); await lab.shot(page, `board-${size}-8-jewel`);
    await ready();
    await page.evaluate(() => jobsLab.enter(jobsLab.read())); await plaza(); await talents(); assert.equal((await saved()).jewels[gem], pick);

    // 進場：開場一招，其餘等升級學；帶的招和星盤一樣。
    const kit = await lit(); await page.evaluate(async () => { await jobsLab.launch("jobs-lab", "payon"); jobsLab.world().hurtPlayer = () => {}; }); await page.locator("#loading").waitFor({ state: "hidden" });
    const run = await page.evaluate(() => { const g = jobsLab.world(); return { have: g.weapons.map(w => w.id).filter(id => id !== g.basicAttack), locked: g.snapshot().battleCards.locked }; });
    assert.equal(run.have.length, 1); assert.deepEqual(new Set([...run.have, ...run.locked]), new Set(kit)); await page.waitForTimeout(1200); await lab.shot(page, `board-${size}-9-battle`);

    assert.deepEqual(lab.errors, []); console.log("PASS", size, job);
  } catch (error) { if (lab.pages[0]) await lab.shot(lab.pages[0], `board-${size}-failed`); throw error; } finally { await lab.close(); }
}));
