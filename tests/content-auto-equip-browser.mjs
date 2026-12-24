// 真瀏覽器（電腦與手機尺寸）：裝備頁的「一鍵裝備」穿上最好的裝備與卡片，不動別人的東西，重新整理後仍在。
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";

await Promise.all(Object.entries({ desktop: { width: 1180, height: 800 }, phone: { width: 390, height: 844 } }).map(async ([size, viewport]) => {
  const lab = await openLab({ viewport });
  try {
    const page = await lab.person(size);
    page.setDefaultTimeout(15000);
    const theirs = await page.evaluate(async () => {
      const { gear } = jobsLab, base = jobsLab.hero("rune_knight");
      // 背包與卡冊是全部角色共用的，先建好兩個角色再放東西進去。
      jobsLab.save(base);
      jobsLab.save({ ...jobsLab.hero("rune_knight"), id: "jobs-lab-2", slot: 1, name: "Other" });
      const c = jobsLab.read(), ids = Object.keys(gear.items).filter(id => gear.usable(c, gear.items[id]));
      // 每個部位放幾件（飾品要兩件以上），每種卡片一張。
      for (const slot of new Set(ids.map(id => gear.items[id].slot))) ids.filter(id => gear.items[id].slot === slot).slice(-4)
        .forEach((id, i) => c.inventory.push({ ...gear.make(id, 3), uid: `lab-${slot}-${i}` }));
      // 拿著分數最低的單手武器，比它好的有不同類型的。
      const alone = uid => gear.score({ ...c, equipped: { weapon: uid } });
      c.equipped = { weapon: c.inventory.filter(i => gear.items[i.itemId].slot === "weapon" && !gear.twoHanded(gear.items[i.itemId])).map(i => i.uid).sort((a, b) => alone(a) - alone(b))[0] };
      for (const card of Object.keys(gear.cards)) c.cards[card] = 1;
      jobsLab.save(c);
      // 第二個角色穿著分數最高的盔甲。
      const other = jobsLab.all().find(c => c.id === "jobs-lab-2");
      const score = uid => gear.score({ ...other, equipped: { armor: uid } });
      const armor = other.inventory.filter(i => gear.items[i.itemId].slot === "armor").map(i => i.uid).sort((a, b) => score(b) - score(a))[0];
      other.equipped = { armor };
      jobsLab.save(other);
      await jobsLab.enter(jobsLab.read());
      return armor;
    });
    const state = () => page.evaluate(() => {
      const c = jobsLab.read(), { gear } = jobsLab, total = {};
      for (const [id, n] of Object.entries(c.cards)) total[id] = n;
      for (const i of c.inventory) for (const id of i.cards) if (id) total[id] = (total[id] ?? 0) + 1;
      const worn = Object.entries(c.equipped).map(([slot, uid]) => { const i = c.inventory.find(i => i.uid === uid); return { slot, uid, wtype: gear.items[i.itemId].wtype, sockets: i.cards.length, cards: i.cards.filter(Boolean).length, bad: i.cards.some(id => id && gear.cards[id].compound !== gear.cardType(gear.items[i.itemId].slot)) }; });
      return { score: gear.score(c), total, worn, count: c.inventory.length, other: jobsLab.all().find(c => c.id === "jobs-lab-2").equipped };
    });
    const openEquip = async () => {
      await page.waitForFunction(() => jobsLab.plaza() && document.querySelector("#loading").classList.contains("hidden"));
      await page.evaluate(() => jobsLab.openCharacter());
      await page.locator('#charpanel [data-tab="equip"]').click();
      await page.locator("#cp-auto-equip").waitFor();
    };
    await openEquip();
    const before = await state();
    await lab.shot(page, `auto-equip-${size}-1-before`);
    await page.click("#cp-auto-equip");
    const confirm = page.locator("#npc-options button.primary");
    await confirm.waitFor();
    await page.waitForTimeout(400);
    await lab.shot(page, `auto-equip-${size}-2-confirm`);
    assert.deepEqual(await state(), before, "nothing changes before confirming");
    await confirm.click();
    await page.waitForFunction(score => jobsLab.gear.score(jobsLab.read()) > score, before.score);
    const after = await state();
    await page.waitForTimeout(400);
    await lab.shot(page, `auto-equip-${size}-3-after`);
    assert.deepEqual(after.total, before.total, "no card is created or lost");
    assert.equal(after.count, before.count);
    assert.deepEqual(after.other, { armor: theirs });
    assert.ok(!after.worn.some(i => i.uid === theirs || i.bad), JSON.stringify(after.worn));
    assert.ok(after.worn.some(i => i.cards), "cards were inserted");
    assert.equal(new Set(after.worn.map(i => i.uid)).size, after.worn.length);
    const type = s => s.worn.find(i => i.slot === "weapon")?.wtype;
    assert.ok(type(before));
    assert.equal(type(after), type(before));
    // 再按一次：已經是最好的，不再出現確認。
    await page.click("#cp-auto-equip");
    await page.getByText("目前已經是最好的裝備和卡片").waitFor();
    assert.deepEqual(await state(), after);
    // 按鈕沒有蓋到其他東西，也沒有超出畫面。
    const box = await page.locator("#cp-auto-equip").boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= viewport.width && box.y + box.height <= viewport.height, JSON.stringify(box));
    await page.reload();
    await page.waitForFunction(() => window.jobsLab && !document.querySelector("#sp-play")?.disabled, null, { timeout: 120000 });
    assert.deepEqual(await state(), after, "still there after a reload");
    assert.deepEqual(lab.errors, []);
    console.log(size, "PASS", before.score, "→", after.score, JSON.stringify(after.worn.map(i => `${i.slot}:${i.cards}/${i.sockets}`)));
  } catch (error) { if (lab.pages[0]) await lab.shot(lab.pages[0], `auto-equip-${size}-failed`); throw error; } finally { await lab.close(); }
}));
