// MVP 卡片機率隨難度提高：實際打倒的機率、難度視窗、怪物說明三邊一致；小頭目、小怪不變，簡單模式不掉。
import { strict as assert } from "node:assert";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { openStageLab } from "./helpers/stage-lab.mjs";

const hook = `Object.assign(window.lab, { mobDropRates, Hg });`;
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
    const result = { normal: odds("baphomet"), hard: odds("baphomet", hard), max: odds("baphomet", { ...hard, ...all }), easy: odds("baphomet", { easy: 1 }), mini: odds(mini), mob: odds("poring"),
      shown: [...lab.mobDropRates("baphomet", lab.pt.labyrinth).cards.values()][0] };
    w.difficulty = { ...lab.An };
    const e = { def: lab.Xe.baphomet, x: 0, y: 0 };
    // 保底：一般難度一隻算 1，沒有因為機率調高而變快。
    const before = w.cardPity.count("baphomet"), dropPickup = w.dropPickup; w.dropPickup = () => {};
    w.countCardPity(e, w.cardOdds(e)); result.pity = w.cardPity.count("baphomet") - before; w.dropPickup = dropPickup;
    return result;
  });
  near(run.normal, .07, "一般"); near(run.hard, .14, "拉滿組隊上限"); near(run.max, .28, "再加四項挑戰");
  near(run.shown, run.normal, "怪物說明"); near(run.mini, .01, "小頭目"); near(run.mob, .001, "小怪");
  assert.equal(run.easy, 0); near(run.pity, 1, "保底");

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.lab && document.querySelector("#sp-play")?.disabled === false);
  await page.evaluate(() => { lab.hide(); lab.Hg(lab.st("mvprate"), "labyrinth"); });
  const shown = page.locator('#npc-text [data-out="mvpcard"]');
  assert.equal(await shown.innerText(), "7%");
  await page.locator('#npc-text input[data-key="hp"]').evaluate(e => { e.value = 2; e.dispatchEvent(new Event("input", { bubbles: true })); });
  assert.equal(await shown.innerText(), "8.4%");
  // 裝備分數不夠時挑戰不能勾；直接放行來看數字。
  await page.locator('#npc-text input[data-t3="totem"]').evaluate(e => { e.disabled = false; e.checked = true; e.dispatchEvent(new Event("change", { bubbles: true })); });
  assert.match(await shown.innerText(), /^1[01]%$/); // 7% × 1.2 × 1.25 = 10.5%
  await page.waitForTimeout(300);
  await page.screenshot({ path: fileURLToPath(new URL("mvp-rate.png", out)) });
  await page.locator('#npc-text [data-easy="1"]').click();
  assert.equal(await shown.innerText(), "不掉落");
  await page.locator('#npc-text [data-easy="0"]').click();
  assert.equal(await shown.innerText(), "8.4%");
  assert.deepEqual(lab.errors, []);
  console.log("PASS content-mvp-rate", JSON.stringify(run));
} catch (error) { await page.screenshot({ path: fileURLToPath(new URL("mvp-rate-failed.png", out)) }).catch(() => {}); throw error; } finally { await lab.close(); }
