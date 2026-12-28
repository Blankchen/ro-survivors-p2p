// 套裝總覽（電腦與手機）：從裝備頁打開，換裝後件數與效果跟著變，缺的看得到去哪裡打。
import { strict as assert } from "node:assert";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { openStageLab } from "./helpers/stage-lab.mjs";

const hook = `Object.assign(window.lab, { Pt, Yo, Lh, X5, K5, LG, contentReady, setSource, mobDropRates, We, sets: async () => { const at = path => import(new URL("../extensions/content/data/" + path, import.meta.url));
  return (await at("sets-rules.js")).SETS; } });`;
const out = new URL("../test-results/", import.meta.url);
await mkdir(out, { recursive: true });
const IFRIT = [5420, 5421, 2344, 2554, 2683];
for (const [size, options] of Object.entries({ desktop: {}, phone: { viewport: { width: 390, height: 844 }, mobile: true } })) {
  const lab = await openStageLab({ hook, ...options }), { page } = lab;
  const shot = label => page.screenshot({ path: fileURLToPath(new URL(`set-overview-${size}-${label}.png`, out)) });
  try {
    await page.evaluate(async ids => {
      await lab.contentReady();
      const hero = lab.hero("sets");
      hero.inventory = []; hero.equipped = {};
      const add = (id, cards = []) => hero.inventory.push({ ...lab.Lh(id, 4), uid: "u" + id, itemId: id, quality: 4, tier: 8, ilvl: 90, affixes: [], cards });
      ids.slice(0, 4).forEach(id => add(id));
      hero.cards = { 4347: 1 };
      lab.io(hero);
      const saved = lab.st("sets");
      lab.X5(saved, "u" + ids[0]); lab.io(saved);
      window.openPanel = () => { lab.hide(); lab.LG("sets", { onBack() {}, backLabel: "back" }); };
      openPanel();
    }, IFRIT);
    const button = page.locator("#cp-sets"), box = page.locator("#set-overview"), set = page.locator('[data-so-set="gear_ifrit"]');
    await button.waitFor();
    assert.equal(await button.innerText(), "套裝");
    await button.scrollIntoViewIfNeeded(); await shot("equip-page");
    await button.click(); await box.waitFor();
    assert.match(await set.locator("summary").innerText(), /炎魔套裝[\s\S]*1\/5[\s\S]*背包湊得到 4/);
    assert.equal(await set.locator(".on").count(), 0);
    await set.locator("summary").click();
    assert.equal(await set.locator(".so-item.worn").count(), 1);
    assert.equal(await set.locator(".so-item.bag").count(), 3);
    assert.match(await set.locator('.so-item.missing[data-so-item="2683"]').innerText(), /[\s\S]*(\d%|目前沒有關卡會掉)[\s\S]*還沒有/);
    await page.waitForTimeout(300); await shot("one-piece");
    for (const selector of ["#so-close", "[data-so-tab=card]"]) { const b = await page.locator(selector).boundingBox(); assert.ok(b.x >= 0 && b.x + b.width <= page.viewportSize().width && b.y + b.height <= page.viewportSize().height, selector); }
    assert.ok(await page.locator("#so-body").evaluate(e => e.scrollWidth <= e.clientWidth), "視窗內不可左右捲動");
    // Esc 只關掉總覽，裝備頁還在。
    await page.keyboard.press("Escape");
    assert.ok(await box.evaluate(e => e.classList.contains("hidden")));
    assert.ok(await page.locator("#charpanel").evaluate(e => !e.classList.contains("hidden")));

    // 在裝備頁真的換上第二件。
    const worn = () => page.evaluate(() => Object.values(lab.st("sets").equipped).length);
    await page.locator('#charpanel [data-slot="armor"]').first().click();
    await page.locator('.cand[data-uid="u2344"] .cand-eq').click();
    await page.waitForFunction(() => Object.values(lab.st("sets").equipped).includes("u2344"));
    assert.equal(await worn(), 2);
    assert.equal(await button.innerText(), "套裝 1");
    await button.click();
    assert.match(await set.locator("summary").innerText(), /2\/5/);
    await set.locator("summary").click();
    assert.match(await set.locator(".on").innerText(), /^✓ 2 件/);
    assert.equal(await set.locator(".on").count(), 1);
    await page.waitForTimeout(300); await shot("two-pieces");

    // 卡片分頁：卡冊裡的算「背包有」，其他的寫出關卡、怪物與機率。
    await page.locator("[data-so-tab=card]").click();
    const bio = page.locator('[data-so-set="s1"]');
    await bio.locator("summary").click();
    assert.match(await bio.locator('[data-so-item="4347"]').innerText(), /背包有/);
    assert.match(await bio.locator('[data-so-item="4348"]').innerText(), / · .*\d%/);
    await bio.scrollIntoViewIfNeeded(); await page.waitForTimeout(300); await shot("cards");
    const total = await page.evaluate(async () => (await lab.sets()).filter(s => s.kind === "card").length);
    assert.equal(await page.locator("[data-so-set]").count(), total);
    await page.locator("#so-close").click();

    // 脫下後回到 1 件、沒有效果。
    await page.evaluate(() => { const c = lab.st("sets"); for (const slot in c.equipped) if (c.equipped[slot] === "u2344") delete c.equipped[slot]; lab.io(c); openPanel(); });
    assert.equal(await button.innerText(), "套裝");
    // 總覽列出的每個成員都有地方拿；wiki 的別名（沒有實物）不會出現。
    await button.click();
    const listed = [];
    for (const tab of ["gear", "card"]) {
      await page.locator(`[data-so-tab=${tab}]`).click();
      listed.push(...await page.locator("[data-so-item]").evaluateAll((all, tab) => all.map(el => [tab, Number(el.dataset.soItem)]), tab));
    }
    assert.ok(listed.length > 200, `${listed.length}`);
    for (const alias of [2331, 2317, 5162, 2315]) assert.ok(!listed.some(([, id]) => id === alias), `${alias}`);
    const where = await page.evaluate(list => list.map(([kind, id]) => [kind, id, lab.setSource(kind, id)]), listed);
    assert.deepEqual(where.filter(([, , text]) => !text || /undefined|NaN/.test(text)), []);
    assert.deepEqual(where.filter(([, , text]) => /目前沒有關卡/.test(text)), [], "每個成員都有地方打");
    await page.locator('[data-so-tab=card]').click();
    const ants = page.locator("[data-so-set]", { has: page.locator('[data-so-item="4043"]') }).first();
    await ants.locator("summary").click(); await ants.scrollIntoViewIfNeeded(); await page.waitForTimeout(300); await shot("ants");
    await page.locator("#so-close").click();

    // 顯示的機率和實際打倒一致：直接跑遊戲的擊殺結算。
    if (size === "desktop") {
      const rows = await page.evaluate(async () => {
        const rows = [], n = 20000;
        for (const [stage, ids] of [["c5_anthell", ["andre", "deniro", "ant_egg", "giearth", "maya_purple", "maya"]], ["bd1_phant_b", ["torturous_redeemer"]]]) {
          await lab.Zi(lab.st("sets"), undefined, { ...lab.An }, stage);
          const w = lab.world(); await w.world3d.whenReady(); w.state = "levelup";
          for (const name of ["countCardPity", "dropHellGear", "deathEffects", "dropGem", "dropMeat", "dropJewel", "addFx", "rareBossDown"]) w[name] = () => {};
          for (const wiki of ids) {
            const id = `${stage}_${wiki}`, def = lab.Xe[id], seen = new Map(), e = w.spawnEnemy(id, 1, 1, { x: w.player.x + 300, y: w.player.y });
            let got;
            w.dropPickup = (kind, x, y, value, ref) => { w.pickups.push({ kind }); if (kind === "card" || kind === "loot") got.add(ref); };
            e.elite = false;
            for (let i = 0; i < n; i++) { got = new Set(); e.netPaid = e.dead = e.killed = false; w.pickups.length = 0; w.killEnemy(e); for (const ref of got) seen.set(ref, (seen.get(ref) ?? 0) + 1); }
            const rates = lab.mobDropRates(id, lab.pt[stage]);
            for (const kind of ["gear", "cards"]) for (const [ref, p] of rates[kind]) rows.push({ id, kind, ref, p, real: (seen.get(ref) ?? 0) / n });
          }
        }
        return rows;
      });
      if (process.env.DEBUG_RATES) console.log(rows.map(r => `${r.id} ${r.kind} ${r.ref} ${r.p.toFixed(4)} ${r.real.toFixed(4)}`).join("\n"));
      for (const ref of [2577, 2675, 4198, 4680, 4013, 4087, 4043, 27360]) assert.ok(rows.some(row => row.ref === ref && row.real > 0), `${ref} 沒有掉過`);
      for (const row of rows) assert.ok(Math.abs(row.p - row.real) < 5 * Math.sqrt(row.p / 20000) + .001, JSON.stringify(row));
      console.log(rows.filter(row => [2577, 2675, 4198, 4680, 4013, 4087, 4043, 27360].includes(row.ref)).map(row => `${row.ref} ${(row.p * 100).toFixed(2)}%/${(row.real * 100).toFixed(2)}%`).join("、"));
    }
    assert.deepEqual(lab.errors, []);
    console.log(`PASS ${size}`);
  } catch (error) { await shot("failed").catch(() => {}); throw error; } finally { await lab.close(); }
}
