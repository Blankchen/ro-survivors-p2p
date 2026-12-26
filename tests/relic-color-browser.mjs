// 聖物（詞條固定）和同品質但能洗詞條的神話，在背包、裝備欄與說明裡名稱與顏色都要分開。
import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { openLab } from "./helpers/jobs-lab.mjs";

const main = await readFile(new URL("../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8");
const hook = `;window.relicTest = {
  open() {
    const id = "relic", hero = {...OI("swordsman"), id, name:"Smith", job:"swordsman", level:99, starterGiven:true, slot:0, look:{gender:"m",hair:1,hairColor:0,cloth:0}, record:II(), createdAt:Date.now()};
    const piece = (uid, itemId, quality, affixes) => ({...Lh(itemId, 1), uid, quality, tier:6, ilvl:80, cards:[], affixes});
    const relic = n => { const l = legends.LEGENDS.find(l => l.itemId === n); return legends.legendAffixes(l, 6); };
    const random = (n, q) => Sh(q, 6, n, "swordsman");
    hero.equipped = {weapon:"worn"}; sd([hero]);
    Yo({...Pt(), cards:{}, inventory:[piece("worn", 1139, 5, relic(1139)), piece("relic", 2375, 5, relic(2375)), piece("myth", 2375, 5, random(2375, 5)),
      piece("relic2", 2621, 5, relic(2621)), piece("myth2", 2621, 5, random(2621, 5)),
      piece("legend", 2311, 4, random(2311, 4)), piece("epic", 2316, 3, random(2316, 3)), piece("rare", 2330, 2, random(2330, 2)), piece("good", 2314, 1, random(2314, 1))]});
    LG(id, {onBack:() => {}});
  },
  tip: uid => gl(Pt().inventory.find(i => i.uid === uid)),
};`;
const lab = await openLab();
try {
  const page = await lab.person("relic");
  await page.route("**/build/main-B5fPZH1M.js", r => r.fulfill({ contentType: "text/javascript", body: `${main}\n${hook}\n` }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.waitForFunction(() => window.relicTest && !document.querySelector("#sp-play")?.disabled, null, { timeout: 120000 });
  await page.evaluate(() => { document.getElementById("splash").classList.add("hidden"); window.relicTest.open(); });
  const cell = uid => page.locator(`#cp-inventory [data-uid="${uid}"]`), border = at => at.evaluate(e => getComputedStyle(e).borderTopColor);
  await page.locator('#charpanel [data-tab="inv"]').click();
  await cell("relic").waitFor();
  const teal = "rgb(11, 148, 138)", seen = {};
  for (const uid of ["relic", "relic2", "myth", "myth2", "legend", "epic", "rare", "good"]) seen[uid] = await border(cell(uid));
  assert.equal(seen.relic, teal);
  assert.equal(seen.relic2, teal);
  assert.equal(seen.myth, seen.myth2);
  assert.equal(new Set(Object.values(seen)).size, 6, JSON.stringify(seen));
  assert.equal(await page.locator(".equip-slot.is-relic").count(), 1);
  await cell("relic").scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  await lab.shot(page, "relic-bag");
  const look = async uid => { await cell(uid).click(); await page.waitForTimeout(300); await lab.shot(page, `relic-${uid}`);
    return page.evaluate(html => { const box = document.createElement("div"); box.innerHTML = html; document.body.append(box); const color = q => getComputedStyle(box.querySelector(q)).color;
      const result = { text: box.innerText, name: color(".tip-item b"), line: color(".bon-list li") }; box.remove(); return result; }, await page.evaluate(uid => window.relicTest.tip(uid), uid)); };
  const relic = await look("relic"), myth = await look("myth");
  assert.match(relic.text, /聖物 · Tier/);
  assert.match(myth.text, /神話 · Tier/);
  assert.equal(relic.name, teal);
  assert.notEqual(myth.name, relic.name);
  assert.notEqual(myth.line, relic.line);
  assert.deepEqual(lab.errors ?? [], []);
} finally { await lab.close(); }
