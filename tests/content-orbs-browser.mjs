// 通貨石與傳奇裝備：真的按強化視窗的按鈕，重新載入後詞條不變；每場結算會掉，傳奇可以交易。
import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { openLab } from "./helpers/jobs-lab.mjs";

const PHONE = { width: 390, height: 844 }, main = await readFile(new URL("../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8");
const hook = `;window.orbTest = {
  seed(materials) {
    const id = "orbs", hero = {...OI("swordsman"), id, name:"Smith", job:"swordsman", level:99, starterGiven:true, slot:0, look:{gender:"m",hair:1,hairColor:0,cloth:0}, record:II(), createdAt:Date.now()};
    hero.equipped = {weapon:"sword"}; sd([hero]);
    Yo({...Pt(), kafra:0, inventory:[{...Lh(1105,1), uid:"sword", quality:1, tier:6, ilvl:80, refine:7, star:3, affixes:Sh(1,6,1105,"swordsman"), cards:[4115]}], cards:{}, materials});
  },
  item: uid => Pt().inventory.find(i => i.uid === uid), bag: () => Pt(), open: uid => openEnhance("orbs", uid), name: uid => ea(Pt().inventory.find(i => i.uid === uid)),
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
  for (const [job, count] of await T("jobs")) assert.ok(count > 0, `${job} 沒有能用的傳奇武器`);

  await T("seed", { medal: 1, orb_alchemy: 1, orb_chaos: 2, orb_exalt: 1, orb_fate: 1 });
  await T("open", "sword");
  const orb = id => page.locator(`#en-body [data-orb="${id}"]`), yes = () => page.locator("#npc-options button.primary").click(), item = () => T("item", "sword");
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
  await orb("orb_fate").click(); await yes();
  const unique = await item();
  assert.deepEqual([unique.itemId, unique.quality, unique.tier, unique.refine, unique.cards[0], unique.affixes[0].stat], [1139, 5, 6, 7, 4115, "dmg"]);
  assert.match(await T("name", "sword"), /【噬魂】/);
  assert.equal(await page.locator("#en-body [data-orb], #en-body [data-line]").count(), 0, "傳奇不能洗");
  assert.deepEqual((await T("bag")).materials, { medal: 1 });
  assert.ok(await T("tradable", "sword"));
  const stats = await T("stats", "sword");
  assert.match(stats.tip, /傳奇/);
  console.log("傳奇裝分", stats.gs, "同底材隨機聖物平均", Math.round(await T("normal")));
  await page.locator("#en-body").evaluate(b => { b.scrollTop = b.scrollHeight; });
  await lab.shot(page, "orbs-unique");
  await load();
  assert.deepEqual(await item(), unique, "重新載入後詞條不變");

  // 結算：亂數為 0 時每種都掉，並多一件傳奇；重新載入後還在。
  await T("go", "c3_thor");
  await page.waitForFunction(() => window.orbTest.world()?.enemies.length > 0, null, { timeout: 60000 });
  await page.evaluate(() => { const native = Math.random; Math.random = () => 0; try { window.orbTest.finish(true, 700); } finally { Math.random = native; } });
  await page.locator("#gameover:not(.hidden)").waitFor();
  assert.match(await page.locator("#go-stats .go-orbs").innerText(), /獲得傳奇裝備！[\s\S]*【[\s\S]*點金石[\s\S]*混沌石[\s\S]*崇高石[\s\S]*命運石/);
  await page.locator("#go-stats .go-orbs").scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await lab.shot(page, "orbs-result");
  const count = bag => bag.inventory.filter(i => i.affixes?.[0]?.stat === "dmg").length, bag = await T("bag");
  assert.equal(count(bag), 2);
  await page.locator("#btn-restart").click();
  await load();
  assert.equal(count(await T("bag")), 2);
  assert.deepEqual((await T("bag")).materials, bag.materials);
  assert.deepEqual(lab.errors ?? [], []);
} finally { await lab.close(); }
