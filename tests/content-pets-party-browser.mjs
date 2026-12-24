// 兩個瀏覽器用房號連線：隊友看得到新寵物，廣場與戰鬥都會載入同一張圖。
import { strict as assert } from "node:assert";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { startRelay } from "./fixtures/nostr-relay.mjs";

const out = new URL("../test-results/", import.meta.url);
await mkdir(out, { recursive: true });
const server = spawn(process.env.PYTHON ?? "python3", ["serve_local.py", "--no-browser", "--port", "0"], {
  cwd: new URL("../", import.meta.url), stdio: ["ignore", "pipe", "ignore"],
});
const relay = await startRelay(), browsers = [], errors = [];
try {
  const [line] = await once(server.stdout, "data", { signal: AbortSignal.timeout(15000) });
  const url = line.toString().match(/http:\/\/127\.0\.0\.1:\d+\//)[0];
  const main = await readFile(new URL("../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8");
  async function person(name) {
    const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"], executablePath: process.env.CHROME_PATH });
    browsers.push(browser);
    const context = await browser.newContext({ serviceWorkers: "block", locale: "zh-TW", bypassCSP: true, viewport: { width: 960, height: 640 } });
    const page = await context.newPage();
    page.setDefaultTimeout(60000);
    page.on("pageerror", e => errors.push(name + ": " + e.stack));
    await page.route("https://**", r => r.abort());
    await page.route("**/extensions/mesh/config.js", r => r.fulfill({ contentType: "text/javascript",
      body: `export default { appId: "pets-test", relays: ["${relay.url}"], turn: [] };` }));
    await page.route("**/build/main-B5fPZH1M.js", r => r.fulfill({ contentType: "text/javascript", body: main + `
      Be.fpsCap=true;Be.fpsLimit=15;
      window.testGame={plaza:()=>ce,world:()=>W,captain:()=>OV('mod-test'),re,async enter(name,pet){
        Gt.hide(); ww({pets:{[pet]:{intimacy:950,at:1}}});
        io({...OI('swordsman'),id:'mod-test',slot:0,name,job:'swordsman',look:{gender:'m',hair:1,hairColor:0,cloth:0},record:II(),createdAt:Date.now(),level:1,jobLevel:1,pet});
        await os('mod-test');}};` }));
    await page.goto(url);
    await page.waitForFunction(() => window.testGame && !document.querySelector("#sp-play")?.disabled);
    await page.click("#sp-mesh");
    await page.locator("#mesh-form").waitFor();
    return page;
  }
  const people = await Promise.all(["Alice", "Bobby"].map(person)), pets = ["golem", "medusa"];
  const all = fn => Promise.all(people.map(fn));
  await people[0].click("#mesh-new");
  await people[0].locator("#mesh-room").waitFor();
  await people[1].fill("#mesh-code", await people[0].innerText("#mesh-shown"));
  await people[1].click("#mesh-join");
  await all(p => p.waitForFunction(() => document.querySelector("#mesh-status").textContent.includes("房間 2/8")));
  await all(async (p, i) => { await p.click("#mesh-done"); await p.evaluate(([n, pet]) => testGame.enter(n, pet), [["Alice", "Bobby"][i], pets[i]]); });
  const drawn = (scene, pet) => `(() => { const s = testGame.${scene}(), list = [...(${scene === "plaza" ? "s?.others" : "s?.coop?.mates"} ?? new Map()).values()];
    return list.some(o => (o.pet ?? o.view?.pet ?? o.avatar?.pet)?.sprite?.sheet.id === "${pet}_pet" && testGame.re.sheetInfo("${pet}_pet").loaded); })()`;
  await all((p, i) => p.waitForFunction(drawn("plaza", pets[1 - i])));
  await people[0].screenshot({ path: fileURLToPath(new URL("content-pets-party-plaza.png", out)) });
  console.log("ok  廣場上看得到對方的新寵物");

  await people[0].evaluate(() => { const l = testGame.plaza(), id = [...l.others.keys()][0]; l.openMenu({ id, name: "Bobby" }, { x: 400, y: 320 }); });
  await people[0].locator(".player-menu button").filter({ hasText: /邀請組隊|邀請加入隊伍/ }).click();
  await people[1].waitForFunction(() => testGame.plaza().partyAsk);
  await people[1].locator("#npc-options button.primary").click();
  await all(p => p.waitForFunction(() => testGame.plaza().partyMembers().length === 2));
  await people[0].evaluate(() => testGame.captain());
  await people[0].click('.stg-card[data-i="0"]');
  await people[0].click("#stg-go");
  await people[0].locator("#npc-options button.primary").click();
  await people[1].waitForFunction(() => testGame.plaza().tripAsk);
  await people[1].locator("#npc-options button.primary").click();
  await all(p => p.waitForFunction(() => testGame.world()?.coop?.started && testGame.world().coop.mates.size === 1, null, { timeout: 90000 }));
  await all((p, i) => p.waitForFunction(drawn("world", pets[1 - i])));
  assert.deepEqual(await all(p => p.evaluate(() => testGame.world().pet.sprite.sheet.id)), pets.map(id => id + "_pet"));
  await people[0].screenshot({ path: fileURLToPath(new URL("content-pets-party-battle.png", out)) });
  assert.deepEqual(errors, []);
  console.log("ok  戰鬥中也看得到\nPASS");
} catch (error) {
  console.error(errors.join("\n").slice(0, 3000));
  throw error;
} finally {
  await Promise.all(browsers.map(b => b.close().catch(() => {})));
  await relay.close?.();
  server.kill();
}
