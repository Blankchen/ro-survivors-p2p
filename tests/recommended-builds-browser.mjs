// 推薦流派：手機上按一下就套用、可以復原；每個職業每一套的技能、主修、輔助在真的遊戲裡都有效，進場就帶著。
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";

const lab = await openLab({ viewport: { width: 390, height: 844 } });
try {
  const page = await lab.person("builds");
  const bad = await page.evaluate(async () => {
    const at = path => import(new URL(`extensions/content/${path}`, document.baseURI)), L = window.jobsLab, bad = [];
    const { recommendedBuilds, applyRecommended } = await at("star/recommended.js"), { activeSupports } = await at("star/supports.js"), { mainSkill } = await at("star/effects.js"), { jobPower } = await at("jobs/balance.js");
    for (const id of L.jobs.thirdDefs.keys()) for (const third of [0, false]) {
      const list = recommendedBuilds(L.hero(id, { third }));
      if (!list.length && !(id === "super_novice" && third === false)) bad.push(`${id} ${third} 沒有推薦`);
      for (const b of list) {
        const c = L.hero(id, { third }); applyRecommended(c, b, L.pool);
        const learned = L.loadout(c).learned, where = `${id} ${b.branch} ${b.use}`;
        for (const s of b.skills) { if (!L.skills[s] || !L.icon(L.skills[s].icon)) bad.push(`${where} ${s} 沒有圖示`); if (!L.pool(c).includes(s)) bad.push(`${where} ${s} 沒學會`); }
        if (mainSkill(c) !== b.main) bad.push(`${where} 主修`);
        const on = activeSupports(c, b.main).map(s => s.id); if (on.length !== b.supports.length) bad.push(`${where} 輔助只生效 ${on}`);
        const plain = L.stats(c); if (!(plain?.damageMult > 0) || !(jobPower(c) > 0)) bad.push(`${where} 倍率`);
      }
    }
    return bad;
  });
  assert.deepEqual(bad, []);

  await page.evaluate(() => { const c = window.jobsLab.hero("minstrel", { third: 0 }); c.starChart = { v: 1, main: "double_strafe", supports: ["heavy"], nodes: [] }; c.runSkills = ["double_strafe"]; return window.jobsLab.enter(c); });
  await page.waitForFunction(() => window.jobsLab.plaza());
  await page.evaluate(() => { window.jobsLab.openCharacter(); document.querySelector('[data-tab="talents"]')?.click(); });
  await page.waitForSelector(".star-tab", { state: "visible" });
  await page.locator(".star-tab").click(); await page.locator('[data-mode="builds"]').click();
  const read = () => page.evaluate(() => { const c = window.jobsLab.read(); return JSON.parse(JSON.stringify({ star: c.starChart, third: c.thirdJob, skills: c.runSkills, equipped: c.equipped })); });
  const before = await read();
  assert.ok(await page.locator("[data-build]").count() >= 2);
  assert.equal(await page.locator(".build-list .on").count(), 0);
  assert.match(await page.locator(".build-list").innerText(), /打王[\s\S]*分支[\s\S]*昇華[\s\S]*星盤[\s\S]*輔助[\s\S]*清怪/);
  assert.match(await page.locator(".star-panel").innerText(), /職業平衡：這個職業目前傷害 \+\d+%/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "手機畫面不可左右捲動");
  for (const box of await page.locator("[data-build], .star-modes button").all()) assert.ok((await box.boundingBox()).height >= 44);
  await page.locator(".star-panel").evaluate(e => e.scrollIntoView()); await lab.shot(page, "builds");
  await page.locator('[data-build="0"]').click();
  assert.equal(await page.locator(".build-list article").first().getAttribute("class"), "on");
  const after = await read();
  assert.equal(after.star.nodes.length, 30); assert.ok(after.skills.length >= 5); assert.equal(after.third.ascend.length, 2);
  assert.deepEqual(after.equipped, before.equipped);
  await page.locator(".star-panel").evaluate(e => e.scrollIntoView()); await lab.shot(page, "builds-applied");
  await page.locator('[data-act="unbuild"]').click();
  const undone = await read();
  assert.deepEqual([undone.star.main, undone.star.supports, undone.star.nodes, undone.skills, undone.third.talents], [before.star.main, before.star.supports, before.star.nodes, before.skills, before.third.talents]);
  assert.equal(await page.locator('[data-act="unbuild"]').count(), 0);

  // 套用後真的進場：推薦的技能都帶進場。
  await page.locator('[data-build="1"]').click();
  const carried = await page.evaluate(async () => { const c = window.jobsLab.read(); await window.jobsLab.launch(c.id, "prontera"); const g = window.jobsLab.world(); return [c.runSkills, [...g.weapons.map(w => w.id), ...g.snapshot().battleCards?.locked ?? []]]; });
  for (const id of carried[0]) assert.ok(carried[1].includes(id), `帶著 ${id}`);
  assert.deepEqual(lab.errors, []);
  console.log("ok recommended builds");
} finally { await lab.close(); }
