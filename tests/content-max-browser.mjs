// 真瀏覽器：每個可選職業都能從建角畫面建立，一開始就是滿等三轉，並真的打得出三轉招式；重置全部免費。
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";

const lab = await openLab();
try {
  const page = await lab.person("Max");
  await page.click("#sp-play");
  await page.locator("#charselect:not(.hidden)").waitFor();
  const create = async (index, name) => {
    await page.locator("#charselect .char-slot.empty, #charselect .slot.empty, #btn-create, #btn-new").first().click({ timeout: 3000 }).catch(() => {});
    if (!await page.locator("#charcreate:not(.hidden)").count()) await page.locator("#charselect button").filter({ hasText: /建立|新角色|創/ }).first().click();
    await page.locator("#charcreate:not(.hidden)").waitFor();
    const jobs = await page.locator("#cc-jobs .job-btn").allInnerTexts();
    if (index === null) return jobs;
    await page.locator("#cc-jobs .job-btn").nth(index).click();
    await page.fill("#cc-name", name);
    return jobs;
  };
  const names = await create(null);
  console.log(names.join("、"));
  assert.equal(names.length, 22, "16 種三轉，加上 6 個系的超級初心者");
  assert.equal(new Set(names).size, names.length);
  assert.ok(names.every(name => /[一-鿿]/.test(name)));
  await page.locator("#cc-jobs .job-btn").filter({ hasText: "咒術士" }).click();
  await page.fill("#cc-name", "Mage");
  await lab.shot(page, "max-1-create");
  await page.click("#cc-ok");
  await page.locator("#charselect:not(.hidden)").waitFor();
  await lab.shot(page, "max-2-select");
  const hero = await page.evaluate(() => jobsLab.all().at(-1));
  assert.deepEqual([hero.job, hero.advancedJob, hero.thirdJob.id, hero.level > 90, hero.jobLevel, !!hero.dev], ["wizard", "high_wizard", "warlock", true, 100, false]);
  assert.ok(Object.values(hero.thirdJob.talents).reduce((a, b) => a + b) > 50 && Object.keys(hero.talents).length > 5 && hero.stats.int > 80, JSON.stringify(hero.stats));
  // 用建角同一段程式建立每一種職業，進場後三轉招式要在升級卡裡、傷害要打得出來。
  const rows = await page.evaluate(async () => {
    const out = [];
    for (const [job, id] of jobsLab.creatable()) {
      const c = jobsLab.create(job), game = await jobsLab.battle(c, 3), learned = game.loadout.learned.filter(id => id.startsWith("third_"));
      out.push({ job, id: c.thirdJob.id, want: id, level: c.level, cap: c.jobLevel, learned: learned.length, weapon: !!c.equipped.weapon, dps: Math.round(jobsLab.measure(game, learned.slice(0, 2), 10)) });
    }
    return out;
  });
  for (const r of rows) { console.log(JSON.stringify(r)); assert.ok(r.id === r.want && r.learned >= 2 && r.dps > 0 && r.cap >= 50, r.job); }
  await lab.shot(page, "max-3-battle");
  // 免費重置專精：點數為 0 也能重置。
  await page.evaluate(() => jobsLab.enter(jobsLab.all().at(-1)));
  await page.waitForFunction(() => jobsLab.plaza());
  await page.evaluate(() => jobsLab.openCharacter());
  await page.locator('[data-tab="talents"]').first().click();
  await page.locator("#cp-spec-reset").click();
  assert.match(await page.innerText("#npc-text"), /免費/);
  await page.click("#npc-options button.primary");
  assert.equal(await page.evaluate(() => jobsLab.all().at(-1).spec), undefined);
  await page.click("#cp-reset-auto");
  assert.ok(await page.evaluate(() => Object.keys(jobsLab.all().at(-1).talents).length > 5));
  await lab.shot(page, "max-4-talents");
  assert.deepEqual(lab.errors, []);
  console.log("PASS");
} finally { await lab.close(); }
