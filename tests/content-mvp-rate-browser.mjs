// MVP 卡片機率隨難度提高：實際打倒的機率、難度視窗、怪物說明三邊一致；小頭目、小怪不變，簡單模式不掉。
import { strict as assert } from "node:assert";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { openStageLab } from "./helpers/stage-lab.mjs";

const hook = `Object.assign(window.lab, { mobDropRates, Hg, Pt, Yo });`;
const lab = await openStageLab({ hook }), { page } = lab;
const out = new URL("../test-results/", import.meta.url);
await mkdir(out, { recursive: true });
const near = (a, b, note) => assert.ok(Math.abs(a - b) < 1e-9, `${note}: ${a} ${b}`);
try {
  const run = await page.evaluate(async () => {
    const hero = lab.hero("mvprate"), hard = { ...lab.An, count: 3, damage: 1.5, hp: 2, speed: 1.5, events: 2 }, all = { bossUp: 1, revenge: 1, totem: 1, caster: 1 };
    await lab.Zi(lab.st(hero.id), undefined, { ...lab.An }, "labyrinth");
    const w = lab.world(); await w.world3d.whenReady(); w.god = true;
    const odds = (id, difficulty) => { w.difficulty = { ...lab.An, ...difficulty }; return w.cardOdds({ def: lab.Xe[id] }); };
    const stage = lab.We.find(s => s.id === "labyrinth"), mini = stage.minis[0].id;
    const result = { normal: odds("baphomet"), hard: odds("baphomet", hard), max: odds("baphomet", { ...hard, ...all }), levels: [0, 1, 2, 3].map(level => odds("baphomet", { level })), mobLevels: [0, 1, 2, 3].map(level => odds("poring", { level })), easy: odds("baphomet", { easy: 1 }), mini: odds(mini), mob: odds("poring"),
      shown: [...lab.mobDropRates("baphomet", lab.pt.labyrinth).cards.values()][0] };
    w.difficulty = { ...lab.An };
    const e = { def: lab.Xe.baphomet, x: 0, y: 0 };
    // 保底：一般難度一隻算 1，沒有因為機率調高而變快。
    const before = w.cardPity.count("baphomet"), dropPickup = w.dropPickup; w.dropPickup = () => {};
    w.countCardPity(e, w.cardOdds(e)); result.pity = w.cardPity.count("baphomet") - before; w.dropPickup = dropPickup;
    return result;
  });
  near(run.normal, .07, "一般"); near(run.hard, .14, "拉滿組隊上限"); near(run.max, .28, "再加四項挑戰");
  // 四級難度：×1、×1.3、×1.6、×2，不再另外乘挑戰。
  [.07, .091, .112, .14].forEach((rate, i) => near(run.levels[i], rate, `MVP 第 ${i} 級`)); [.001, .0013, .0016, .002].forEach((rate, i) => near(run.mobLevels[i], rate, `小怪第 ${i} 級`));
  near(run.shown, run.normal, "怪物說明"); near(run.mini, .01, "小頭目"); near(run.mob, .001, "小怪");
  assert.equal(run.easy, 0); near(run.pity, 1, "保底");

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.lab && document.querySelector("#sp-play")?.disabled === false);
  await page.evaluate(() => { lab.Yo({ ...lab.Pt(), levels: { labyrinth: 2 } }); lab.hide(); lab.Hg(lab.st("mvprate"), "labyrinth"); });
  const shown = page.locator('#npc-text [data-out="mvpcard"]');
  assert.equal(await shown.innerText(), "7%");
  assert.deepEqual(await page.locator("#npc-text [data-level]").allTextContents(), ["簡單", "✓ 普通", "✓ 困難", "✓ 惡夢", "地獄"]);
  assert.equal(await page.locator('#npc-text input[data-key], #npc-text input[data-t3]').count(), 0, "拉桿與挑戰勾選已拿掉");
  for (const [level, card, loot] of [[1, "9.1%", "×1.3"], [2, "11%", "×1.6"], [3, "14%", "×2"]]) {
    await page.locator(`#npc-text [data-level="${level}"]`).click();
    assert.equal(await shown.innerText(), card, `第 ${level} 級`);
    assert.equal((await page.locator('#npc-text [data-out="drop"]').innerText()).replace(/([.]\d)0$|[.]00$/, "$1"), loot);
  }
  assert.equal(await page.locator('#npc-text [data-out="foe"] li').count(), 4, "地獄列出三項頭目打法與倍率");
  assert.equal(await page.locator('#npc-text [data-out="loot"] li').count(), 5, "地獄列出五項專屬戰利品");
  await page.waitForTimeout(300);
  await page.screenshot({ path: fileURLToPath(new URL("mvp-rate.png", out)) });
  await page.locator('#npc-text [data-easy="1"]').click();
  assert.equal(await shown.innerText(), "不掉落");
  await page.locator('#npc-text [data-easy="0"]').click();
  assert.equal(await shown.innerText(), "7%");;
  assert.deepEqual(lab.errors, []);
  console.log("PASS content-mvp-rate", JSON.stringify(run));
} catch (error) { await page.screenshot({ path: fileURLToPath(new URL("mvp-rate-failed.png", out)) }).catch(() => {}); throw error; } finally { await lab.close(); }
