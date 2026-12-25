// 裝備強化：真的按背包、裝備頁與鐵匠的按鈕。每場遠征拿勳章，失敗只扣勳章、保底必成；多打的孔能鑲卡，重新整理、匯出再匯入都還在。
import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { openLab } from "./helpers/jobs-lab.mjs";

const PHONE = { width: 390, height: 844 }, main = await readFile(new URL("../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8");
const hook = `;window.enhanceTest = {
  seed(medal = 300, kafra = 100000) {
    const id = "enhance", hero = {...OI("swordsman"), id, name:"Smith", job:"swordsman", level:99, starterGiven:true, slot:0, look:{gender:"m",hair:1,hairColor:0,cloth:0}, record:II(), createdAt:Date.now()};
    hero.equipped = {weapon:"sword"}; sd([hero]);
    Yo({...Pt(), kafra, inventory:[{...Lh(1105,4), uid:"sword", quality:5, tier:4, ilvl:40, refine:7, star:3, affixes:Sh(5,4,1105,"swordsman"), cards:[4115,null,null,null]},
      {...Lh(2601,1), uid:"ring", quality:3, tier:4, ilvl:40, affixes:[], cards:[null]}], cards:{4115:1}, materials:{[Ut.oridecon]:100,[Ut.elunium]:100,[Ut.emveretarcon]:3, medal}});
  },
  town: () => { Gt.hide(); return os("enhance"); }, plaza: () => ce, panel: () => document.querySelector("#lobby-char").click(),
  smith: () => WU("enhance", () => {}),
  item: uid => Pt().inventory.find(i => i.uid === uid),
  bag: () => { const {kafra, materials} = Pt(); return {kafra, ori: materials[Ut.oridecon] ?? 0, elu: materials[Ut.elunium] ?? 0, medal: materials.medal ?? 0, old: materials[Ut.emveretarcon] ?? 0}; },
  go: stage => { Ws(); return Zi(st("enhance"), undefined, {...An}, stage); }, world: () => W, async tower() {
    const c = st("enhance"); c.promotion = "knight"; c.jobLevel = 50; c.stagesCleared = Object.keys(pt); c.mvpsDefeated = We.map(s => s.mvp.id); io(c); Ws();
    await Zi(st("enhance"), undefined, {...An}, "endless", null, 1, null, null, {rechoose:true});
    const w = W;
    // 引擎自己的過關流程，不模擬戰鬥。
    const n = w.endless;
    await re.loadSheets(gA([n.wave.block, n.wave.block + 1]));
    for (let guard = 0; n.offer && guard < 100; guard++) { rf(); n.choose(0); }
    n.startWave_(); n.clearWave();
    const { cleared } = w.endless; rf(); Pc(false, true); return cleared;
  }, finish: (win, time) => { W.time = time; W.state = "over"; W.events.onGameOver(win); },
  stats: uid => { const i = Pt().inventory.find(i => i.uid === uid); return {...kn(i), gs: Xo(i, "swordsman"), power: gearPower(i), name: ea(i)}; },
  open: uid => openEnhance("enhance", uid),
  card: uid => { const c = st("enhance"), i = c.inventory.find(x => x.uid === uid), error = vb(c, uid, i.cards.length - 1, 4115); io(c); return error; },
  load: () => { const c = st("enhance"); return XI(c); },
};`;
const lab = await openLab();
try {
  const page = await lab.person("enhance");
  await page.route("**/build/main-B5fPZH1M.js", r => r.fulfill({ contentType: "text/javascript", body: `${main}\n${hook}\n` }));
  const ready = () => page.waitForFunction(() => window.enhanceTest && !document.querySelector("#sp-play")?.disabled, null, { timeout: 120000 });
  // 存檔是非同步寫入，等它寫完再重新整理。
  const load = async () => { await page.waitForTimeout(1000); await page.reload(); await ready(); };
  const T = (name, ...args) => page.evaluate(([name, args]) => window.enhanceTest[name](...args), [name, args]);
  await load();
  await page.evaluate(() => document.getElementById("splash").classList.add("hidden"));
  await T("seed");
  await T("smith");
  await page.locator('#smith-list [data-uid="sword"]').click();
  await page.locator("#smith-enhance").click();
  const row = kind => page.locator(`#en-body [data-kind="${kind}"]`), go = kind => row(kind).locator("button");
  const roll = (kind, value) => go(kind).evaluate((b, value) => { const native = Math.random; try { Math.random = () => value; b.click(); } finally { Math.random = native; } }, value);
  await lab.shot(page, "enhance-desktop");

  const before = await T("stats", "sword");
  await roll("star", .999999);
  assert.deepEqual([(await T("item", "sword")).star, await T("bag")], [4, { kafra: 100000, ori: 100, elu: 100, medal: 295, old: 3 }], "第 4 星必成");
  const after = await T("stats", "sword");
  assert.ok(after.atk > before.atk && after.gs > before.gs && Math.abs(after.power / before.power - 1.05) < 1e-9);
  assert.match(after.name, /^\+7 ★4 /);
  assert.equal((await T("item", "sword")).safe, true);
  await roll("star", .999999);
  assert.match(await page.locator("#en-note").innerText(), /升星失敗，裝備沒有損壞。下次成功率 100%/);
  assert.deepEqual([(await T("item", "sword")).star, (await T("item", "sword")).starFails, (await T("bag")).medal], [4, 1, 285], "失敗不掉星");
  await roll("star", .999999);
  assert.equal((await T("item", "sword")).star, 5);

  const saved = (await T("bag")).medal;
  await roll("holes", .999999);
  assert.equal((await T("bag")).medal, saved - 100);
  let sword = await T("item", "sword");
  assert.deepEqual([sword.holes, sword.cards], [1, [4115, null, null, null, null]]);
  assert.match(await row("holes").innerText(), /已經到上限/);

  // 洗鍊：先確認才扣材料，只換選定的那一條，而且一定是別的種類。
  const old = await T("item", "sword"), money = await T("bag");
  await row("reforge").locator('[data-line="1"]').click();
  await page.locator("#npc-text").filter({ hasText: "原本這條會消失" }).waitFor();
  await page.waitForTimeout(400);
  await lab.shot(page, "enhance-reforge");
  assert.deepEqual(await T("item", "sword"), old);
  await page.locator("#npc-options button.primary").click();
  sword = await T("item", "sword");
  assert.notDeepEqual([sword.affixes[1].stat, sword.affixes[1].skill], [old.affixes[1].stat, old.affixes[1].skill]);
  assert.deepEqual({ ...sword, affixes: 0 }, { ...old, affixes: 0 });
  sword.affixes.forEach((affix, i) => { if (i !== 1) assert.deepEqual(affix, old.affixes[i]); });
  assert.deepEqual(await T("bag"), { ...money, kafra: money.kafra - 2300, ori: money.ori - 2 });
  assert.match(await page.locator("#en-note").innerText(), /洗鍊完成：.+/);
  await roll("refine", .999999);
  assert.equal((await T("item", "sword")).refineFails, 1);
  assert.equal((await T("bag")).medal, saved - 110);
  await lab.shot(page, "enhance-after");
  await page.locator("#en-close").click();
  assert.match(await page.locator("#smith-detail .eq-name").innerText(), /★5/, "鐵匠畫面要跟著更新");
  assert.equal(await T("card", "sword"), null);

  // 重新載入不會把多打的孔收回。
  await load();
  sword = await T("item", "sword");
  assert.deepEqual([sword.cards.length, sword.cards[4], sword.star, sword.holes], [5, 4115, 5, 1]);

  // 匯出、改掉本機、再匯入。
  const select = async () => { await page.locator("#sp-play").click(); await page.locator("#charselect:not(.hidden)").waitFor(); };
  await select();
  await page.locator("#save-export").click();
  const [file] = await Promise.all([page.waitForEvent("download"), page.locator("#npc-options button.primary, #npc-options a.primary").first().click()]);
  const text = await readFile(await file.path(), "utf8");
  await load(); await T("seed"); await select();
  await page.locator("#save-import-file").setInputFiles({ name: "save.json", mimeType: "application/json", buffer: Buffer.from(text) });
  await page.locator("#npc-options .primary").click();
  await page.waitForFunction(() => window.enhanceTest?.item("sword")?.star === 5);
  assert.deepEqual(await T("item", "sword"), sword);

  // 角色面板：裝備頁與背包都能打開，強化後畫面跟著更新；手機不可左右捲動。
  await load(); await page.setViewportSize(PHONE);
  await page.evaluate(() => document.getElementById("splash").classList.add("hidden"));
  const { kafra } = await T("bag");
  await T("town");
  await page.waitForFunction(() => window.enhanceTest.plaza() && document.querySelector("#loading").classList.contains("hidden"));
  // 用不到的舊礦石照買價退回。
  await page.locator("#npc-text").filter({ hasText: "照買價退回" }).waitFor();
  await page.waitForTimeout(400);
  await lab.shot(page, "medals-refund");
  const refunded = await T("bag");
  assert.deepEqual([refunded.old, refunded.kafra], [0, kafra + 3 * 40]);
  await page.locator("#npc-options button.primary").click();
  await T("panel");
  await page.locator('#charpanel [data-tab="equip"]').click();
  await page.locator('#charpanel [data-slot="weapon"]').click();
  await page.locator("#cp-cur-enhance").click();
  await roll("star", 0);
  assert.equal((await T("item", "sword")).star, 6);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "手機畫面不可左右捲動");
  await page.waitForTimeout(400); // 等淡入動畫結束
  await lab.shot(page, "enhance-phone");
  await page.locator("#en-close").click();
  assert.match(await page.locator("#cp-eq-current .eq-name").innerText(), /★6/);
  await lab.shot(page, "enhance-gear");
  await page.locator('#charpanel [data-tab="inv"]').click();
  await page.locator('#cp-inventory [data-uid="ring"]').click();
  await page.locator("#cp-inv-enhance").click();
  assert.match(await row("refine").innerText(), /不能衝裝/);
  await roll("star", .999999);
  assert.deepEqual([(await T("item", "ring")).star, (await T("bag")).elu], [1, 100]);
  await page.locator("#en-close").click();

  // 勳章不夠時按鈕停用，並寫還差多少；打完一場就會增加。
  await T("seed", 4); await T("open", "sword");
  assert.ok(await go("star").isDisabled()); assert.ok(await go("holes").isDisabled());
  assert.match(await row("holes").innerText(), /還差 96 枚/);
  await page.waitForTimeout(400);
  await lab.shot(page, "medals-short");
  await page.locator("#en-close").click();
  const battle = async (win, time, stage = "prontera") => {
    await T("go", stage);
    await page.waitForFunction(() => window.enhanceTest.world()?.enemies.length > 0, null, { timeout: 60000 });
    const had = (await T("bag")).medal;
    await T("finish", win, time);
    await page.locator("#gameover:not(.hidden)").waitFor();
    return (await T("bag")).medal - had;
  };
  const won = await battle(true, 900);
  assert.equal(won, 11);
  assert.match(await page.locator("#go-stats .go-medals").innerText(), /遠征勳章\s*\+11[\s\S]*目前有 15 枚/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "手機畫面不可左右捲動");
  await page.waitForTimeout(400);
  await lab.shot(page, "medals-result");
  await page.locator("#btn-restart").click();
  await page.waitForFunction(() => window.enhanceTest.plaza());
  assert.equal(await battle(false, 300), 2, "失敗也有一部分");
  assert.equal((await T("bag")).medal, 17, "重複結算不會多給");
  // 無限塔每過一層 3 枚。
  await page.locator("#btn-restart").click();
  await page.waitForFunction(() => window.enhanceTest.plaza());
  assert.equal(await T("tower"), 1);
  await page.locator("#go-stats .go-medals").waitFor();
  assert.equal((await T("bag")).medal, 20);
  await page.waitForTimeout(400);
  await lab.shot(page, "medals-tower");
  assert.deepEqual(lab.errors, []);
  console.log("content enhance browser: ok");
} finally { await lab.close(); }
