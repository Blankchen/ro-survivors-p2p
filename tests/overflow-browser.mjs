// 真瀏覽器：滿出來的能力在戰鬥裡真的換成傷害，角色頁、本局素質、戰場卡、寶箱寫的數字和實際一樣，滿了沒用的不再出現。
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";
for (const [size, options] of [["pc", { viewport: { width: 1280, height: 720 } }], ["phone", { viewport: { width: 390, height: 844 }, mobile: true }]]) {
  const lab = await openLab({ ...options, patch: code => { const from = '["Crítico",ma(le.critChance),'; assert.equal(code.split(from).length, 2); return code.replace(from, '["Crítico",ma(window.testCrit?le.critChance=window.testCrit:le.critChance),'); } });
  try {
    const page = await lab.person("overflow"); page.setDefaultTimeout(20000);
    await page.evaluate(async () => { const c = jobsLab.hero("guillotine_cross", { third: 0 }); jobsLab.tree.switchTree(c, true); await jobsLab.enter(c); });
    await page.waitForFunction(() => jobsLab.plaza() && document.querySelector("#loading").classList.contains("hidden"));
    // 角色頁：沒溢出就不寫，溢出才多一行
    const chips = async crit => { await page.evaluate(crit => { window.testCrit = crit; jobsLab.openCharacter(); [...document.querySelectorAll('[data-tab="stats"]')].find(b => b.offsetParent).click(); }, crit); await page.locator("#cp-stats .stat-chip").first().waitFor(); return page.locator("#cp-stats").innerText(); };
    assert.doesNotMatch(await chips(0), /溢出/); assert.match(await chips(2.15), /215%\s*溢出 115% → 爆擊傷害 \+215%/); await page.locator("#cp-stats .stat-chip.over").first().scrollIntoViewIfNeeded(); await lab.shot(page, `overflow-${size}-character`);
    await page.evaluate(() => { window.testCrit = 0; }); await page.locator(".cp-foot button:visible", { hasText: "返回" }).first().click(); await page.locator("#cp-stats").waitFor({ state: "hidden" });
    await page.evaluate(() => jobsLab.launch("jobs-lab", "payon")); await page.locator("#loading").waitFor({ state: "hidden" });
    await page.waitForFunction(() => { const g = jobsLab.world(); if (g.state !== "playing" && g.hand?.level) g.choose(g.hand.level[0]); g.hp = g.stats.maxHp; return g.enemies.some(e => !e.dead && !e.def.boss); }, null, { polling: 200 });
    // 同一隻敵人、同一招，只改能力，量實際打出來的傷害。
    const hits = await page.evaluate(() => {
      const g = jobsLab.world(); g.state = "paused"; g.gainExp = () => {}; const base = g.stats, buffs = g.buffValue, w = g.weapons.find(w => w.type !== "buff" && w.type !== "orbit" && w.id !== g.basicAttack);
      const e = g.enemies.find(e => !e.dead && !e.def.boss); e.def = { ...e.def, armor: 0 };
      g.buffValue = () => 0;
      const once = (stats, hit = {}) => { g.time += 1; g.stats = { ...base, critChance: 0, critMult: 2, doubleChance: 0, pierceChance: 0, flatDmg: 0, ...stats, ext: { ...base.ext, style: undefined, ...stats.ext } }; e.hp = e.maxHp = 1e12; e.dead = false; const random = Math.random; Math.random = () => .5; try { g.damageEnemy(e, 1e6, { src: w.id, ...hit }); } finally { Math.random = random; } return 1e12 - e.hp; };
      const dealt = (stats, hit) => { let sum = 0; for (let i = 0; i < 400; i++) sum += once(stats, hit); return sum / 400; }; // 每一下有 ±10% 浮動，取平均
      const row = { none: dealt({}), full: dealt({ critChance: 1 }), over: dealt({ critChance: 2.15 }), same: dealt({ critChance: 1, critMult: 2 + 2.15 }), double: dealt({ doubleChance: 1.4 }), free: dealt({ ext: { style: { castFree: .9 } } }), final: dealt({ doubleChance: 1.4 }, { final: true }), finalNone: dealt({}, { final: true }) };
      g.stats = base; g.buffValue = buffs; g.state = "playing"; return row;
    });
    const near = (a, b, why) => assert.ok(Math.abs(a / b - 1) < .02, `${size} ${why} ${a} ${b}`);
    assert.ok(hits.full > hits.none * 1.5 && hits.over > hits.full * 1.8); near(hits.over, hits.same, "暴擊率 215% 等於暴擊傷害 +215%"); near(hits.double / hits.none, 1.4, "雙重施放 140%"); near(hits.free / hits.none, 1.3, "不用等冷卻 90%"); near(hits.final, hits.finalNone, "換算來的傷害不重複乘");
    // 能力滿了，寶箱不再給減傷與閃避的藥水
    const chest = await page.evaluate(() => { const g = jobsLab.world(), base = g.stats, seen = stats => { g.stats = { ...base, ...stats }; const ids = new Set(); for (let i = 0; i < 600; i++) for (const card of g.rollChest()) ids.add(card.item); return [ids.has("e_armor"), ids.has("e_dodge"), ids.has("e_crit")]; }; const out = [seen({ damageReduction: .1, flee: .1 }), seen({ damageReduction: .6, flee: .5 })]; g.stats = base; return out; });
    assert.deepEqual(chest, [[true, true, true], [false, false, true]]);
    // 本局素質寫出溢出
    await page.evaluate(() => { const g = jobsLab.world(); g.hurtPlayer = () => {}; g.gainExp = () => {}; g.recomputeStats = () => {}; g.stats = { ...g.stats, critChance: 2.15, doubleChance: 1.33, ext: { ...g.stats.ext, style: { ...g.stats.ext.style, castFree: .75 } } }; });
    // 開場異象與撿到的寶箱可能停下來選牌，都選掉，並擋住之後的寶箱
    await page.evaluate(() => { const g = jobsLab.world(); g.dropPickup = () => {}; g.pickups.length = 0; });
    for (let calm = 0, i = 0; calm < 4 && i < 80; i++) { const now = await page.evaluate(() => ({ s: jobsLab.world().state, t: jobsLab.world().time })); if (now.s === "playing" && now.t > 6) calm++; else { calm = 0; if (now.s !== "playing") await page.keyboard.press("1"); } await page.waitForTimeout(250); }
    if (size === "pc") await page.keyboard.press("c"); else await page.locator("#run-stats-btn").click();
    await page.locator("#run-stats .rs-over").waitFor(); const text = await page.locator("#run-stats .rs-over").innerText();
    for (const line of [/爆擊 2\d\d%（溢出 1\d\d% → 爆擊傷害 \+\d{3}%）/, /雙重詠唱 133%（溢出 33% → 傷害 \+33%）/, /不用等冷卻 75%（溢出 15% → 傷害 \+15%）/]) assert.match(text, line);
    const [note, body] = await Promise.all([page.locator("#run-stats .rs-over").boundingBox(), page.locator("#run-stats").boundingBox()]); assert.ok(note.y >= body.y && note.y + note.height <= body.y + body.height, "不用捲動就看得到");
    await lab.shot(page, `overflow-${size}-stats`);
    // 戰場卡直接寫實際效果
    await page.evaluate(() => { const g = jobsLab.world(); g.pendingLevelUps = 1; g.hand = null; const native = g.rollChoices; g.rollChoices = () => [{ id: "battle:style/crit", rank: 1, isNew: false, rarity: 0 }, { id: "battle:style/cast", rank: 3, isNew: false, rarity: 2 }]; g.openLevelUp(); g.rollChoices = native; });
    await page.locator("#picker:not(.hidden) .pk-card").first().waitFor(); await page.waitForTimeout(900); assert.match(await page.locator("#picker").innerText(), /暴擊率已滿，轉成暴擊傷害 \+\d+%/); assert.match(await page.locator("#picker").innerText(), /不用等冷卻已滿，轉成傷害 \+\d+%/); await lab.shot(page, `overflow-${size}-cards`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.deepEqual(lab.errors, []); console.log("PASS", size);
  } catch (error) { if (lab.pages[0]) await lab.shot(lab.pages[0], `overflow-${size}-failed`); throw error; } finally { await lab.close(); }
}
