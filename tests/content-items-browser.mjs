// 真瀏覽器：新裝備與新卡片穿得上、數值會變、存檔重載還在、說明視窗與圖片都正常、戰鬥中掉得出來。
//   node tests/content-items-browser.mjs
import { strict as assert } from "node:assert";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const out = new URL("../test-results/", import.meta.url), begun = Date.now();
const say = (...text) => console.log(`[${((Date.now() - begun) / 1000).toFixed(1)}s]`, ...text);
await mkdir(out, { recursive: true });
const server = spawn(process.env.PYTHON ?? "python3", ["serve_local.py", "--no-browser", "--port", "0"], {
  cwd: new URL("../", import.meta.url), stdio: ["ignore", "pipe", "inherit"],
});
const errors = [], missing = [];
let browser;
try {
  const [line] = await once(server.stdout, "data", { signal: AbortSignal.timeout(15000) });
  const url = line.toString().match(/http:\/\/127\.0\.0\.1:\d+\//)[0];
  const main = await readFile(new URL("../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8");
  browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"], executablePath: process.env.CHROME_PATH });
  const context = await browser.newContext({ serviceWorkers: "block", locale: "zh-TW", bypassCSP: true, viewport: { width: 1280, height: 820 } });
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  page.on("pageerror", e => { errors.push(e.message); console.error(e.stack); });
  page.on("console", m => { if (m.type() === "error" && /content-items|extensions/.test(m.text())) errors.push(m.text()); });
  page.on("response", r => { if (r.status() >= 400 && r.url().startsWith(url)) missing.push(new URL(r.url()).pathname); });
  await page.route("https://**", r => r.abort());
  await page.route("**/build/main-B5fPZH1M.js", r => r.fulfill({ contentType: "text/javascript", body: main + `
Be.fpsCap=true;Be.fpsLimit=15;
window.T={
  items:contentItems, gear:Ae, cards:Zt, drops:qi, plaza:()=>ce, world:()=>W, captain:()=>OV("items-test"), hero:()=>st("items-test"),
  make(job,gender="m"){return {...OI(job),id:"items-test",slot:0,name:"Items",job,promotion:job,look:{gender,hair:1,hairColor:0,cloth:0},record:II(),createdAt:1,level:99,jobLevel:1};},
  jobs:()=>[...Wt,...za].map(j=>j.id).filter(j=>j!=="novice"),
  add(hero,id,quality=2){const item={...Lh(id,ig(id,quality)),quality,tier:4,affixes:[]};hero.inventory.push(item);return item;},
  wear:X5, socket:vb, can:Ao, tip:gl, cardTip:rd, icon:Ee, cardIcon:menuCard, name:kt, cardName:jt, score:Xo,
  stats(hero){return JSON.stringify(K5(hero),(k,v)=>typeof v==="function"?undefined:v);},
  save:io, enter:os, hide:()=>Gt.hide(), kinds:Xe, textures:()=>re.itemTextures, chest:()=>W.gemTextures.chest,
};` }));
  const load = async () => {
    await page.goto(url);
    await page.waitForFunction(() => window.T && !document.querySelector("#sp-play")?.disabled);
  };
  await load();
  assert.deepEqual(await page.evaluate(() => [T.items().gear.size, T.items().cards.size]), [592, 312]);
  assert.equal(await page.locator("#extension-error").count(), 0);
  say("title ready, 592 pieces and 312 cards registered");

  // 套裝規則引用的卡片與裝備：列出遊戲裡沒有的，讓這種規則不會悄悄失效。
  const unknown = await page.evaluate(async () => {
    const { CARD_SPECIALS, SETS } = await import("/extensions/content/data/sets-rules.js");
    const known = id => T.gear[id] || T.cards[id];
    const pieces = set => set.pairs ?? set.pieces ?? set.groups.flatMap(g => [g.a, g.b]);
    return {
      cards: Object.keys(CARD_SPECIALS).filter(id => !T.cards[id]),
      sets: SETS.map((set, i) => [i, pieces(set).filter(ids => !ids.some(known))]).filter(([, lost]) => lost.length),
      total: [Object.keys(CARD_SPECIALS).length, SETS.length],
    };
  });
  assert.deepEqual([unknown.cards, unknown.sets], [[], []]);
  say("every set and card rule has its pieces in the game", JSON.stringify(unknown.total));

  // 每一件裝備都找得到能穿的職業，穿上後數值改變。
  const worn = await page.evaluate(() => {
    const problems = [], slots = {}, jobs = T.jobs();
    for (const id of T.items().gear) {
      let ok = false;
      for (const job of jobs) for (const gender of ["m", "f"]) {
        if (ok) break;
        const hero = T.make(job, gender);
        if (!T.can(hero, T.gear[id])) continue;
        const before = T.stats(hero), item = T.add(hero, id);
        if (!T.wear(hero, item.uid)) continue;
        ok = T.stats(hero) !== before && T.score(item, job, hero) > 0;
        const [slot] = Object.entries(hero.equipped).find(([, uid]) => uid === item.uid);
        slots[slot] = (slots[slot] ?? 0) + 1;
      }
      if (!ok) problems.push(id + " " + T.name(id));
    }
    return { problems, slots };
  });
  assert.deepEqual(worn.problems, []);
  assert.equal(Object.keys(worn.slots).length, 9, JSON.stringify(worn.slots));
  say("every piece can be worn and changes the stats", JSON.stringify(worn.slots));

  // 每一張卡片插進新裝備，數值再改變一次。
  const socketed = await page.evaluate(() => {
    const problems = [], done = {};
    const carrier = { weapon: "weapon", shield: "shield", headgear: "head_top", armor: "armor", garment: "garment", shoes: "shoes", accessory: "acc" };
    const list = [...T.items().gear].map(id => T.gear[id]);
    for (const id of T.items().cards) {
      const card = T.cards[id], hero = T.make("swordsman");
      const def = list.find(item => item.slot === carrier[card.compound] && T.can(hero, item));
      const item = T.add(hero, def.id, 5);
      T.wear(hero, item.uid);
      hero.cards[id] = 1;
      const before = T.stats(hero), refused = T.socket(hero, item.uid, 0, id);
      if (refused || T.stats(hero) === before || hero.cards[id]) problems.push([id, T.cardName(id), refused]);
      else done[card.compound] = (done[card.compound] ?? 0) + 1;
    }
    return { problems, done };
  });
  assert.deepEqual(socketed.problems, []);
  say("every card fits a new piece and changes the stats", JSON.stringify(socketed.done));

  // 說明視窗與名稱。
  const tips = await page.evaluate(() => {
    const bad = [], images = new Set(), hero = T.make("swordsman"), collect = html => {
      const box = new DOMParser().parseFromString(html, "text/html");
      for (const image of box.images) images.add(image.getAttribute("src"));
      return box.body.textContent;
    };
    for (const id of T.items().gear) for (const quality of [0, 5]) try {
      const text = collect(T.tip(T.add(hero, id, quality), "", hero));
      if (!text.includes(T.name(id)) || /undefined|NaN|\[object/.test(text)) bad.push([id, text.slice(0, 80)]);
      images.add(T.icon(id));
    } catch (error) { bad.push([id, error.message]); }
    for (const id of T.items().cards) try {
      const text = collect(T.cardTip(id));
      if (!text.includes(T.cardName(id)) || !text.trim() || /undefined|NaN|\[object/.test(text)) bad.push([id, text.slice(0, 80)]);
      images.add(T.cardIcon(id));
    } catch (error) { bad.push([id, error.message]); }
    const chinese = [...T.items().gear].filter(id => /[\u4e00-\u9fff]/.test(T.name(id))).length + [...T.items().cards].filter(id => /[\u4e00-\u9fff]/.test(T.cardName(id))).length;
    return { bad, images: [...images], chinese };
  });
  assert.deepEqual(tips.bad, []);
  assert.ok(tips.chinese > 890, `中文名稱 ${tips.chinese}`);
  // 佔位圖會在縮圖包下載後換成正式圖，所以等到全部是真正的網址再逐張載入。
  await page.waitForFunction(() => ![...T.items().gear].map(T.icon).concat([...T.items().cards].map(T.cardIcon)).some(src => /svg\+xml/.test(src)));
  const broken = await page.evaluate(async () => {
    const list = new Set([...T.items().gear].map(T.icon).concat([...T.items().cards].map(T.cardIcon)));
    const result = await Promise.all([...list].map(src => new Promise(done => {
      const image = new Image();
      image.onload = () => done(image.naturalWidth > 0 ? null : src);
      image.onerror = () => done(src.slice(0, 80));
      image.src = src;
    })));
    return { size: list.size, bad: result.filter(Boolean) };
  });
  assert.deepEqual(broken.bad, []);
  say(`904 tooltips without errors, ${tips.chinese} Chinese names, ${broken.size} pictures load`);

  // 全身新裝備＋新卡片，存檔、重新載入、數值不變。
  const saved = await page.evaluate(() => {
    T.save(T.make("swordsman")); // 倉庫由全部角色共用，要先建立角色再從存檔取出來改
    const hero = T.hero(), defs = [...T.items().gear].map(id => T.gear[id]).filter(def => T.can(hero, def));
    for (const slot of ["weapon", "shield", "head_top", "head_mid", "head_low", "armor", "garment", "shoes", "acc", "acc"]) {
      const def = defs.find(d => d.slot === slot && !["양손검", "양손창", "양손도끼"].includes(d.wtype) && !hero.inventory.some(i => i.itemId === d.id));
      const item = T.add(hero, def.id, 5), kind = slot.startsWith("head") ? "headgear" : slot === "acc" ? "accessory" : slot;
      if (!T.wear(hero, item.uid)) throw Error("穿不上 " + def.id);
      const card = [...T.items().cards].find(id => T.cards[id].compound === kind && !hero.inventory.some(i => i.cards.includes(id)));
      hero.cards[card] = 1;
      const refused = item.cards.length ? T.socket(hero, item.uid, 0, card) : null;
      if (refused) throw Error(refused);
    }
    hero.cards[4043] = 2;
    T.save(hero);
    return { stats: T.stats(T.hero()), equipped: T.hero().equipped, inventory: T.hero().inventory, cards: T.hero().cards };
  });
  assert.equal(Object.keys(saved.equipped).length, 10);
  assert.ok(saved.inventory.filter(item => item.cards.some(Boolean)).length >= 8);
  await load();
  await page.evaluate(async () => (await import("/extensions/content/sets/bridge.js")).contentReady()); // 套裝規則載入後才有加成
  const again = await page.evaluate(() => ({ stats: T.stats(T.hero()), equipped: T.hero().equipped, inventory: T.hero().inventory, cards: T.hero().cards }));
  assert.deepEqual(again, saved);
  say("a character dressed in new gear and cards survives a reload with the same stats");

  await page.evaluate(async () => { T.hide(); await T.enter("items-test"); });
  await page.waitForFunction(() => T.plaza());
  await page.locator("#lobby-char").evaluate(e => e.click());
  await page.locator("#charpanel").waitFor();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: fileURLToPath(new URL("content-items-1-character.png", out)) });
  await page.locator('#charpanel [data-tab*="card"], #charpanel [data-tab*="bag"]').first().evaluate(e => e.click()).catch(() => {});
  await page.waitForTimeout(500);
  await page.screenshot({ path: fileURLToPath(new URL("content-items-2-bag.png", out)) });
  assert.deepEqual(await page.evaluate(() => [...document.images].filter(i => i.checkVisibility() && i.complete && !i.naturalWidth).map(i => i.src)), []);
  await page.keyboard.press("Escape");

  // 百科：新項目列得出來，搜尋找得到。
  await page.evaluate(() => document.querySelector("#wiki-btn").click());
  await page.waitForSelector("#wk-search:enabled");
  await page.locator('#wk-nav [data-sec="moregear"]').evaluate(e => e.click());
  await page.locator("#wk-detail .wk-gear").first().waitFor();
  const wiki = await page.evaluate(() => {
    const more = new Set([...document.querySelectorAll("#wk-detail .wk-gear")].map(e => +e.dataset.wkKey));
    return { more: [...more], tabs: document.querySelectorAll("#wk-detail [data-pane-tab]").length };
  });
  await page.waitForTimeout(800);
  await page.screenshot({ path: fileURLToPath(new URL("content-items-3-wiki.png", out)) });
  await page.locator('#wk-detail [data-pane-tab="card-weapon"]').click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: fileURLToPath(new URL("content-items-4-wiki-cards.png", out)) });
  const native = async id => {
    await page.locator(`#wk-nav [data-sec="${id}"]`).evaluate(e => e.click());
    await page.waitForFunction(() => document.querySelector("#wk-detail [data-wk-key]"));
    return page.evaluate(() => [...document.querySelectorAll("#wk-detail [data-wk-key]")].flatMap(e => e.dataset.wkKey.split(" ").map(Number)));
  };
  const listed = new Set([...wiki.more, ...await native("equip"), ...await native("cards")]);
  const lost = await page.evaluate(() => [...T.items().gear, ...T.items().cards]).then(all => all.filter(id => !listed.has(id)));
  assert.deepEqual(lost, []);
  say(`guide lists all new entries (${wiki.more.length} of them wait for their monsters)`);
  await page.locator("#wk-close").click();

  // 戰鬥：蟻穴的怪已在遊戲裡，掉出來的是新裝備，撿起來會進包包。
  await page.evaluate(() => T.captain());
  await page.click('.stg-card[data-i="0"]');
  await page.click("#stg-go");
  await page.locator("#npc-options button.primary").click({ timeout: 5000 }).catch(() => {});
  await page.waitForFunction(() => T.world()?.time > 1, null, { timeout: 120000 });
  const drop = await page.evaluate(() => {
    const w = T.world(), before = w.pickups.length;
    const andre = { def: { ...T.kinds.andre, id: "andre" }, x: w.player.x + 130, y: w.player.y };
    w.dropEnemyGear(andre, 0, 1e6, 1); // 蟻穴的怪原本沒有掉落表，這裡不能掉東西
    w.dropExtraGear(andre, 0, 1e6);
    const list = w.pickups.slice(before).map(p => p.ref);
    return { list, known: list.every(id => T.items().gear.has(id)), icons: list.every(id => T.textures().get(id)) };
  });
  assert.ok(drop.list.length === 1 && drop.known && drop.icons, JSON.stringify(drop));
  await page.waitForTimeout(250);
  await page.screenshot({ path: fileURLToPath(new URL("content-items-5-drop.png", out)) });
  const picked = await page.evaluate(() => { const w = T.world(), p = w.pickups.find(p => T.items().gear.has(p.ref)); if (p) w.collect(p); return w.runLoot.map(item => item.id); });
  assert.deepEqual(picked, drop.list);
  say("a monster dropped", drop.list.join(), "and the piece went to the run loot");
  await page.evaluate(() => { const w = T.world(); w.events.onGameOver(true); });
  await page.waitForFunction(id => T.hero().inventory.some(item => item.itemId === id && item.tier), drop.list[0]);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: fileURLToPath(new URL("content-items-6-result.png", out)) });
  say("after the run the piece is in the saved bag");

  // 網路慢：套裝規則還沒下載完就按開戰，要等到規則載入才進場，整場才有效果。
  let release;
  const held = new Promise(done => { release = done; });
  await page.route("**/extensions/content/data/sets-rules.js", async r => { await held; await r.continue(); });
  await load();
  await page.evaluate(() => {
    T.save(T.make("swordsman"));
    const hero = T.hero(), weapon = T.add(hero, [...T.items().gear].find(id => T.gear[id].slot === "weapon" && T.can(hero, T.gear[id])), 5);
    T.wear(hero, weapon.uid); weapon.cards[0] = 4123; T.save(hero);
  });
  await page.evaluate(async () => { T.hide(); await T.enter("items-test"); });
  await page.evaluate(() => T.captain());
  await page.click('.stg-card[data-i="0"]');
  await page.click("#stg-go");
  await page.locator("#npc-options button.primary").click({ timeout: 2500 }).catch(() => {});
  await page.waitForTimeout(2000);
  assert.ok(!(await page.evaluate(() => T.world())), "規則還沒載入就開戰了");
  release();
  await page.waitForFunction(() => T.world()?.time > .2, null, { timeout: 60000 });
  assert.ok(await page.evaluate(() => T.world().loadout?.contentActive ?? T.world().contentActive), "開戰後沒有卡片能力");
  say("on a slow network the battle waits for the card and set rules");

  assert.deepEqual(errors, []);
  assert.deepEqual(missing, []);
  say("no page errors, no missing files");
} finally {
  await browser?.close();
  server.kill();
}
