// 手機上真的用職業星盤：舊角色改用、點推薦路線、點星星換終點、退點、復原、重新整理後還在、進場生效、換得回舊天賦。加 desktop 用電腦版寬度。
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";
const phone = !process.argv.includes("desktop"), tag = phone ? "phone" : "desktop", lab = await openLab({ viewport: phone ? { width: 390, height: 844 } : { width: 1180, height: 800 } });
const run = async (job, routes, big) => {
  const page = await lab.person(job); page.setDefaultTimeout(10000);
  const open = async () => { await page.evaluate(job => jobsLab.enter(jobsLab.read() ?? jobsLab.hero(job, { third: 0 })), job); await page.waitForFunction(() => jobsLab.plaza()); await page.evaluate(() => { jobsLab.openCharacter(); document.querySelector('[data-tab="talents"]').click(); }); };
  const saved = () => page.evaluate(() => { const c = jobsLab.read(); return { tree: c.thirdJob.tree ?? null, talents: c.thirdJob.talents, native: c.talents, star: c.starChart ?? null, run: c.runSkills ?? null }; });
  const lit = () => page.evaluate(() => { const c = jobsLab.read(); return [jobsLab.tree.lit(c), jobsLab.pool(c)]; });
  await open(); const before = await saved();
  await page.locator('[data-job="@third"]').click(); await page.locator("[data-tree-on]").click();
  assert.ok((await saved()).tree.on); assert.equal(await page.locator(".tree-board").count(), 0); assert.equal(await page.locator(".tree-job").count(), 0);
  await lab.shot(page, `tree-${job}-first-${tag}`);
  for (const key of routes) {
    if (!await page.locator(`[data-route="${key}"]`).count()) await page.locator('[data-do="routes"]').click();
    if (key === routes[0]) await lab.shot(page, `tree-${job}-routes-${tag}`);
    await page.locator(`[data-route="${key}"]`).click(); await page.waitForTimeout(200);
    const [skills, pool] = await lit(); assert.ok(skills.length >= 3 && skills.length <= 6, skills.join()); assert.deepEqual([...pool].sort(), [...skills].sort());
    await page.locator(".tm").evaluate(el => el.scrollIntoView()); await lab.shot(page, `tree-${job}-${key}-${tag}`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  // 點技能星看兩個終點，免費換成另一個
  await page.locator(`[data-go="${big}"]`).click(); assert.equal(await page.locator(".tm-ends article").count(), 2);
  await page.locator(".tm-sheet").evaluate(el => el.scrollIntoView({ block: "end" })); await lab.shot(page, `tree-${job}-sheet-${tag}`);
  const other = page.locator(".tm-ends article:not(.on) [data-on]"), swap = await other.getAttribute("data-on"), spent = (await saved()).tree.nodes.length;
  assert.ok((await other.boundingBox()).height >= 40);
  await other.click(); let now = await saved(); assert.ok(now.tree.nodes.includes(swap)); assert.equal(now.tree.nodes.length, spent);
  await page.locator('[data-do="undo"]').click(); assert.ok(!(await saved()).tree.nodes.includes(swap));
  await page.locator(`[data-star="${big}"]`).click({ force: true }); await page.locator(`[data-off="${big}"]`).click(); assert.ok(!(await lit())[0].includes(big)); await page.locator('[data-do="undo"]').click(); assert.ok((await lit())[0].includes(big));
  await page.locator('[data-zoom="0"]').click(); const map = await page.evaluate(() => { const b = document.querySelector(".tm-map"), s = b.firstElementChild.getBoundingClientRect(); return [s.width <= b.clientWidth + 1, s.height <= b.clientHeight + 1]; }); assert.deepEqual(map, [true, true]);
  await lab.shot(page, `tree-${job}-all-${tag}`);
  await page.waitForTimeout(800); now = await saved(); await page.reload(); await page.waitForFunction(() => window.jobsLab && !document.querySelector("#sp-play")?.disabled, null, { timeout: 120000 }); assert.deepEqual(await saved(), now);
  const fight = await page.evaluate(async () => { const c = jobsLab.read(), g = await jobsLab.battle(c, 6), start = g.slots.slice(); jobsLab.reset(g, jobsLab.tree.lit(c)); jobsLab.run(g, 12);
    const fresh = g.freshChoices().map(x => x.id).filter(id => jobsLab.skills[id].kind === "weapon"), top = [...g.dmgLog].map(([k, p]) => [k, [...p.values()].reduce((a, b) => a + b, 0)]).sort((a, b) => b[1] - a[1])[0][0]; return { lit: jobsLab.tree.lit(c), start, fresh, top, rules: g.stats.ext.rules.length, form: g.stats.ext.form, star: !!g.stats.ext.star, gems: !!g.stats.ext.gems }; });
  console.log(job, JSON.stringify(fight)); assert.deepEqual([...fight.start].sort(), [...fight.lit].sort()); assert.deepEqual(fight.fresh, []); assert.ok(fight.lit.includes(fight.top) && !fight.star && !fight.gems && Object.keys(fight.form).length);
  await page.reload(); await page.waitForFunction(() => window.jobsLab && !document.querySelector("#sp-play")?.disabled, null, { timeout: 120000 }); await open();
  await page.locator('[data-do="old"]').click(); const back = await saved(); assert.equal(back.tree.on, false); assert.deepEqual({ ...back, tree: null }, { ...before, tree: null }); assert.ok(await page.locator(".tree-job").count() >= 2);
};
try {
  await Promise.all([run("guillotine_cross", ["blade", "execute", "venom"], "third_poison_smoke"), run("warlock", ["comet", "sphere", "frost"], "third_jack_frost"),
    run("rune_knight", ["spear", "rune", "dragon"], "third_dragon_breath"), run("ranger", ["rain", "trap", "warg"], "third_warg_strike"), run("arch_bishop", ["light", "judge", "grove"], "third_epiclesis")]);
  assert.deepEqual(lab.errors, []); console.log("PASS tree");
} finally { await lab.close(); }
