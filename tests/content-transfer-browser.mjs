// 換裝搬家與極品詞條：真的按強化視窗的按鈕；舊裝備消失、卡片與寶石退回、身上換成新的；極品詞條不會被洗掉也不會被自動賣掉。
import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { openLab } from "./helpers/jobs-lab.mjs";

const main = await readFile(new URL("../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8");
const hook = `;window.moveTest = {
  seed() {
    const id = "move", hero = {...OI("swordsman"), id, name:"Mover", job:"swordsman", level:99, starterGiven:true, slot:0, look:{gender:"m",hair:1,hairColor:0,cloth:0}, record:II(), createdAt:Date.now()};
    const other = {...hero, id:"other", name:"Other", slot:1, equipped:{weapon:"others"}};
    hero.equipped = {weapon:"old", acc2:"ringold"}; sd([hero, other]);
    const piece = (uid, itemId, quality, tier, more) => ({...Lh(itemId, ig(itemId, quality)), uid, quality, tier, ilvl:40, affixes:Sh(quality, tier, itemId, "swordsman"), ...more});
    const fresh = piece("new", 1105, 4, 6, {isNew:true, refineFails:2});
    fresh.affixes = prime.rollPrime(fresh.affixes, 4, 6, () => 0);
    const old = piece("old", 1105, 4, 4, {refine:8, star:3, safe:true, jewels:["test-gem"]}); old.cards[0] = 4115;
    Yo({...Pt(), kafra:100000, inventory:[old, fresh, piece("others", 1105, 4, 4, {refine:10}), piece("plain", 1105, 2, 4), piece("armor", 2301, 3, 4, {refine:9}),
      piece("ringold", 2601, 3, 4, {star:5}), piece("ringnew", 2601, 4, 6)], cards:{}, jewels:{}, materials:{orb_chaos:50, orb_annul:5, orb_essence:5, medal:300}});
  },
  open: (uid, tab = "move") => openEnhance("move", uid, null, tab),
  state: () => { const {inventory, cards, jewels} = Pt(); return {uids:inventory.map(i => i.uid), cards, jewels, equipped:st("move").equipped}; },
  item: uid => Pt().inventory.find(i => i.uid === uid),
  name: uid => ea(Pt().inventory.find(i => i.uid === uid)),
  at: uid => { const i = Pt().inventory.find(i => i.uid === uid); return prime.primeIndex(i.affixes, En(i)); },
  tip: uid => gl(Pt().inventory.find(i => i.uid === uid)),
  // 真的進場撿一件史詩裝備；自動賣出開到最高。
  async go() { Ws(); await Zi(st("move"), undefined, {...An}, "prontera"); }, world: () => W,
  drop(luck) {
    W.autoSell = 5; const random = Math.random;
    if (luck) Math.random = () => 0; else Math.random = () => .9;
    try { W.collect({kind:"loot", ref:1105, quality:3}); } finally { Math.random = random; }
    return W.runLoot.at(-1);
  },
};`;
const lab = await openLab();
try {
  const page = await lab.person("move");
  await page.route("**/build/main-B5fPZH1M.js", r => r.fulfill({ contentType: "text/javascript", body: `${main}\n${hook}\n` }));
  await page.setViewportSize({ width: 390, height: 844 });
  const load = async () => { await page.waitForTimeout(1000); await page.reload(); await page.waitForFunction(() => window.moveTest && !document.querySelector("#sp-play")?.disabled, null, { timeout: 120000 }); await page.evaluate(() => document.getElementById("splash").classList.add("hidden")); };
  const T = (name, ...args) => page.evaluate(([name, args]) => window.moveTest[name](...args), [name, args]);
  await load(); await T("seed");

  assert.ok(await T("at", "new") >= 0);
  assert.match(await T("name", "new"), / ✦$/);
  assert.match(await T("tip", "new"), /極品詞條/);
  assert.doesNotMatch(await T("name", "old"), /✦/);

  await T("open", "new");
  const move = page.locator("[data-move]");
  await move.scrollIntoViewIfNeeded();
  await lab.shot(page, "transfer-section");
  await move.click();
  const options = page.locator('#npc-text [name="en-from"]'), go = page.locator("#npc-options button.primary");
  assert.equal(await options.count(), 1, "只列同部位、強化較高、沒被別人穿著的");
  assert.ok(await go.isDisabled());
  await options.first().check({ force: true });
  await page.waitForTimeout(400);
  const text = await page.locator("#npc-text").innerText();
  assert.match(text, /穿著中/); assert.match(text, /\+0 ▶ \+10/); assert.match(text, /ATK \d+ ▶ \d+/); assert.match(text, /會消失，不能復原/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "手機畫面不可左右捲動");
  await lab.shot(page, "transfer-preview");
  const before = await T("item", "new");
  await go.click();
  const item = await T("item", "new"), state = await T("state");
  assert.deepEqual([item.refine, item.star, item.safe, item.refineFails, item.isNew], [7, 3, true, undefined, undefined]);
  assert.deepEqual(item.affixes, before.affixes);
  assert.ok(!state.uids.includes("old") && state.uids.length === 6);
  assert.deepEqual([state.cards, state.jewels, state.equipped.weapon], [{ 4115: 1 }, { "test-gem": 1 }, "new"]);
  assert.match(await page.locator("#en-note").innerText(), /搬過來/);
  assert.ok(await move.isDisabled());

  // 極品詞條沒有鎖定按鈕，洗幾次都在。
  await page.locator('[data-tab="lines"]').click();
  const at = await T("at", "new"), best = item.affixes[at];
  assert.equal(await page.locator(`[data-lock="${at}"]`).count(), 0);
  await page.locator('[data-orb="orb_chaos"]').scrollIntoViewIfNeeded();
  assert.match(await page.locator("[data-kind=orbs] .prime-tag").innerText(), /只有命運石會整件換掉/);
  await lab.shot(page, "prime-orbs");
  for (let n = 0; n < 12; n++) {
    await page.locator('[data-orb="orb_chaos"]').click();
    if (!n) { assert.match(await page.locator("#npc-text").innerText(), /極品詞條會留著/); await go.click(); }
    const now = await T("item", "new"), i = await T("at", "new");
    assert.deepEqual(now.affixes[i], best);
  }
  await page.locator("#en-close").click();

  // 飾品不扣等級，同一格換上新的。
  await T("open", "ringnew"); await move.click(); await options.first().check({ force: true }); await go.click();
  const ring = await T("item", "ringnew");
  assert.deepEqual([ring.refine, ring.star, (await T("state")).equipped.acc2], [undefined, 5, "ringnew"]);
  await page.locator("#en-close").click();
  await load();
  assert.deepEqual((await T("item", "new")).refine, 7);

  await T("go");
  await page.waitForFunction(() => window.moveTest.world()?.enemies.length > 0, null, { timeout: 60000 });
  const plain = await T("drop", false);
  assert.equal(plain.autoSold, true);
  const lucky = await T("drop", true);
  assert.equal(lucky.autoSold, undefined, "極品不會被自動賣掉");
  await page.locator("#drop-reveal .dr-prime").waitFor();
  assert.match(await page.locator("#drop-reveal .dr-name").innerText(), /✦/);
  await page.waitForTimeout(500);
  await lab.shot(page, "prime-drop");
  assert.deepEqual(lab.errors, []);
  console.log("content transfer browser: ok");
} finally { await lab.close(); }
