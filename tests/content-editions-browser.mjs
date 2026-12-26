// 併掉的關卡改成輪替：真瀏覽器裡換上每一批魔物，打到過關；存檔續玩、選關畫面與出沒地點也要對。
//   node tests/content-editions-browser.mjs [併掉的關卡 ID…]
import { strict as assert } from "node:assert";
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { freshPage, openStageLab, runStage } from "./helpers/stage-lab.mjs";
import { RETIRED } from "../ro-survivors-frontend-2026-12-02/extensions/content/stages/editions.js";

const out = new URL("../test-results/", import.meta.url), only = process.argv.slice(2), path = "extensions/content/stages/editions.js";
await mkdir(out, { recursive: true });
const source = await readFile(new URL("../ro-survivors-frontend-2026-12-02/" + path, import.meta.url), "utf8");
const forced = source.replace(/(export function pickEdition\([^\n]+\n)/, "$1  if (globalThis.forceEdition && !saved) return globalThis.forceEdition;\n");
assert.notEqual(forced, source);
const lab = await openStageLab({ modules: { [path]: forced } });
let failed = 0;
try {
  const { page, errors } = lab;
  for (const id of only.length ? only : Object.keys(RETIRED).filter(id => !RETIRED[id].same)) {
    const { into } = RETIRED[id], seen = errors.length, shot = name => page.screenshot({ path: fileURLToPath(new URL(`edition-${id}-${name}.png`, out)) });
    try {
      const r = await runStage(page, into, { edition: id, shot });
      assert.equal(r.edition, id);
      const own = await page.evaluate(([id, into]) => ({ guest: lab.pt[id].bosses.at(-1).id, host: lab.pt[into].bosses.at(-1).id, map: lab.pt[into].map, names: [id, into].map(k => lab.We.find(s => s.id === k).name),
        plain: [...new Set(lab.pt[into].waves.flatMap(w => w.pool))].filter(m => !lab.Xe[m].boss).map(m => lab.Xe[m].hp) }), [id, into]);
      assert.equal(r.map, own.map); assert.equal(own.names[0], own.names[1]);
      for (const [mob, m] of Object.entries(r.mobs.list)) assert.ok(m.spawned && m.loaded && !m.inWall && m.hp > 0, mob + " " + JSON.stringify(m));
      assert.ok(r.mobs.stuck.length <= r.mobs.alive * .03, "怪物卡在牆裡：" + r.mobs.stuck);
      for (const b of r.bosses) assert.ok(!b.errors.length && b.brain && !b.inWall && b.drops, JSON.stringify(b));
      assert.equal(r.bosses.at(-1).id, own.guest);
      assert.ok(r.after.defeated && r.after.cleared, "過關要記在 " + into);
      if (own.guest !== own.host) assert.ok(!r.after.mvps.includes(own.guest), "不能讓進度跳到後面");
      assert.ok(r.after.stages.includes(id));
      assert.deepEqual(errors.slice(seen), []);
      const list = Object.values(r.mobs.list), mean = a => Math.round(a.reduce((n, x) => n + x, 0) / a.length);
      console.log(`ok  ${id} → ${into}（${own.names[1]}）小怪平均血 ${mean(list.map(m => m.hp))}（原班底基礎 ${mean(own.plain)}） ${r.bosses.map(b => `${b.name} ${b.hp}`).join("、")}`);
    } catch (error) { failed++; console.error(`FAIL ${id}: ${error.stack}\n${errors.slice(seen).join("\n").slice(0, 2000)}`); await shot("fail"); }
  }
  // 進行中存檔：續玩還是同一批；劇情與每週挑戰固定原班底。
  await freshPage(page);
  const enter = (stage, save, diff = {}) => page.evaluate(async ({ stage, save, diff }) => { lab.hero("ed", lab.We.map(s => s.mvp.id)); await lab.Zi(lab.st("ed"), save, { ...lab.An, bank: 1, ...diff }, stage); const w = lab.world(); await w.world3d.whenReady(); w.god = true; return [w.script.edition ?? null, JSON.stringify(w.snapshot())]; }, { stage, save, diff });
  await page.evaluate(() => { globalThis.forceEdition = "c2_glast"; });
  const [first, save] = await enter("glast_heim");
  assert.equal(first, "c2_glast"); assert.equal(JSON.parse(save).edition, "c2_glast");
  await freshPage(page); await page.evaluate(() => { globalThis.forceEdition = "bd1_relic_f1"; });
  assert.equal((await enter("glast_heim", JSON.parse(save)))[0], "c2_glast");
  console.log("ok  存檔續玩是同一批魔物");
  // 併掉的關卡留下的舊存檔仍可續玩。
  await freshPage(page);
  const [, old] = await enter("c2_glast"); await freshPage(page);
  assert.equal((await enter("c2_glast", JSON.parse(old)))[0], null);
  console.log("ok  併掉關卡的舊存檔能續玩");
  // 選關畫面：不再列出併掉的關卡，古城列出會輪替的主王。
  await freshPage(page);
  const menu = await page.evaluate(() => { const h = lab.hero("menu", lab.We.map(s => s.mvp.id)); lab.EG(h, () => {}); return lab.stageMenu.map(s => s.id); });
  for (const id in RETIRED) assert.ok(!menu.includes(id), id);
  await page.locator("#stg-pages button").nth(1).click();
  const index = await page.evaluate(() => lab.We.findIndex(s => s.id === "glast_heim"));
  await page.locator(`.stg-card[data-i="${index}"]`).click();
  assert.match(await page.innerText("#stg-detail"), /隨機換成/);
  await page.locator("#stg-detail .stg-bosses").last().scrollIntoViewIfNeeded();
  await page.screenshot({ path: fileURLToPath(new URL("edition-menu.png", out)) });
  assert.deepEqual(errors, []);
  const king = await page.evaluate(() => ["goblin_king", "goblin_king_t"].map(id => lab.qi[id].map(row => row.id)));
  assert.ok(king[1].every(id => king[0].includes(id)), "王座的掉落要併進營地");
  console.log("ok  選關畫面，共 " + menu.length + " 關");
} finally { await lab.close(); }
assert.equal(failed, 0, failed + " 批沒過");
console.log("PASS");
