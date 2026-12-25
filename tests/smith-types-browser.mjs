// 真瀏覽器（手機）：鐵匠的「武器」可以再依類型篩選，只列出身上有的類型；防具照舊依部位。
import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { openLab } from "./helpers/jobs-lab.mjs";

const main = await readFile(new URL("../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8");
const hook = `;window.smithTest = { seed() {
    const hero = {...OI("swordsman"), id:"smith", name:"Smith", job:"swordsman", level:99, starterGiven:true, slot:0, look:{gender:"m",hair:1,hairColor:0,cloth:0}, record:II(), createdAt:Date.now(), equipped:{}};
    sd([hero]);
    const seen = {}, inventory = [];
    for (const g of Object.values(Ae)) if (!g.starter && !Du(g.id) && (g.slot === "weapon" || g.slot === "armor" || g.slot === "shoes")) {
      const key = g.wtype ?? g.slot; if ((seen[key] = (seen[key] ?? 0) + 1) > 2) continue;
      inventory.push({...Lh(g.id, 0), uid:"u" + g.id, quality:2, tier:3, ilvl:30, affixes:[]});
    }
    Yo({...Pt(), kafra:1e6, inventory}); Gt.hide(); WU("smith", () => {});
    return Object.fromEntries(inventory.map(i => [i.uid, Ae[i.itemId].wtype ?? Ae[i.itemId].slot]));
  }, keep(uids) { Yo({...Pt(), inventory:Pt().inventory.filter(i => uids.includes(i.uid))}); WU("smith", () => {}); } };`;
const lab = await openLab({ viewport: { width: 390, height: 844 } });
try {
  const page = await lab.person("smith");
  await page.route("**/build/main-B5fPZH1M.js", r => r.fulfill({ contentType: "text/javascript", body: `${main}\n${hook}\n` }));
  await page.reload();
  await page.waitForFunction(() => window.smithTest && !document.querySelector("#sp-play")?.disabled, null, { timeout: 90000 });
  await page.evaluate(() => document.getElementById("splash").classList.add("hidden"));
  const kinds = await page.evaluate(() => smithTest.seed());
  const listed = () => page.locator("#smith-list .cand").evaluateAll(rows => rows.map(r => r.dataset.uid));
  const types = [...new Set(Object.values(kinds))].filter(k => !["armor", "shoes"].includes(k));
  assert.ok(types.length > 10);
  assert.ok(await page.locator("#smith-parts").isHidden());
  await page.click('#smith-filters [data-f="weapon"]');
  assert.deepEqual((await page.locator("#smith-parts [data-part]").evaluateAll(b => b.map(x => x.dataset.part))).sort(), ["", ...types].sort());
  await lab.shot(page, "smith-types-all");
  for (const type of types) {
    await page.click(`#smith-parts [data-part="${type}"]`);
    assert.deepEqual((await listed()).sort(), Object.keys(kinds).filter(u => kinds[u] === type).sort(), type);
  }
  // 換類型時，不在新類型裡的選取會取消。
  await page.click(`#smith-parts [data-part="${types[0]}"]`);
  await page.locator("#smith-list .cand").first().click();
  await lab.shot(page, "smith-types");
  await page.click(`#smith-parts [data-part="${types[1]}"]`);
  assert.equal(await page.locator("#smith-list .cand.sel").count(), 0);
  await page.click('#smith-filters [data-f="armor"]');
  assert.equal((await listed()).length, 4);
  await page.click('#smith-parts [data-part="shoes"]');
  assert.equal((await listed()).length, 2);
  await page.click('#smith-filters [data-f="all"]');
  assert.equal((await listed()).length, Object.keys(kinds).length);
  assert.ok(await page.locator("#smith-parts").isHidden());
  console.log("smith types browser: ok", types.length);
} finally { await lab.close(); }
