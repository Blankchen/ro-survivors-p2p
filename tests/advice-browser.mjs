// 配裝建議與廣場的「下一個目標」：看得到缺什麼、去哪打，按下去真的停在那一關。加 desktop 用電腦版寬度。
import { strict as assert } from "node:assert";
import { openLab, openMore } from "./helpers/jobs-lab.mjs";
const phone = !process.argv.includes("desktop"), tag = phone ? "phone" : "desktop", lab = await openLab({ viewport: phone ? { width: 390, height: 844 } : { width: 1180, height: 800 } });
try {
  const page = await lab.person("advice"); page.setDefaultTimeout(15000);
  const ready = () => page.waitForFunction(() => jobsLab.plaza() && document.querySelector("#loading").classList.contains("hidden")), wide = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const talents = () => page.evaluate(() => { jobsLab.openCharacter(); document.querySelector('[data-tab="talents"]').click(); });
  await page.evaluate(async () => { const c = jobsLab.hero("warlock", { third: 0 }); jobsLab.tree.switchTree(c, true); c.mvpsDefeated = jobsLab.cleared(); await jobsLab.enter(c); }); await ready();
  const goal = page.locator("#lobby-goal"); await goal.waitFor(); const first = await goal.innerText(); console.log(first); assert.match(first, /下一個目標\s*(拿聖物|用「|範圍套卡)/); await wide(); await lab.shot(page, `advice-goal-${tag}`);
  await talents(); await openMore(page); await page.locator('[data-do="advice"]').scrollIntoViewIfNeeded(); assert.equal(await page.locator(".tm-advice").count(), 0, "平常只有一行");
  await page.locator('[data-do="advice"]').click(); const box = page.locator(".tm-advice"); console.log(await box.innerText());
  assert.match(await box.innerText(), /主套卡[\s\S]*副套卡[\s\S]*聖物[\s\S]*裝備詞條找/); await box.scrollIntoViewIfNeeded(); await wide(); await lab.shot(page, `advice-open-${tag}`);
  // 換掉招式，建議跟著變
  const chips = () => page.locator(".tm-advice-row i").allInnerTexts(), before = await chips();
  await page.evaluate(async () => { const { TREES } = await import(new URL("extensions/content/tree/data.js", document.baseURI)), c = jobsLab.read(); jobsLab.tree.setKit(c, TREES.warlock.skills.filter(s => s[1] === 1).slice(0, 6).map(s => [s[2], "a"])); jobsLab.save(c); await jobsLab.enter(jobsLab.read()); }); await ready(); await talents();
  console.log(before, await chips()); assert.notDeepEqual(await chips(), before);
  // 去這關：關掉角色視窗，選關停在那裡
  await openMore(page); if (!await box.count()) await page.locator('[data-do="advice"]').click();
  const go = page.locator(".tm-advice [data-go-stage]").last(), name = await go.locator("xpath=..").locator("b").innerText(); if (phone) assert.ok((await go.boundingBox()).height >= 40);
  await go.click(); await page.locator("#stages:not(.hidden)").waitFor(); assert.ok((await page.locator("#stg-list .sel").innerText()).includes(name), name); await wide(); await lab.shot(page, `advice-stage-${tag}`);
  await page.click("#stg-close");
  // 目標跟著進度變：手上有卡就先叫你裝，裝上後往下一項
  await page.evaluate(async () => { const { taggedCards, isMvpCard } = await import(new URL("extensions/content/data/card-tags.js", document.baseURI)), { TAGS } = await import(new URL("extensions/content/tree/styles.js", document.baseURI)), bag = jobsLab.stash(), c = jobsLab.read(), { items, make, usable } = jobsLab.gear;
    for (const slot of ["armor", "garment", "shoes", "head_top", "acc1", "acc2"]) { const kind = slot.startsWith("acc") ? "acc" : slot, best = Object.values(items).find(d => d.slot === kind && !d.starter && !d.season && usable(c, d)); bag.inventory.push({ ...make(best.id, 4), uid: "S" + slot, quality: 4, tier: 3 }); c.equipped[slot] = "S" + slot; }
    for (const id of TAGS.flatMap(taggedCards).filter(id => !isMvpCard(id))) bag.cards[id] = 1; jobsLab.saveStash(bag); const n = jobsLab.read(); n.equipped = c.equipped; jobsLab.save(n); await jobsLab.enter(jobsLab.read()); }); await ready();
  assert.match(await goal.innerText(), /把手上的.+卡裝上/); await goal.click(); await page.locator('#charpanel [data-tab="cards"].active').waitFor();
  await page.evaluate(() => document.querySelector('[data-tab="talents"]').click()); await openMore(page); if (!await box.count()) await page.locator('[data-do="advice"]').click();
  await page.locator(".tm-advice > [data-cards]").click(); await page.locator("#npc-options button.primary").click(); await page.waitForTimeout(400); console.log(await chips()); assert.match((await chips())[0], /[2-6]\/6/); await lab.shot(page, `advice-set-${tag}`);
  await page.click("#cp-back"); await page.waitForTimeout(300); const after = await goal.innerText(); console.log(after); assert.notEqual(after, first);
  // 新角色：叫你推下一關
  await page.evaluate(async () => { const c = jobsLab.hero("warlock"); c.mvpsDefeated = []; c.stagesCleared = []; await jobsLab.enter(c); }); await ready(); const fresh = await goal.innerText(); console.log(fresh); assert.match(fresh, /打贏「.+」/);
  await goal.click(); await page.locator("#stages:not(.hidden)").waitFor(); assert.ok(fresh.includes((await page.locator("#stg-list .sel b").first().innerText()).trim()));
  assert.deepEqual(lab.errors, []); console.log("PASS advice", tag);
} finally { await lab.close(); }
