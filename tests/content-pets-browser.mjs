// 真瀏覽器：31 隻寵物都能在角色介面裝備、在廣場與戰鬥中跟隨；蛋會掉、能帶回家；
// 50 種寶箱道具都能從寶箱取得並改變能力；首領與高塔頭飾能解鎖穿戴；重新載入後仍在。
import { strict as assert } from "node:assert";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { HUNTS, PETS } from "../ro-survivors-frontend-2026-12-02/extensions/content/data/pets.js";

const out = new URL("../test-results/", import.meta.url);
await mkdir(out, { recursive: true });
const unit = await readFile(new URL("content-pets.test.mjs", import.meta.url), "utf8");
const runItems = unit.match(/WIKI_RUN_ITEMS = `([^`]+)`/)[1].trim().split(/\s+/);
const main = await readFile(new URL("../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8");
const server = spawn(process.env.PYTHON ?? "python3", ["serve_local.py", "--no-browser", "--port", "0"], {
  cwd: new URL("../", import.meta.url), stdio: ["ignore", "pipe", "ignore"],
});
const HOOK = `
window.lab = { contentPets, $n, Fo, B5, Xe, pt, _a, Ga, Rs, Ae, re, Tt, Ee, kt, Ln, ww, wa, ad, oC, Jv, VP, og, $q, st, io, os, Zi, An, M1, Wo, wikiPets, Aa, S,
  plaza: () => ce, world: () => W,
  refresh: () => contentPets.refresh({ wiki: wikiPets, achievements: Ga, cosmetics: _a, equipment: Ae, kills: al }),
  async hero(pet) {
    Gt.hide();
    io({ ...OI("swordsman"), id: "pets-test", slot: 0, name: "寵物測試", job: "swordsman", look: { gender: "m", hair: 1, hairColor: 0, cloth: 0 },
      record: II(), createdAt: Date.now(), level: 30, jobLevel: 10, pet });
  } };
