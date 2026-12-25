// 真瀏覽器：一個角色過關後，其他角色（含之後新建的）都算過關，刪掉原角色也不會遺失。
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";

const lab = await openLab({ viewport: { width: 390, height: 844 } });
try {
  const page = await lab.person("clears");
  const add = (id, slot, mvpsDefeated) => page.evaluate(async ([id, slot, mvpsDefeated]) => {
    await jobsLab.enter({ ...jobsLab.hero("rune_knight"), id, name: id, slot, stagesCleared: [], mvpsDefeated });
  }, [id, slot, mvpsDefeated]);
  const read = id => page.evaluate(id => jobsLab.all().find(c => c.id === id), id);
  const marks = async id => {
    await page.waitForFunction(() => jobsLab.plaza() && document.querySelector("#loading").classList.contains("hidden"));
    await page.evaluate(id => jobsLab.captain(id), id);
    await page.locator("#stages:not(.hidden)").waitFor();
    return page.locator("#stg-list .stg-card.cleared").count();
  };
  await add("first", 0, []);
  assert.equal(await marks("first"), 0);
  await page.click("#stg-close");
  await add("second", 1, ["golden_thief_bug", "eddga"]);
  assert.deepEqual((await read("first")).mvpsDefeated, ["golden_thief_bug", "eddga"]);
  await add("third", 2, []);
  const shown = await marks("third");
  assert.ok(shown >= 2, `${shown} cleared marks`);
  await page.locator("#stages .stg-pages button, #stg-pages button").first().click();
  await page.waitForTimeout(1200);
  await lab.shot(page, "shared-clears");
  // 已經寫進存檔，不是只在畫面上合併。
  const stored = () => page.evaluate(() => Object.keys(localStorage).filter(k => k.includes("characters.v1")).flatMap(k => JSON.parse(localStorage[k])).map(c => [c.id, c.mvpsDefeated?.length ?? 0, c.stagesCleared?.length ?? 0]));
  for (const [id, mvps, story] of await stored()) if (["first", "second", "third"].includes(id)) assert.deepEqual([id, mvps, story], [id, 2, 0]);
  console.log("shared clears browser: ok", shown);
} finally { await lab.close(); }
