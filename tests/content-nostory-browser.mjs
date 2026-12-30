// 真瀏覽器（電腦與手機尺寸）：不打劇情、全部關卡開放、從天賦頁籤一路直接轉到三轉。
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";

await Promise.all(Object.entries({ desktop: { width: 1180, height: 800 }, phone: { width: 390, height: 844 } }).map(async ([size, viewport]) => {
  const lab = await openLab({ rules: { openStages: true },  viewport });
  try {
    const page = await lab.person(size);
    const read = id => page.evaluate(id => jobsLab.all().find(c => c.id === id), id);
    // Lv 1 的新角色，沒有任何通關紀錄。
    const start = (job, id) => page.evaluate(async ([job, id]) => {
      const c = { ...jobsLab.hero("rune_knight"), id, name: id, job, level: 1, exp: 0, jobLevel: 1, jobExp: 0, talents: {}, equipped: {}, inventory: [], stagesCleared: [], mvpsDefeated: [] };
      for (const key of ["advancedJob", "promotion", "thirdJob", "spec", "secondarySpec", "glastRescued"]) delete c[key];
      c.stats = { str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 };
      await jobsLab.enter(c);
    }, [job, id]);
    const plaza = () => page.waitForFunction(() => jobsLab.plaza() && document.querySelector("#loading").classList.contains("hidden"));
    const talents = async () => {
      await plaza();
      await page.evaluate(() => jobsLab.openCharacter());
      await page.locator('[data-tab="talents"]').first().click();
    };
    /** 按下轉職，選完職業與獎勵，直到回到廣場。 */
    const advance = async (id, done) => {
      await talents();
      await page.click('.job-advance [data-do="advance"]');
      for (let i = 0; i < 12 && !done(await read(id)); i++) {
        // 卡片一直有浮動動畫，滑鼠點擊等不到靜止，改按數字鍵。
        if (await page.locator("#picker:not(.hidden) #pk-cards .pk-card").count()) await page.keyboard.press("1");
        await page.waitForTimeout(900);
      }
      assert.ok(done(await read(id)), JSON.stringify(await read(id)).slice(0, 400));
      await plaza();
    };

    await start("swordsman", "nostory-a");
    await plaza();
    // 選關（章節解鎖另有 chapters-browser，這裡全部打開）：沒有任何鎖住的關卡，也沒有劇情按鈕與劇情關卡。
    await page.evaluate(() => jobsLab.captain("nostory-a"));
    await page.locator("#stages:not(.hidden)").waitFor();
    assert.equal(await page.locator("#stg-list .stg-card.sel").getAttribute("data-i"), "0", "a new character starts at the first stage");
    const cards = await page.locator("#stg-list .stg-card").evaluateAll(list => list.map(c => c.className));
    assert.ok(cards.length >= 30, `${cards.length} stages`);
    assert.deepEqual(cards.filter(c => /locked|soon/.test(c)), []);
    for (const index of await page.locator("#stg-list .stg-card").evaluateAll(list => list.map(c => c.dataset.i))) {
      const state = await page.evaluate(i => { document.querySelector(`#stg-list .stg-card[data-i="${i}"]`).click();
        const shown = id => !document.getElementById(id).classList.contains("hidden"), go = document.getElementById("stg-go");
        return [shown("stg-go") && !go.disabled, shown("stg-story"), shown("stg-skip")]; }, index);
      assert.deepEqual(state, [true, false, false], `stage ${index}`);
    }
    await lab.shot(page, `nostory-${size}-1-stages`);
    await page.click("#stg-close");

    await talents();
    await lab.shot(page, `nostory-${size}-2-talents`);
    await page.evaluate(() => document.querySelector("#cp-back").click());
    await advance("nostory-a", c => c.job === "knight" || c.job === "crusader");
    await advance("nostory-a", c => !!c.advancedJob);
    await talents();
    assert.equal(await page.locator('.job-advance [data-do="advance"]').count(), 0);
    await page.locator(".bd-third > summary").click();
    await page.locator(".third-change:not([disabled])").first().click();
    await page.click("#npc-options button.primary");
    await page.locator(".bd .third-exp").waitFor();
    assert.ok((await read("nostory-a")).thirdJob);
    await lab.shot(page, `nostory-${size}-3-third`);
    await page.evaluate(() => document.querySelector("#cp-back").click());

    // 沒有二轉的職業走覺醒。
    await start("ninja", "nostory-b");
    await advance("nostory-b", c => (c.stagesCleared ?? []).includes("prt_castle"));

    // 原本要先打劇情的關卡，現在直接開一般遠征。
    for (const stage of ["sunken", "glast_heim", "biolab_b1"]) {
      const got = await page.evaluate(stage => jobsLab.launch("nostory-a", stage), stage);
      assert.deepEqual(got.story, [false, false], stage);
      assert.equal(got.stage, stage);
    }
    assert.deepEqual(lab.errors, []);
    console.log(size, "PASS", cards.length, "關全開");
  } finally { await lab.close(); }
}));
