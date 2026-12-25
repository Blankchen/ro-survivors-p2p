// 天賦樹：手機上真的拖曳、縮放、搜尋、點亮路線、選精通、放卡片、退點、重置、點昇華，重新整理後還在，進場時真的帶著。
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";

const lab = await openLab({ viewport: { width: 390, height: 844 } });
try {
  const page = await lab.person("star"); page.setDefaultTimeout(10000);
  const tab = async (job = "rune_knight", third = 0, fresh = false) => {
    await page.evaluate(([job, third, fresh]) => jobsLab.enter(!fresh && jobsLab.read() || Object.assign(jobsLab.hero(job, { third }), { equipped: {} })), [job, third, fresh]);
    await page.waitForFunction(() => jobsLab.plaza());
    await page.evaluate(() => { jobsLab.openCharacter(); document.querySelector('[data-tab="talents"]')?.click(); });
    await page.waitForSelector(".tree-canvas canvas", { state: "visible" });
    await page.waitForTimeout(400);
  };
  const reload = async () => { await page.waitForTimeout(800); await page.reload(); await page.waitForFunction(() => window.jobsLab && !document.querySelector("#sp-play")?.disabled, null, { timeout: 120000 }); };
  const read = () => page.evaluate(() => { const c = jobsLab.read(); return { ...c.skillTree, run: c.runSkills, talents: c.talents }; });
  const left = async () => Number(await page.locator(".star-head b").innerText());
  const act = name => page.locator(`[data-act="${name}"]`).click();
  /** 搜尋名稱，點結果。 */
  const find = async id => {
    const name = await page.evaluate(id => jobsLab.skills[id].name, id);
    await page.locator(".tree-find input").fill(name); await page.locator(`.tree-find [data-go="${id}"]`).click();
    return page.locator(".star-detail").innerText();
  };
  await tab();

  // 每一招都在樹上、圖示與名稱齊全；一開始已照推薦路線點好。
  const every = await page.evaluate(async () => {
    const chart = await import(new URL("extensions/content/star/chart.js", document.baseURI)), { nodeIcon } = await import(new URL("extensions/content/star/art.js", document.baseURI)), { nodes } = chart.graph(), all = jobsLab.sky().flatMap(r => r.skills), list = [...nodes.values()];
    const size = { small: 13, skill: 34, big: 29, socket: 23, keystone: 45, start: 56 };
    let close = 0; for (const [i, a] of list.entries()) for (const b of list.slice(i + 1)) if (Math.hypot(a.x - b.x, a.y - b.y) < size[a.type] + size[b.type]) close++;
    return { n: all.length, unique: new Set(all).size, off: all.filter(id => nodes.get(id)?.type !== "skill"), noIcon: all.filter(id => !jobsLab.icon(jobsLab.skills[id].icon)), close,
      missing: Object.keys(jobsLab.skills).filter(id => jobsLab.skills[id].kind === "weapon" && jobsLab.skills[id].create && !id.startsWith("atk_") && !all.includes(id)) };
  });
  console.log("skills on the tree:", every.n);
  assert.deepEqual(every, { n: every.n, unique: every.n, off: [], noIcon: [], close: 0, missing: [] });
  assert.equal(await left(), 0);
  assert.match(await page.locator(".star-panel").innerText(), /推薦路線幫你點好/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "手機畫面不可左右捲動");
  for (const box of await page.locator(".tree-tools button").all()) { const { width, height } = await box.boundingBox(); assert.ok(width >= 40 && height >= 40); }
  await lab.shot(page, "tree-start");

  // 重置後從起點走出去：先看說明與點數，再點亮；自動帶進場。
  const old = (await read()).talents;
  await act("reset"); assert.equal(await left(), 60);
  let text = await find("bash");
  const cost = Number(text.match(/點亮這條路（(\d+) 點）/)[1]);
  assert.equal(await left(), 60, "只看說明不會花點");
  await act("take"); assert.equal(await left(), 60 - cost);
  assert.ok((await read()).nodes.includes("bash") && (await read()).run.includes("bash"));
  // 走進法師的地盤
  text = await find("meteor_storm"); assert.match(text, /二轉/);
  await lab.shot(page, "tree-route");
  await act("take"); const far = await left();
  assert.ok(far > 0 && far < 60 - cost); assert.ok((await read()).run.includes("meteor_storm"));
  await act("main"); assert.equal((await read()).main, "meteor_storm");
  // 說明開著時樹還看得到，選到的節點不會被蓋住
  const seen = await page.evaluate(() => document.querySelector(".star-detail").getBoundingClientRect().top - document.querySelector(".tree-canvas").getBoundingClientRect().top);
  assert.ok(seen > 200, `樹露出 ${seen}px`);
  // 兩種精通擇一
  await page.locator('[data-side="a"]').click(); assert.equal((await read()).paths.meteor_storm, "a");
  await lab.shot(page, "tree-skill");
  // 退掉中間的點會連帶，按錯可以復原
  await find("bash"); await act("drop"); assert.ok(await left() > far);
  await act("undo"); assert.equal(await left(), far);
  // 退掉外職技能就不再帶進場；自己職業的技能本來就能帶
  await find("meteor_storm"); await act("drop"); assert.deepEqual((await read()).run, ["bash"]);
  await act("undo"); await act("carry"); assert.deepEqual((await read()).run, ["bash", "meteor_storm"]);

  // 畫布：點節點、拖曳、縮放、看全圖、全螢幕
  await page.locator('[data-tool="home"]').click(); await page.waitForTimeout(200);
  const canvas = page.locator(".tree-canvas canvas"); await canvas.scrollIntoViewIfNeeded();
  let box = await canvas.boundingBox(); const middle = () => [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.click(...middle()); assert.match(await page.locator(".star-detail").innerText(), /起點/);
  await canvas.scrollIntoViewIfNeeded(); box = await canvas.boundingBox();
  await page.mouse.move(...middle()); await page.mouse.down(); await page.mouse.move(middle()[0] + 90, middle()[1] + 20, { steps: 5 }); await page.mouse.up();
  await page.waitForTimeout(150); const moved = await canvas.screenshot();
  await page.locator('[data-tool="in"]').click(); await page.waitForTimeout(200); assert.ok(!moved.equals(await canvas.screenshot()));
  await page.locator('[data-tool="all"]').click(); await page.waitForTimeout(300); await lab.shot(page, "tree-all");
  await page.locator('[data-tool="full"]').click(); assert.equal(await page.locator(".tree-panel.full").count(), 1); await page.waitForTimeout(300); await lab.shot(page, "tree-full");
  await page.locator('[data-tool="full"]').click(); assert.equal(await page.locator(".tree-panel.full").count(), 0);

  // 推薦路線
  await page.locator('[data-open="plans"]').click(); await page.locator('[data-plan="deep"]').click();
  assert.equal(await left(), 0); assert.ok((await read()).nodes.includes("knight.k"));

  // 昇華：退一條、點另一條，學會的招數可以直接帶
  await page.locator('.tree-job[data-job="@third"]').click();
  assert.equal(await left(), 0);
  await page.locator('[data-arm="1.0"]').click(); await page.locator("[data-arm-set]").click(); assert.equal(await left(), 4);
  await page.locator('[data-arm="2.3"]').click(); await page.locator("[data-arm-set]").click();
  assert.deepEqual((await read()).asc, [4, 0, 4]);
  const taught = await page.locator("[data-carry]").first().getAttribute("data-carry"), on = (await read()).run.includes(taught);
  if (!on) await page.locator("[data-carry]").first().click();
  assert.ok((await read()).run.includes(taught));
  await lab.shot(page, "tree-ascend");

  // 重新整理後都在，舊的配點沒動
  const before = await read(); await reload(); await tab();
  assert.deepEqual(await read(), before); assert.deepEqual(before.talents, old); assert.equal(await left(), 0);

  // 卡片星位：能力值真的變、卡片不減少
  await page.evaluate(async () => { const chart = await import(new URL("extensions/content/star/chart.js", document.baseURI)), c = jobsLab.read(), cards = jobsLab.gear.cards; const id = Number(Object.keys(cards).find(id => cards[id].bonuses.length && !cards[id].uniquePerCharacter)); c.cards[id] = 1; c.skillTree.nodes = []; chart.take(c, "card0"); chart.setCard(c, "card0", null); window.jobsLab.save(c); window.card = id;
    const stats = c => { const s = jobsLab.stats(c); delete s.ext; return JSON.stringify(s); }, plain = stats(c); chart.setCard(c, "card0", id); window.cardWorks = stats(c) !== plain && c.cards[id] === 1; });
  assert.ok(await page.evaluate(() => window.cardWorks));

  // 進場：點亮的外職技能開場就帶著，傷害用最高的攻擊力；基石真的生效
  const fight = await page.evaluate(async () => {
    const L = jobsLab, chart = await import(new URL("extensions/content/star/chart.js", document.baseURI)), c = L.read();
    c.skillTree.nodes = []; for (const id of ["bash", "meteor_storm"]) if (!chart.take(c, id)) throw Error(id); c.runSkills = ["bash", "meteor_storm"];
    await L.enter(c); await L.launch("jobs-lab", "prontera");
    const game = L.world(), carried = game.weapons.map(w => w.id), lost = game.snapshot().weapons.map(w => w.id).filter(id => !carried.includes(id));
    return { carried, lost, power: game.weapons.find(w => w.id === "meteor_storm").power(game) >= Math.max(game.stats.powerMelee, game.stats.powerMagic) };
  });
  for (const id of ["bash", "meteor_storm"]) assert.ok(fight.carried.includes(id), `${id} 開場就帶著`);
  assert.ok(fight.power); assert.deepEqual(fight.lost, []);
  const stones = await page.evaluate(async () => {
    const L = jobsLab, chart = await import(new URL("extensions/content/star/chart.js", document.baseURI)), out = {};
    const go = async ids => { const c = L.read(); c.skillTree = { nodes: [], asc: [0, 0, 0], main: "bash" }; for (const id of ids) if (!chart.take(c, id)) throw Error(id); const game = await L.battle(c, 2); L.reset(game, ["bash"]); return game; };
    const cd = game => game.weapons.find(w => w.id === "bash").finalCooldown(game);
    let game = await go([]); const plain = { cd: cd(game), double: game.stats.doubleChance };
    game = await go(["sage.k"]); out.twin = [game.stats.doubleChance > plain.double + .99, cd(game) / plain.cd > 1.2];
    game = await go(["knight.k"]); game.hp = 100; game.healPlayer(100); out.heal = Math.round(game.hp) < 170;
    game = await go(["crusader.k"]); game.stats.critChance = 5; let crits = 0; const add = game.addNumber; game.addNumber = function (...a) { if (a[6]) crits++; return add.apply(this, a); }; for (let i = 0; i < 20; i++) game.damageEnemy(game.labMobs[0], 10, { src: "bash" }); out.crits = crits;
    return out;
  });
  assert.deepEqual(stones, { twin: [true, true], heal: true, crits: 0 });

  // 每個三轉職業都有天賦樹與昇華，點數花得完、進場不出錯
  const jobs = await page.evaluate(async () => {
    const L = jobsLab, chart = await import(new URL("extensions/content/star/chart.js", document.baseURI)), out = [];
    for (const id of L.jobs.thirdDefs.keys()) { const c = L.hero(id, { third: 0 }), s = chart.starState(c), load = L.loadout(c); if (!s || s.left || !load.learned.length || id !== "super_novice" && !chart.ascendancy(c)) out.push(id); }
    return out;
  });
  assert.deepEqual(jobs, []);
  assert.deepEqual(lab.errors, []);
  console.log("PASS talent tree");
} finally { await lab.close(); }
