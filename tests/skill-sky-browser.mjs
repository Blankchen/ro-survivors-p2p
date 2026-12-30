// 更換技能（進階二轉）：手機上讓騎士點亮法師、三轉外職技能，設主修，重新整理後還在，真的進場時一開始就帶著並打得出傷害。
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";
const lab = await openLab({ viewport: { width: 390, height: 844 } });
try {
  const page = await lab.person("sky");
  const open = async () => {
    await page.evaluate(() => jobsLab.enter(jobsLab.read() ?? Object.assign(jobsLab.hero("rune_knight", { third: 0 }), { equipped: {} })));
    await page.waitForFunction(() => jobsLab.plaza());
    await page.evaluate(() => { jobsLab.openCharacter(); document.querySelector('[data-tab="talents"]')?.click(); });
    await page.locator(".star-tab").click(); await page.locator('#cp-opening [data-pick]').click(); await page.waitForTimeout(300);
  };
  const read = () => page.evaluate(() => { const c = jobsLab.read(); return { run: c.runSkills, star: c.starChart?.skills, main: c.starChart?.main }; });
  const pick = async id => {
    const row = await page.evaluate(id => { const { line, job } = jobsLab.sky().find(r => r.skills.includes(id)) ?? {}; return { line, job }; }, id);
    assert.ok(row.line, `${id} 在星圖裡`);
    await page.locator(`[data-line="${row.line}"]`).click();
    const tab = page.locator(`[data-skyjob="${row.job}"]`); if (await tab.count()) await tab.click();
    await page.locator(`.sky-node[data-skill="${id}"]`).click({ timeout: 8000 });
    return page.locator(".sk-pick .star-detail").innerText();
  };
  await open();
  assert.equal(await page.locator("[data-line]").count(), 10);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const every = await page.evaluate(() => { const rows = jobsLab.sky(), all = rows.flatMap(r => r.skills); return { n: all.length, unique: new Set(all).size, noIcon: all.filter(id => !jobsLab.icon(jobsLab.skills[id].icon)), noName: rows.filter(r => !r.name).length,
    missing: Object.keys(jobsLab.skills).filter(id => jobsLab.skills[id].kind === "weapon" && jobsLab.skills[id].create && !id.startsWith("atk_") && !all.includes(id)) }; });
  assert.deepEqual([every.unique, every.noIcon, every.noName, every.missing], [every.n, [], 0, []]);
  console.log("skills in the sky:", every.n);

  assert.match(await pick("meteor_storm"), /外職技能/);
  await lab.shot(page, "sky-preview");
  await page.locator('[data-act="light"]').click();
  await page.locator('[data-act="main"]').click();
  await pick("axe_tornado"); await page.locator('[data-act="light"]').click();
  await pick("shield_bash"); await page.locator('[data-act="light"]').click();
  await pick("roundhouse"); await page.locator('[data-act="light"]').click();
  await pick("third_comet"); await page.locator('[data-act="light"]').click();
  const want = ["meteor_storm", "axe_tornado", "shield_bash", "roundhouse", "third_comet"];
  let now = await read();
  assert.deepEqual(now.run, want); assert.equal(now.main, "meteor_storm"); assert.ok(now.star.includes("third_comet"));
  await page.locator(".star-panel").evaluate(e => e.scrollIntoView()); await lab.shot(page, "sky-lit");

  // 帶滿之後點不了，拿下一招又可以。
  const count = async () => [Number(await page.locator(".sky-head b").innerText()), Number((await page.locator(".sky-head small").innerText()).slice(1))];
  const [start, max] = await count(), added = ["firebolt", "coldbolt", "lightning", "napalm"].slice(0, max - start);
  for (const id of added) { await pick(id); assert.ok(await page.locator('[data-act="light"]').isEnabled(), `${id} 點得了`); await page.locator('[data-act="light"]').click(); }
  assert.deepEqual(await count(), [max, max]);
  assert.match(await pick("fire_wall"), /帶滿/);
  assert.ok(await page.locator('[data-act="light"]').isDisabled());
  await page.locator(`.sky-slots [data-skill="roundhouse"]`).click(); await page.locator('[data-act="unlight"]').click();
  assert.ok(!(await read()).run.includes("roundhouse")); assert.ok(!(await read()).star.includes("roundhouse"));

  await page.waitForTimeout(800); await page.reload(); await page.waitForFunction(() => window.jobsLab && !document.querySelector("#sp-play")?.disabled, null, { timeout: 120000 });
  now = await read(); assert.deepEqual(now.run, [...want.filter(id => id !== "roundhouse"), ...added]);
  const fight = await page.evaluate(async () => {
    await jobsLab.enter(jobsLab.read()); await jobsLab.launch("jobs-lab", "prontera");
    const game = jobsLab.world(), { learnSkill } = await import(new URL("extensions/content/run-jobs.js", document.baseURI)), open = game.slots.length; for (const id of game.snapshot().battleCards?.locked ?? []) { game.addWeapon(id); learnSkill(game, id); }
    const carried = game.weapons.map(w => w.id), snap = game.snapshot(), lost = snap.weapons.map(w => w.id).filter(id => !carried.includes(id));
    return { open, carried, lost, free: [...game.stats.ext.starFree], power: game.weapons.find(w => w.id === "meteor_storm").power(game) >= Math.max(game.stats.powerMelee, game.stats.powerMagic) };
  });
  for (const id of ["meteor_storm", "axe_tornado", "shield_bash", "third_comet"]) assert.ok(fight.carried.includes(id), `${id} 帶進場`); assert.equal(fight.open, 1);
  assert.ok(fight.free.includes("meteor_storm") && fight.power); assert.deepEqual(fight.lost, []);
  assert.deepEqual(lab.errors, []);
  console.log("PASS skill sky");
} finally { await lab.close(); }
