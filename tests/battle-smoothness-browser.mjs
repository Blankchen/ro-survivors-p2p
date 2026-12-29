// 戰鬥順暢度：冷卻與增益倒數只改既有文字節點（換節點會讓整個介面重算樣式）；
// 每張怪物圖有自己的佔位圖，載入、卸載、換關互不影響。
import { strict as assert } from "node:assert";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { openStageLab } from "./helpers/stage-lab.mjs";

const hook = `Object.assign(window.lab, { hud: () => yt, app: Es, leave: () => cl(), step: ms => { Es.ticker.maxFPS = 0; Es.ticker.update(Es.ticker.lastTime + ms); } });`;
const lab = await openStageLab({ hook, viewport: { width: 390, height: 844 }, mobile: true }), { page } = lab;
const out = new URL("../test-results/", import.meta.url);
await mkdir(out, { recursive: true });
const shot = name => page.screenshot({ path: fileURLToPath(new URL(`battle-smoothness-${name}.png`, out)) });
const start = stage => page.evaluate(async stage => {
  if (lab.world()) lab.leave();
  lab.app.ticker.stop();
  const hero = lab.st("smooth") ?? lab.hero("smooth");
  await lab.Zi(lab.st(hero.id), undefined, lab.An, stage);
  const w = lab.world(); await w.world3d.whenReady();
  w.god = true; w.hurtPlayer = () => {}; lab.hud().update();
}, stage);
try {
  // ── 佔位圖 ──
  const sheets = await page.evaluate(async () => {
    const idle = [...lab.re.sheets.values()].filter(s => s.url && !s.loaded), out = {};
    const source = s => s.frames[0].source, pending = s => source(s).label === "sheet-pending";
    out.waiting = idle.length;
    out.allPending = idle.every(s => s.frames.every(f => f.source === source(s)) && pending(s));
    // 寵物的圖是照怪物的圖複製出來的，和原本那張共用佔位圖；其他每張各用一個。
    const twins = idle.filter(s => s.url.endsWith("?pet")), own = idle.filter(s => !twins.includes(s));
    out.placeholders = [own.length, new Set(own.map(source)).size, new Set(idle.map(source)).size];
    const [a, b] = ["fx_emotion", own.find(s => s.id.startsWith("boss_") && !twins.some(t => t.url === s.url + "?pet")).id].map(id => lab.re.sheetInfo(id)), first = source(a), other = source(b);
    const listeners = s => s.listenerCount("resize");
    out.before = [listeners(first) === a.frames.length, listeners(other) === b.frames.length];
    await Promise.all([a.load(), b.load()]);
    const real = source(a), kept = source(b);
    out.loaded = [a.loaded, b.loaded, a.frames.every(f => f.source === real), real.width > 1, !pending(a), listeners(first), listeners(other)];
    a.unload();
    for (let i = 0; i < 50 && !real.destroyed; i++) await new Promise(r => setTimeout(r, 20)); // 材質快取非同步釋放
    // 卸載只處理自己的圖：佔位圖還在、別張圖不受影響。
    out.unloaded = [!a.loaded, a.frames.every(f => f.source === first), !first.destroyed, real.destroyed, b.loaded, !kept.destroyed, source(b) === kept];
    // 反覆載入卸載不會累積佔位圖或監聽器。
    for (let i = 0; i < 3; i++) { await a.load(); a.unload(); }
    out.again = [source(a) === first, listeners(first) === a.frames.length];
    await a.load();
    out.reloaded = [a.loaded, source(a) !== real, source(a).width > 1, !source(a).destroyed, listeners(first)];
    // 怪物與它的寵物：卸載其中一張，另一張照常。
    const pet = twins.find(t => own.some(s => t.url === s.url + "?pet")), base = own.find(s => pet.url === s.url + "?pet");
    await Promise.all([pet.load(), base.load()]);
    base.unload();
    out.twin = [pet.loaded, !source(pet).destroyed, source(pet).width > 1, pending(base)];
    await base.load(); pet.unload();
    out.twin.push(base.loaded, !source(base).destroyed, source(base).width > 1, pending(pet) && !source(pet).destroyed);
    return out;
  });
  assert.deepEqual(sheets.twin, Array(8).fill(true));
  assert.ok(sheets.waiting > 300 && sheets.allPending, JSON.stringify(sheets));
  assert.deepEqual(sheets.placeholders, Array(3).fill(sheets.placeholders[0]), "每張未載入的圖各用一個佔位圖");
  assert.deepEqual(sheets.before, [true, true]);
  assert.deepEqual(sheets.loaded, [true, true, true, true, true, 0, 0]);
  assert.deepEqual(sheets.unloaded, [true, true, true, true, true, true, true]);
  assert.deepEqual(sheets.again, [true, true]);
  assert.deepEqual(sheets.reloaded, [true, true, true, true, 0]);

  // ── 冷卻與增益文字 ──
  await start("prontera");
  const hud = await page.evaluate(() => {
    const w = lab.world(), view = lab.hud(), out = {};
    w.buffs.clear();
    if (!w.weapons.some(x => x.id === "magnum")) w.addWeapon("magnum");
    view.update();
    const entry = view.cdEls.find(k => k.w.id === "magnum"), weapon = entry.w, frac = weapon.cdFraction, usable = w.canUseRunWeapon;
    w.canUseRunWeapon = () => true;
    weapon.cdFraction = () => weapon.timer > 0 ? .5 : 0;
    const cooldown = left => { weapon.timer = left; view.update(); return entry.txt.textContent; };
    cooldown(9);
    let buffs = [];
    w.activeBuffs = () => buffs;
    const buff = (key, left, stacks = 1, charges = false) => ({ key, left, total: 10, stacks, charges, skill: "bash", color: 0xff8800, text: "" });
    const shown = () => [...document.querySelectorAll("#buffs .buff")].map(el => [el.dataset.buff, el.querySelector(".bt").textContent, el.querySelector(".bs").textContent, el.classList.contains("ending")]);
    const set = list => { buffs = list; view.update(); return shown(); };
    out.added = set([buff("a", 8.2), buff("b", 5, 3)]);
    // 倒數期間只能改文字內容，不能增刪節點；內容沒變就不寫。
    const watch = new MutationObserver(() => {}), roots = ["skillbar", "buffs"].map(id => document.getElementById(id));
    const seen = () => { const list = watch.takeRecords(); return [list.filter(r => r.type === "childList").length, list.filter(r => r.type === "characterData").length]; };
    for (const el of roots) watch.observe(el, { childList: true, characterData: true, subtree: true });
    cooldown(8.9); set([buff("a", 8.1), buff("b", 4.9, 3)]);
    out.same = seen();
    out.count = [cooldown(3.4), cooldown(2.2), cooldown(1), cooldown(.5), cooldown(0), entry.el.classList.contains("ready")];
    out.ticking = set([buff("a", 6.7), buff("b", 1.5, 4)]);
    out.changed = seen();
    out.back = [cooldown(7.1), entry.el.classList.contains("ready")];
    out.backWrites = seen();
    watch.disconnect();
    out.charges = set([buff("b", 3, 2, true)]);
    out.single = set([buff("b", 3, 1)]);
    out.another = set([buff("b", 2.5, 1), buff("c", 9)]);
    out.gone = set([]);
    // 留一個畫面給截圖：有冷卻也有增益。
    set([buff("a", 8.2), buff("b", 1.5, 3)]); cooldown(4.2);
    out.visible = [entry.txt, ...document.querySelectorAll("#buffs .bt")].map(el => el.getBoundingClientRect().width > 0);
    window.restoreHud = () => { delete w.activeBuffs; w.canUseRunWeapon = usable; weapon.cdFraction = frac; };
    return out;
  });
  assert.deepEqual(hud.added, [["a", "9", "", false], ["b", "5", "×3", false]]);
  assert.deepEqual(hud.same, [0, 0], "內容沒變就不寫入");
  assert.deepEqual(hud.count, ["4", "3", "1", "", "", true]);
  assert.deepEqual(hud.ticking, [["a", "7", "", false], ["b", "2", "×4", true]]);
  assert.equal(hud.changed[0], 0, "倒數不得增刪節點");
  assert.ok(hud.changed[1] >= 7, JSON.stringify(hud.changed));
  assert.deepEqual(hud.back, ["8", false]);
  assert.deepEqual(hud.backWrites, [0, 1]);
  assert.deepEqual(hud.charges, [["b", "", "×2", false]]);
  assert.deepEqual(hud.single, [["b", "3", "", false]]);
  assert.deepEqual(hud.another, [["b", "3", "", false], ["c", "9", "", false]]);
  assert.deepEqual(hud.gone, []);
  assert.deepEqual(hud.visible, [true, true, true]);
  await shot("hud");
  await page.evaluate(() => restoreHud());

  // ── 實際戰鬥：怪物圖載入、換關卸載、回來再載入 ──
  const mobs = ids => page.evaluate(async ids => {
    const w = lab.world(), p = w.player;
    ids.forEach((id, i) => { for (let n = 0; n < 4; n++) { const a = (i * 4 + n) * .8, e = w.spawnEnemy(id, 1, false, { x: p.x + Math.cos(a) * 130, y: p.y + Math.sin(a) * 130 }); e.hp = e.maxHp = 1e9; e.damage = 0; } });
    await lab.re.loadSheets(ids);
    w.state = "playing";
    for (let i = 0; i < 6; i++) { lab.step(40); await new Promise(r => setTimeout(r, 60)); }
    return ids.map(id => { const s = lab.re.sheetInfo(id), src = s.frames[0].source; return [s.loaded, src.width > 1, !src.destroyed]; });
  }, ids);
  const ok = [true, true, true], pool = ["poring", "lunatic", "fabre"];
  await start("prontera");
  assert.deepEqual(await mobs(pool), [ok, ok, ok]);
  await shot("first");
  const second = await page.evaluate(() => lab.We.find(s => s.id !== "prontera" && lab.stageMenu.includes(s) && !s.story).id);
  await start(second);
  const other = await page.evaluate(id => [...new Set(lab.pt[id].waves.flatMap(v => v.pool))].slice(0, 3), second);
  assert.ok((await mobs(other)).every(row => row.every(Boolean)), second);
  await shot("second");
  // 真的卸載過再回來。
  assert.deepEqual(await page.evaluate(ids => ids.map(id => { const s = lab.re.sheetInfo(id); s.unload(); return s.frames[0].source.label; }), pool.filter(id => !other.includes(id))),
    pool.filter(id => !other.includes(id)).map(() => "sheet-pending"));
  await start("prontera");
  assert.deepEqual(await mobs(pool), [ok, ok, ok]);
  await shot("return");
  assert.deepEqual(lab.errors, []);
  console.log("PASS battle-smoothness");
} catch (error) { await shot("failed").catch(() => {}); throw error; } finally { await lab.close(); }
