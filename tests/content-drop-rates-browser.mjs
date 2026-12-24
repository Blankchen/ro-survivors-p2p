// 掉落機率：選關圖示、怪物說明、圖鑑都看得到；數字和遊戲實際掉落（直接跑掉落程式）一致。
import { strict as assert } from "node:assert";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { openStageLab } from "./helpers/stage-lab.mjs";

const hook = `Object.assign(window.lab, { SG, mobDropRates, xn });`;
const out = new URL("../test-results/", import.meta.url);
await mkdir(out, { recursive: true });
for (const [name, options] of Object.entries({ desktop: {}, phone: { viewport: { width: 390, height: 844 }, mobile: true } })) {
  const lab = await openStageLab({ hook, ...options }), { page } = lab;
  const shot = label => page.screenshot({ path: fileURLToPath(new URL(`drop-rates-${name}-${label}.png`, out)) });
  try {
    if (name === "desktop") {
      // 每種怪打倒一萬五千隻，只跑掉裝的部分。
      const rows = await page.evaluate(async () => {
        const hero = lab.hero("rates");
        await lab.Zi(lab.st(hero.id), undefined, { ...lab.An }, "prontera");
        const w = lab.world(); await w.world3d.whenReady();
        const stage = lab.We.find(s => s.id === "prontera"), script = lab.pt.prontera, rows = [];
        const mobs = [stage.mvp.id, ...stage.minis.map(b => b.id), "baphomet", "osiris"];
        for (const id of new Set(mobs)) {
          const world = Object.create(w, { pickups: { value: [], writable: true }, mobLoot: { value: 0, writable: true } }), seen = new Map(), n = 15000;
          world.dropPickup = (kind, x, y, value, ref) => world.pickups.push({ kind, ref });
          const def = lab.Xe[id], e = { def, x: 0, y: 0 };
          for (let i = 0; i < n; i++) {
            world.pickups = [];
            world.dropEnemyGear(e, 0, 1, Math.max(1, def.lootRolls ?? 1)); world.dropExtraGear(e, 0, 1); world.guaranteeBossGear(e, 0, 0);
            for (const ref of new Set(world.pickups.map(p => p.ref))) seen.set(ref, (seen.get(ref) ?? 0) + 1);
          }
          for (const [gear, p] of lab.mobDropRates(id).gear) rows.push({ id, gear, p, real: (seen.get(gear) ?? 0) / n });
        }
        return rows;
      });
      assert.ok(rows.length > 8);
      for (const row of rows) assert.ok(Math.abs(row.p - row.real) < .02, JSON.stringify(row));
      console.log(`rates match real drops: ${rows.length} rows, worst ${Math.max(...rows.map(r => Math.abs(r.p - r.real))).toFixed(4)}`);
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForFunction(() => window.lab && document.querySelector("#sp-play")?.disabled === false);
      await page.evaluate(() => lab.hide());
    }
    // 每一關的首領掉落都有數字，且不超過 100%。
    const all = await page.evaluate(() => lab.We.filter(s => s.map && !s.storyOnly && !lab.pt[s.id].arena && !lab.pt[s.id].raidLevels).flatMap(s => [s.mvp.id, ...s.minis.map(b => b.id), ...s.monsters].map(id => {
      const { gear, cards } = lab.mobDropRates(id, lab.pt[s.id]);
      return { stage: s.id, id, bad: [...gear.values(), ...cards.values()].some(p => !(p > 0 && p <= 1 + 1e-9)), missing: (lab.qi[id] ?? []).length !== gear.size };
    })));
    assert.deepEqual(all.filter(row => row.bad || row.missing), []);
    await page.evaluate(() => lab.EG(lab.hero("menu", lab.We.map(s => s.mvp.id)), () => {}));
    await page.locator("#stg-list .stg-card", { hasText: "迷宮森林" }).evaluate(e => e.click());
    const tiles = page.locator("#stages .stg-loot");
    await tiles.first().scrollIntoViewIfNeeded();
    const labels = await tiles.allInnerTexts();
    assert.ok(labels.length && labels.every(text => /^[\d.]+%$/.test(text.trim())), JSON.stringify(labels));
    const clipped = await tiles.evaluateAll(list => list.filter(el => { const a = el.getBoundingClientRect(), b = el.querySelector(".drop-rate").getBoundingClientRect(); return b.bottom > a.bottom + .5 || b.right > a.right + .5 || b.left < a.left - .5; }).length);
    assert.equal(clipped, 0, "數字不能超出圖示");
    const point = async target => { if (name === "phone") await target.tap(); else await target.hover(); };
    await point(tiles.first());
    await page.locator(".drop-sources").first().waitFor();
    await page.waitForTimeout(300); await shot("loot");
    await point(page.locator("#stages .stg-boss.mvp"));
    await page.locator("#skill-tip .st-drops .drop-rate").first().waitFor();
    assert.match(await page.locator("#skill-tip").innerText(), /每打倒一隻的機率/);
    await page.waitForTimeout(300); await shot("boss");
    await page.evaluate(() => { document.querySelector("#stages").classList.add("hidden"); document.querySelector("#skill-tip").classList.add("hidden"); document.querySelector("#wiki-btn").click(); });
    await page.waitForSelector("#wk-search:enabled");
    for (const [section, where] of [["monsters", ".wk-drops"], ["equip", ".wk-gear"], ["cards", ".wk-gear"]]) {
      await page.locator(`#wk-nav [data-sec="${section}"]`).evaluate(e => e.click());
      await page.locator(`#wk-detail ${where} .drop-rate`).first().waitFor({ state: "attached" });
      if (section === "monsters") { await page.locator(`#wk-detail ${where} .drop-rate`).first().scrollIntoViewIfNeeded(); await page.waitForTimeout(400); await shot("wiki"); }
    }
    assert.deepEqual(lab.errors, []);
    console.log(`PASS ${name}`);
  } catch (error) { await shot("failed").catch(() => {}); throw error; } finally { await lab.close(); }
}