`;
const errors = [];
let browser;
try {
  const [line] = await once(server.stdout, "data", { signal: AbortSignal.timeout(15000) });
  const url = line.toString().match(/http:\/\/127\.0\.0\.1:\d+\//)[0];
  browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"], executablePath: process.env.CHROME_PATH });
  const context = await browser.newContext({ serviceWorkers: "block", locale: "zh-TW", viewport: { width: 1200, height: 800 } });
  const page = await context.newPage();
  page.setDefaultTimeout(45000);
  page.on("pageerror", e => errors.push(e.stack));
  page.on("response", r => { if (r.status() >= 400 && r.url().startsWith(url)) errors.push(r.status() + " " + r.url()); });
  page.on("console", m => { if (m.type() === "error" && /shader|\[extensions\]/i.test(m.text())) errors.push(m.text()); });
  await page.route("https://**", r => r.abort());
  await page.route("**/build/main-B5fPZH1M.js", r => r.fulfill({ contentType: "text/javascript", body: main + HOOK }));
  const shot = name => page.screenshot({ path: fileURLToPath(new URL(`content-pets-${name}.png`, out)) });
  const ready = async () => {
    for (let i = 0; i < 600; i++) {
      assert.deepEqual(errors, []);
      if (await page.evaluate(() => !!window.lab && document.querySelector("#sp-play")?.disabled === false).catch(() => false)) return;
      await page.waitForTimeout(200);
    }
    assert.fail("首頁沒有載入完成");
  };
  await page.goto(url);
  await ready();

  // 1. 尚未擁有時：怪物已在遊戲裡的才列出來。
  const before = await page.evaluate(() => ({ shown: lab.wikiPets.filter(p => p.content).map(p => p.id),
    hidden: lab.contentPets.pets.filter(p => p.secret).map(p => p.id), hints: lab.contentPets.pets.map(p => [p.id, p.hint(lab.S)]) }));
  console.log("可取得：" + before.shown.join("、") + "\n等怪物登錄：" + before.hidden.join("、"));
  for (const [id, hint] of before.hints) if (before.shown.includes(id)) console.log(" ", id, hint);
  assert.equal(before.shown.length + before.hidden.length, PETS.length);
  for (const id of ["baphomet_jr", "isis", "christmas_goblin", "green_maiden", "wanderer", "deviruchi", "marionette", "vitata", "laurell_weinder"]) assert.ok(before.shown.includes(id), id);

  // 2. 掉蛋：先用沒有寵物的帳號打一場。
  await page.evaluate(async () => { await lab.hero(); await lab.Zi(lab.st("pets-test"), undefined, { ...lab.An, bank: 1 }, "prontera"); });
  await page.waitForFunction(() => lab.world()?.enemies.length > 2);
  const eggs = await page.evaluate(async () => {
    const w = lab.world(), got = {};
    w.god = true;
    // 模擬之後才登錄的關卡變種，名稱規則和關卡內容相同。
    lab.Xe.c9_medusa = { ...lab.Xe.isis, id: "c9_medusa", name: "Medusa", sprite: "isis" };
    lab.refresh();
    const kill = id => {
      const enemy = w.spawnEnemy(id, 1, false), pet = lab.$n[id], random = Math.random;
      pet.fixedEggChance = 1;
      Math.random = () => .1; // 通過稀有蛋的判定
      try { w.killEnemy(enemy); } finally { Math.random = random; }
      const egg = w.pickups.find(p => p.kind === "egg" && p.ref === pet.egg);
      got[pet.id] = !!egg && !!lab.re.itemTextures.get(pet.egg);
      if (egg) { egg.dead = true; w.collect(egg, { sharedPartyLoot: true }); }
    };
    for (const pet of lab.contentPets.pets) if (pet.available) kill(pet.id === "medusa" ? "c9_medusa" : lab.Xe[pet.id] ? pet.id : pet.monster);
    const rare = lab.$n.isis, random = Math.random;
    Math.random = () => .9;
    got.rareGate = rare.canDrop() === false && lab.$n.medusa.canDrop() === true;
    Math.random = random;
    return { got, run: [...w.runEggs] };
  });
  assert.ok(Object.values(eggs.got).every(Boolean), JSON.stringify(eggs));
  assert.equal(eggs.run.length, before.shown.length + 1);

  // 3. 寶箱道具：每一種都從寶箱選取，能力真的改變，圖示不破。
  const items = await page.evaluate(async ids => {
    const w = lab.world(), bad = [];
    w.player.hp = 1;
    const stats = () => JSON.stringify(w.stats, (_, v) => v instanceof Map || v instanceof Set ? [...v] : v);
    for (const id of ids) {
      const def = lab.Rs[id];
      w.runItems.slots.clear(); w.recomputeStats();
      const plain = stats();
      w.chooseChest({ slot: def.slot, item: id, quality: 0, value: Math.max(...def.range), refine: 0 });
      const image = new Image();
      image.src = def.img ? "assets/" + def.img : lab.Ee(def.icon);
      const drawn = await image.decode().then(() => image.naturalWidth > 1, () => false);
      if (w.runItems.slots.get(def.slot)?.item !== id || stats() === plain || !drawn || !def.text(1)) bad.push([id, stats() === plain, drawn]);
      if (w.state !== "playing") w.state = "playing";
    }
    return bad;
  }, runItems);
  assert.deepEqual(items, []);
  await page.evaluate(() => lab.world().events.onGameOver(true));
  await page.waitForFunction(() => Object.keys(lab.Ln().pets).length > 5);
  const saved = await page.evaluate(() => Object.keys(lab.Ln().pets));
  for (const id of [...before.shown, "medusa"]) assert.ok(saved.includes(id), "帶回家：" + id);
  console.log(`ok  掉蛋 ${eggs.run.length} 種並存檔，寶箱道具 ${runItems.length} 種`);

  // 4. 重新載入：剛才的變種怪物不在了，存檔裡的米杜沙仍要讀得到。再把其餘的也放進存檔。
  await page.reload();
  await ready();
  assert.deepEqual((await page.evaluate(() => Object.keys(lab.Ln().pets))).sort(), saved.sort());
  await page.evaluate(async ids => {
    const account = lab.Ln();
    for (const id of ids) account.pets[id] ??= { intimacy: 950, at: Date.now() };
    lab.ww(account);
    await lab.hero();
    await lab.os("pets-test");
  }, PETS.map(p => p.id));
  await page.waitForFunction(() => lab.plaza()?.player);
  await page.locator("#lobby-char").click();
  await page.locator('#charpanel [data-tab="pets"]').click();
  for (const { id, name } of PETS) {
    await page.locator(`#cp-pets [data-pet="${id}"]`).click();
    await page.locator("#cp-pet-detail [data-pet-use]").click();
    const state = await page.evaluate(async id => {
      const images = [...document.querySelectorAll(`#cp-pet-detail .pet-portrait img, #cp-pets [data-pet="${id}"] img`)];
      const loaded = await Promise.all(images.map(async image => {
        for (let i = 0; i < 60 && !(image.naturalWidth > 1); i++) await new Promise(r => setTimeout(r, 50));
        return image.naturalWidth > 1;
      }));
      return { pet: lab.st("pets-test").pet, images: loaded, tinted: lab.re.sheetInfo(id + "_pet").action("idle").dirs[0][0].frame.tint > 0, text: document.querySelector("#cp-pet-detail").innerText };
    }, id);
    assert.equal(state.pet, id);
    assert.deepEqual(state.images, [true, true], id);
    if (PETS.find(p => p.id === id).tint) assert.ok(state.tinted, "頭像要染色：" + id);
    assert.ok(state.text.includes(name) && !/undefined|NaN|\[object/.test(state.text), state.text);
  }
  await shot("panel");
  await page.locator("#cp-back").click();

  // 5. 跟隨：廣場與戰鬥各走一段，圖有載入、會走路、會跟上。
  const follow = async where => page.evaluate(async ([where, ids]) => {
    const scene = where === "plaza" ? lab.plaza() : lab.world(), bad = [];
    for (const id of ids) {
      if (where === "plaza") scene.setPet(id);
      else { scene.pet.destroy(); scene.pet = new lab.M1(id, scene.player.x, scene.player.y); scene.entityLayer.addChild(scene.pet.view); }
      const pet = scene.pet, sheet = lab.re.sheetInfo(lab.Wo(id)), from = [pet.x, pet.y];
      await lab.re.loadSheets([lab.Wo(id)]);
      let walked = false;
      for (let i = 0; i < 30; i++) { pet.update(.05, from[0] + 30 + i * 12, from[1], null); walked ||= pet.sprite.actionName === "walk"; }
      const size = pet.sprite.height;
      if (!sheet.loaded || !walked || pet.x - from[0] < 200 || !(size > 15 && size < 130) || pet.sprite.texture.source.width < 32) bad.push([id, sheet.loaded, walked, pet.x - from[0], size]);
    }
    return bad;
  }, [where, PETS.map(p => p.id)]);
  assert.deepEqual(await follow("plaza"), []);
  // 一次把全部排開，用眼睛確認沒有破圖。
  const parade = () => page.evaluate(ids => {
    const scene = lab.plaza(), { x, y } = scene.player;
    window.parade = ids.map((id, i) => {
      const pet = new lab.M1(id, 0, 0);
      pet.view.position.set(x - 330 + i % 8 * 94, y - 170 + Math.floor(i / 8) * 95);
      scene.entityLayer.addChild(pet.view);
      return pet;
    });
  }, PETS.map(p => p.id));
  await parade();
  await page.waitForTimeout(1200);
  await shot("plaza");
  await page.evaluate(() => { for (const pet of parade) { pet.view.parent.removeChild(pet.view); pet.destroy(); } });

  await page.evaluate(async () => { const hero = lab.st("pets-test"); hero.pet = "golem"; lab.io(hero); await lab.Zi(hero, undefined, { ...lab.An, bank: 1 }, "prontera"); });
  await page.waitForFunction(() => lab.world()?.pet);
  const bonus = await page.evaluate(() => { const w = lab.world(); w.god = true; return { id: w.pet.sprite.sheet.id, armor: w.stats.armor }; });
  assert.equal(bonus.id, "golem_pet");
  assert.deepEqual(await follow("battle"), []);
  await page.evaluate(() => { const w = lab.world(); w.pet.x = w.player.x - 40; w.pet.y = w.player.y; });
  await shot("battle");
  await page.evaluate(() => lab.world().events.onGameOver(true));
  console.log(`ok  ${PETS.length} 隻寵物都能裝備，廣場與戰鬥中會跟隨`);

  // 6. 首領 200 殺與高塔頭飾。
  await page.reload();
  await ready();
  assert.equal(await page.evaluate(() => lab.st("pets-test").pet), "golem");
  const hats = HUNTS.filter(h => h.hat);
  const wear = await page.evaluate(async hunts => {
    for (const h of hunts) lab.Xe[h.monster] ??= { ...lab.Xe.isis, id: h.monster, name: h.id, sprite: "isis" };
    lab.refresh();
    const log = lab.wa();
    for (const h of hunts) log.kills[h.monster] = 200;
    lab.ad(log);
    lab.oC();
    const tower = [54, 55, 60, 65].map(floor => lab.$q(floor));
    const owned = lab.Jv(), bad = [];
    for (const id of [...hunts.map(h => h.hat), 49001, 49002, 49003]) {
      if (!owned.has(id) || !lab.VP("pets-test", lab._a[id].slot, id) || lab.og("pets-test")[lab._a[id].slot] !== id) bad.push(id);
    }
    lab.VP("pets-test", "head_mid", 5090); lab.VP("pets-test", "head_low", 49003); lab.VP("pets-test", "head_top", 2256);
    await lab.os("pets-test");
    return { bad, tower, done: lab.Ga.filter(a => a.reward && hunts.some(h => h.hat === a.reward)).every(a => a.progress(lab.wa()) >= a.goal) };
  }, hats);
  assert.deepEqual(wear.bad, []);
  assert.ok(!wear.tower[0] && wear.tower.slice(1).join() === "49001,49002,49003" && wear.done, JSON.stringify(wear));
  await page.waitForFunction(() => lab.plaza()?.pet);
  await page.locator("#lobby-char").click();
  await page.locator('#charpanel [data-tab="cos"]').click();
  await page.waitForTimeout(800);
  await shot("cosmetics");
  await page.reload();
  await ready();
  assert.deepEqual(await page.evaluate(() => { const look = lab.og("pets-test"); return [look.head_top, look.head_mid, look.head_low, lab.st("pets-test").pet]; }), [2256, 5090, 49003, "golem"]);
  assert.deepEqual(errors, []);
  console.log("PASS");
} catch (error) {
  console.error(errors.join("\n").slice(0, 3000));
  throw error;
} finally {
  await browser?.close();
  server.kill();
}
