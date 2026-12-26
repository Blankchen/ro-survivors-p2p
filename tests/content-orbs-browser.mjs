// 通貨石與聖物裝備：真的按強化視窗的按鈕，重新載入後詞條不變；每場結算會掉，聖物可以交易。
import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { openLab } from "./helpers/jobs-lab.mjs";

const PHONE = { width: 390, height: 844 }, main = await readFile(new URL("../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8");
const hook = `;window.orbTest = {
  seed(materials, more = {}) {
    const id = "orbs", hero = {...OI("swordsman"), id, name:"Smith", job:"swordsman", level:99, starterGiven:true, slot:0, look:{gender:"m",hair:1,hairColor:0,cloth:0}, record:II(), createdAt:Date.now()};
    hero.equipped = {weapon:"sword"}; sd([hero]);
    Yo({...Pt(), kafra:0, inventory:[{...Lh(1105,1), uid:"sword", quality:1, tier:6, ilvl:80, refine:7, star:3, affixes:Sh(1,6,1105,"swordsman"), cards:[4115], ...more}], cards:{}, materials});
  },
  relic: tier => { const s = Pt(), i = s.inventory.find(i => i.uid === "sword"), l = legends.LEGENDS[0]; Object.assign(i, { itemId: l.itemId, quality: 5, tier, ilvl: 60, affixes: legends.legendAffixes(l, tier) }); Yo(s); const c = st("orbs"); c.stagesCleared = We.filter(w => w.tier <= 6).map(w => w.id); c.mvpsDefeated = We.filter(w => w.tier <= 6).map(w => w.mvp.id); io(c); },
  item: uid => Pt().inventory.find(i => i.uid === uid), bag: () => Pt(), open: uid => openEnhance("orbs", uid, null, "lines"), name: uid => ea(Pt().inventory.find(i => i.uid === uid)),
  rates: uid => { const i = Pt().inventory.find(i => i.uid === uid); return i.affixes.map(a => orbs.lineRate(a, En(i))); },
  touch: uid => { const stash = Pt(); stash.inventory.find(i => i.uid === uid).refine++; Yo(stash); },
  stats: uid => { const c = st("orbs"), i = Pt().inventory.find(i => i.uid === uid); return { gs: Xo(i, "swordsman"), dmg: yg(c).stats?.damageMult, tip: gl(i) }; },
  normal: () => Array.from({length: 40}, () => Xo({itemId:1139, uid:"x", quality:5, tier:6, ilvl:80, refine:7, star:3, cards:[], affixes:Sh(5,6,1139,"swordsman")}, "swordsman")).reduce((a,b)=>a+b)/40,
  tradable: uid => { const { uid: _, ...piece } = Pt().inventory.find(i => i.uid === uid); return Vv(piece.affixes).length === piece.affixes.length; },
  all: () => legends.LEGENDS.map(l => [l.name[1], !!Ae[l.itemId], to(l.itemId, vh(legends.legendAffixes(l, 8))), Vv(legends.legendAffixes(l, 8)).length === l.stats.length]),
  jobs: () => Object.keys(Object.fromEntries(Object.values(Ae).filter(i=>i.slot==="weapon").flatMap(i=>(i.jobs??[]).map(j=>[j,1])))).map(job => [job, legends.candidates(Ae, def => Ao({job, look:{gender:"m"}}, def)).filter(l=>Ae[l.itemId].slot==="weapon").length]),
  go: stage => { Ws(); return Zi(st("orbs"), undefined, {...An}, stage); }, world: () => W,
  finish: (win, time) => { W.time = time; W.state = "over"; W.events.onGameOver(win); },
};`;
const lab = await openLab();
try {
  const page = await lab.person("orbs");
  await page.route("**/build/main-B5fPZH1M.js", r => r.fulfill({ contentType: "text/javascript", body: `${main}\n${hook}\n` }));
  const ready = () => page.waitForFunction(() => window.orbTest && !document.querySelector("#sp-play")?.disabled, null, { timeout: 120000 });
  const load = async () => { await page.waitForTimeout(1000); await page.reload(); await ready(); await page.evaluate(() => document.getElementById("splash").classList.add("hidden")); };
  const T = (name, ...args) => page.evaluate(([name, args]) => window.orbTest[name](...args), [name, args]);
  await page.setViewportSize(PHONE);
  await load();
  for (const [name, known, title, bonuses] of await T("all")) assert.ok(known && bonuses && title.startsWith(`【${name}】`), `${name} ${title}`);
  for (const [job, count] of await T("jobs")) assert.ok(count > 0, `${job} 沒有能用的聖物武器`);

  const orb = id => page.locator(`#en-body [data-orb="${id}"]`), yes = () => page.locator("#npc-options button.primary").click(), item = () => T("item", "sword");
  const lock = i => page.locator(`#en-body [data-lock="${i}"]`), owned = async id => (await T("bag")).materials[id] ?? 0, note = () => page.locator("#en-note").innerText();
  const types = piece => piece.affixes.map(a => `${a.stat}:${a.skill ?? ""}`), fits = async name => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && ["#en-body", "#npc-text"].every(q => { const e = document.querySelector(q); return e.scrollWidth <= e.clientWidth; })), `${name} 不可左右捲動`);
  const pressed = () => page.locator("#en-body [data-lock]").evaluateAll(all => all.map(b => b.getAttribute("aria-pressed") === "true"));

  // 鎖住兩條用混沌石：花 3 顆，那兩條原封不動，其他重抽。最多鎖到剩一條。
  await T("seed", { orb_alchemy: 1, orb_chaos: 5, orb_divine: 1, orb_essence: 2, orb_annul: 1 });
  await T("open", "sword");
  await orb("orb_alchemy").click(); await yes();
  const start = await item();
  await lock(0).click(); await lock(2).click(); await lock(1).click();
  assert.ok(await lock(3).isDisabled(), "至少留一條重抽");
  await lock(0).click();
  assert.deepEqual(await pressed(), [false, true, true, false]);
  await orb("orb_chaos").click();
  assert.match(await page.locator("#npc-text").innerText(), /保留[\s\S]*用 3 顆/);
  await yes();
  const kept = await item();
  assert.deepEqual(kept.affixes.slice(1, 3), start.affixes.slice(1, 3));
  assert.equal(kept.affixes.length, 4);
  assert.notDeepEqual(kept.affixes, start.affixes);
  assert.equal(await owned("orb_chaos"), 2);
  assert.match(await note(), /已使用 3 顆混沌石，保留/);
  assert.deepEqual(await pressed(), [false, true, true, false], "用完仍然鎖著");
  assert.ok(await orb("orb_chaos").isDisabled(), "剩 2 顆不夠鎖定用");
  assert.match(await orb("orb_chaos").innerText(), /3/);
  assert.ok((await page.locator("#en-body [data-lock], #en-body [data-orb]").evaluateAll(all => all.map(b => b.getBoundingClientRect().height))).every(h => h >= 36));
  await page.locator('[data-kind="orbs"]').evaluate(e => e.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(400);
  await fits("強化視窗");
  await lab.shot(page, "orbs-lock-phone");
  await lock(1).click(); await lock(2).click();
  assert.deepEqual(await pressed(), [false, false, false, false]);
  await orb("orb_chaos").click();
  assert.equal(await owned("orb_chaos"), 1, "沒鎖只用 1 顆");

  // 神聖石：種類與順序不變，只換數值，鎖定還在。
  await lock(0).click();
  const plain = await item();
  await orb("orb_divine").click();
  await page.locator("#npc-text").filter({ hasText: "85%～125%" }).waitFor();
  await yes();
  const divine = await item();
  assert.deepEqual(types(divine), types(plain));
  assert.notDeepEqual(divine.affixes, plain.affixes);
  const rates = await T("rates", "sword");
  assert.ok(rates.every(r => r >= 85 && r <= 125), `${rates}`);
  assert.match(await note(), /數值已重抽/);
  assert.deepEqual(await pressed(), [true, false, false, false]);
  await load();
  assert.deepEqual(await item(), divine, "重新載入後結果不變");
  await T("open", "sword");

  // 剝離石：拿掉第一條，鎖定跟著原本那條往前移。
  await lock(3).click();
  await orb("orb_annul").click();
  await page.locator("#npc-text").filter({ hasText: "鎖定對這種通貨石無效" }).waitFor();
  await page.evaluate(() => { const native = Math.random; Math.random = () => 0; try { document.querySelector("#npc-options button.primary").click(); } finally { Math.random = native; } });
  assert.deepEqual((await item()).affixes, divine.affixes.slice(1));
  assert.deepEqual(await pressed(), [false, false, true]);
  assert.match(await note(), /已拿掉「.+」/);
  assert.equal(await owned("orb_annul"), 0);

  // 精髓石：先選能力；取消或裝備在別處變過都不扣；選了就一定出現。
  const before = await item(), wants = page.locator("#npc-text .en-wants input");
  await orb("orb_essence").click();
  assert.ok(await page.locator("#npc-options button.primary").isDisabled(), "沒選不能用");
  const names = await page.locator("#npc-text .en-wants label").allInnerTexts();
  assert.ok(names.length > 5 && names.every(n => n.trim() && !/\d/.test(n)), names.join());
  assert.equal(new Set(names).size, names.length);
  await page.waitForTimeout(400);
  await fits("精髓石選單");
  await lab.shot(page, "orbs-essence-phone");
  await page.locator("#npc-options button:not(.primary)").click();
  assert.deepEqual(await item(), before);
  await orb("orb_essence").click();
  await wants.first().check();
  await T("touch", "sword"); await yes();
  assert.deepEqual([(await item()).affixes, await owned("orb_essence")], [before.affixes, 2], "裝備變過就不使用");
  assert.deepEqual(await pressed(), [false, false, false], "裝備在別處變過就解除鎖定");
  await lock(0).click();
  await orb("orb_essence").click();
  const want = await wants.last().inputValue();
  await wants.last().check(); await yes();
  assert.ok(types(await item()).includes(want));
  assert.equal(await owned("orb_essence"), 1);
  assert.match(await note(), /已獲得「/);
  assert.ok(!(await pressed()).includes(true), "精髓石會解除鎖定");

  await T("seed", { medal: 1, orb_alchemy: 1, orb_chaos: 2, orb_exalt: 1, orb_fate: 1 });
  await T("open", "sword");
  assert.deepEqual(await Promise.all(["orb_alchemy", "orb_chaos", "orb_exalt", "orb_fate"].map(id => orb(id).isDisabled())), [false, false, true, true]);
  await orb("orb_alchemy").click();
  await page.locator("#npc-text").filter({ hasText: "不能復原" }).waitFor();
  assert.equal((await item()).quality, 1, "確認前不動裝備");
  await yes();
  const epic = await item();
  assert.deepEqual([epic.quality, epic.affixes.length, epic.cards.length, epic.cards[0], epic.refine, epic.star, epic.safe], [3, 4, 3, 4115, 7, 3, true]);
  await orb("orb_exalt").click();
  assert.equal((await item()).affixes.length, 5);
  assert.ok(await orb("orb_exalt").isDisabled());
  await orb("orb_chaos").click(); await yes();
  const once = await item();
  assert.notDeepEqual(once.affixes, epic.affixes); assert.equal(once.affixes.length, 5);
  await orb("orb_chaos").click(); // 同一次打開只問第一次
  assert.notDeepEqual((await item()).affixes, once.affixes);
  assert.ok(await orb("orb_chaos").isDisabled());
  await page.locator(".en-legends summary").click();
  await page.locator('[data-kind="orbs"]').scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await lab.shot(page, "orbs-phone");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "手機畫面不可左右捲動");
  assert.ok(await orb("orb_fate").isDisabled(), "命運石不能把一般裝備變成聖物");
  await T("relic", 5); await T("open", "sword");
  assert.match(await page.locator("#en-body").innerText(), /第 5 階 → 第 6 階/);
  await lab.shot(page, "orbs-fate");
  await orb("orb_fate").click();
  assert.match(await note(), /升到第 6 階/);
  const unique = await item();
  assert.deepEqual([unique.itemId, unique.quality, unique.tier, unique.refine, unique.cards[0], unique.affixes[0].stat], [1139, 5, 6, 7, 4115, "dmg"]);
  assert.match(await T("name", "sword"), /【噬魂】/);
  assert.equal(await page.locator("#en-body [data-orb]:not([data-orb=orb_fate]), #en-body [data-line]").count(), 0, "聖物不能洗");
  assert.ok(await orb("orb_fate").isDisabled(), "不能超過打過的最高階級");
  assert.deepEqual((await T("bag")).materials, { medal: 1 });
  assert.ok(await T("tradable", "sword"));
  const stats = await T("stats", "sword");
  assert.match(stats.tip, /聖物/);
  console.log("聖物裝分", stats.gs, "同底材隨機神話平均", Math.round(await T("normal")));
  await page.locator("#en-body").evaluate(b => { b.scrollTop = b.scrollHeight; });
  await lab.shot(page, "orbs-unique");
  await load();
  assert.deepEqual(await item(), unique, "重新載入後詞條不變");

  // 結算：亂數為 0 時每種都掉，並多一件聖物；重新載入後還在。
  await T("go", "c3_thor");
  await page.waitForFunction(() => window.orbTest.world()?.enemies.length > 0, null, { timeout: 60000 });
  await page.evaluate(() => { const native = Math.random; Math.random = () => 0; try { window.orbTest.finish(true, 700); } finally { Math.random = native; } });
  await page.locator("#gameover:not(.hidden)").waitFor();
  assert.match(await page.locator("#go-stats .go-orbs").innerText(), /獲得聖物裝備！[\s\S]*【[\s\S]*點金石[\s\S]*混沌石[\s\S]*神聖石[\s\S]*精髓石[\s\S]*崇高石[\s\S]*剝離石[\s\S]*命運石/);
  await page.locator("#go-stats .go-orbs").scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await lab.shot(page, "orbs-result");
  const count = bag => bag.inventory.filter(i => i.affixes?.[0]?.stat === "dmg").length, bag = await T("bag");
  assert.equal(count(bag), 2);
  await page.locator("#btn-restart").click();
  await load();
  assert.equal(count(await T("bag")), 2);
  assert.deepEqual((await T("bag")).materials, bag.materials);

  // 剝離到只剩鎖住的那條：鎖定自動解除，混沌石照常一顆。
  const two = [{ stat: "str", value: 6 }, { stat: "crit", value: .06 }];
  await T("seed", { orb_annul: 1, orb_chaos: 1 }, { quality: 3, affixes: two });
  await T("open", "sword");
  await page.evaluate(() => { window.nativeRandom = Math.random; });
  await page.locator('#en-body [data-lock="0"]').click();
  await orb("orb_annul").click();
  await page.evaluate(() => { Math.random = () => .9; }); // 拿掉第二條
  await yes();
  await page.evaluate(() => { Math.random = window.nativeRandom; });
  assert.deepEqual((await item()).affixes, two.slice(0, 1));
  assert.equal(await orb("orb_chaos").isDisabled(), false);
  await orb("orb_chaos").click(); await yes();
  assert.equal((await item()).affixes.length, 4);
  // 洗出一模一樣的結果不扣通貨石。
  await page.locator("#en-close, #en-done").last().click().catch(() => {});
  await T("seed", { orb_essence: 1 }, { quality: 1, affixes: [{ stat: "str", value: 6 }] });
  await T("open", "sword");
  await orb("orb_essence").click();
  await page.locator('#npc-text input[value="str:"]').check(); await yes();
  assert.deepEqual((await T("bag")).materials, { orb_essence: 1 });
  assert.deepEqual(lab.errors ?? [], []);
} finally { await lab.close(); }
