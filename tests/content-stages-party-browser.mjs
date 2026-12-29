// 兩個瀏覽器用房號連線，一起打一張新關卡：怪物、色調、客串與頭目、招式同步、過關與解鎖。
//   node tests/content-stages-party-browser.mjs [關卡ID]
import { strict as assert } from "node:assert";
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { startRelay } from "./fixtures/nostr-relay.mjs";
import { LAB_HOOK, serve } from "./helpers/stage-lab.mjs";

const stageId = process.argv[2] ?? "c2_nif", out = new URL("../test-results/", import.meta.url);
await mkdir(out, { recursive: true });
const server = await serve(), relay = await startRelay(), browsers = [], errors = [];
const begun = Date.now(), say = text => console.log(`[${((Date.now() - begun) / 1000).toFixed(1)}s] ${text}`);
const both = fn => Promise.all(people.map(fn));
let people = [];
try {
  const main = await readFile(new URL("../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8");
  async function person(name) {
    const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"], executablePath: process.env.CHROME_PATH });
    browsers.push(browser);
    const context = await browser.newContext({ serviceWorkers: "block", locale: "zh-TW", bypassCSP: true, viewport: { width: 960, height: 640 } });
    const page = await context.newPage();
    page.name = name;
    page.setDefaultTimeout(60000);
    page.on("pageerror", e => errors.push(`${name}: ${e.stack}`));
    page.on("console", m => { if (m.type() === "error" && /\[stages\]|\[extensions\]/.test(m.text())) errors.push(m.text()); });
    await page.route(/^https:/, r => r.abort());
    await page.route("**/extensions/mesh/config.js", r => r.fulfill({ contentType: "text/javascript", body: `export default { appId: "stage-test", relays: ["${relay.url}"], turn: [] };` }));
    await page.route("**/build/main-B5fPZH1M.js", r => r.fulfill({ contentType: "text/javascript", body: main + LAB_HOOK + "Be.fpsCap=true;Be.fpsLimit=15;lab.captain=()=>OV('lab');lab.town=()=>os('lab');" }));
    await page.goto(server.url);
    await page.waitForFunction(() => window.lab && !document.querySelector("#sp-play")?.disabled);
    await page.click("#sp-mesh");
    await page.locator("#mesh-form").waitFor();
    return page;
  }
  people = await Promise.all(["Alice", "Bobby"].map(person));
  await people[0].click("#mesh-new");
  await people[0].locator("#mesh-room").waitFor();
  await people[1].fill("#mesh-code", await people[0].innerText("#mesh-shown"));
  await people[1].click("#mesh-join");
  await both(p => p.waitForFunction(() => document.querySelector("#mesh-status").textContent.includes("房間 2/8")));
  const hosting = await both(p => p.evaluate(() => document.querySelector("#mesh-status").textContent.includes("由你的瀏覽器")));
  const host = people[hosting.indexOf(true)], guest = people[hosting.indexOf(false)];
  for (const p of people) {
    await p.click("#mesh-done");
    await p.evaluate(async ({ name, stageId }) => {
      const stage = lab.We.find(s => s.id === stageId), need = lab.stagePrerequisite(stage);
      lab.hide(); lab.hl = null;
      lab.hero("lab", [need.mvp.id], { name });
      stage.gsMin = 0; // 只測連線；裝備門檻由 content-stages-browser 檢查
      await lab.town();
    }, { name: p.name, stageId });
  }
  await both(p => p.waitForFunction(() => lab.plaza()?.others.size === 1));
  await host.evaluate(n => { const l = lab.plaza(), [id] = [...l.others][0]; l.openMenu({ id, name: n }, { x: 400, y: 320 }); }, guest.name);
  await host.locator(".player-menu button").filter({ hasText: /邀請組隊|邀請加入隊伍/ }).click();
  await guest.waitForFunction(() => lab.plaza().partyAsk);
  await guest.locator("#npc-options button.primary").click();
  await both(p => p.waitForFunction(() => lab.plaza().partyMembers().length === 2));
  say("兩人用房號連線並組隊");
  await host.evaluate(() => lab.captain());
  const index = await host.evaluate(id => lab.We.findIndex(s => s.id === id), stageId);
  await host.locator(`.stg-card[data-i="${index}"]`).waitFor({ state: "attached" });
  await host.evaluate(i => document.querySelector(`.stg-card[data-i="${i}"]`).click(), index);
  await host.click("#stg-go");
  await host.locator("#npc-options button.primary").click();
  await guest.waitForFunction(() => lab.plaza().tripAsk);
  await guest.locator("#npc-options button.primary").click();
  await both(p => p.waitForFunction(() => lab.world()?.coop?.started && lab.world().coop.mates.size === 1, null, { timeout: 90000 }));
  await both(p => p.waitForFunction(() => lab.world().enemies.length > 3));
  await both(p => p.evaluate(() => { const w = lab.world(); w.god = true; lab.casts = []; for (const [id, list] of Object.entries(lab.Ec)) for (const s of list) { if (s.logged) continue; s.logged = true; const run = s.run; s.run = (g, b, c) => { lab.casts.push(b.def.id + "/" + s.name); return run(g, b, c); }; } }));
  const view = p => p.evaluate(() => { const w = lab.world(); return { stage: w.stageId, map: w.map.name, mood: !!w.gloom, kinds: [...new Set(w.enemies.map(e => e.def.id))], host: w.coop.isHost }; });
  const [a, b] = await Promise.all([view(host), view(guest)]);
  assert.equal(a.stage, stageId); assert.equal(b.stage, stageId); assert.equal(a.mood, b.mood);
  assert.ok(b.kinds.some(k => a.kinds.includes(k)), JSON.stringify([a.kinds, b.kinds]));
  say(`一起進入 ${stageId}，怪物：${b.kinds.join("、")}`);
  const bosses = await host.evaluate(() => lab.world().script.bosses); // 輪替班底時和 pt 裡的不同
  assert.deepEqual(await guest.evaluate(() => lab.world().script.bosses), bosses, "兩邊要是同一批頭目");
  for (const [i, boss] of bosses.entries()) {
    await host.evaluate(t => { const w = lab.world(); if (w.time < t - .3) w.time = t - .3; }, boss.t);
    await both(p => p.waitForFunction(id => lab.world().enemies.some(e => e.def.id === id && !e.dead), boss.id, { timeout: 30000 }));
    if (i === 0 || i === bosses.length - 1) {
      // 頭目自己放招：兩邊都要看到同一隻的招式。
      await both(p => p.waitForFunction(id => { const w = lab.world(), b = w.enemies.find(e => e.def.id === id); if (w.coop.isHost && b) { b.x = w.player.x + 120; b.y = w.player.y; b.hp = b.maxHp; } return lab.casts.some(c => c.startsWith(id + "/")); }, boss.id, { timeout: 45000, polling: 500 }));
      await both(p => p.screenshot({ path: fileURLToPath(new URL(`stage-party-${p.name}-${i ? "mvp" : "boss"}.png`, out)) }));
    }
    await host.evaluate(id => { const w = lab.world(), b = w.bosses.find(b => b.def.id === id); b && w.killEnemy(b); if (w.state === "levelup") w.state = "playing"; }, boss.id);
  }
  say("頭目依序出場，招式兩邊都有施放");
  // 打贏後，遠處的戰利品自己飛過來，兩人都分得到，不用走過去撿。
  await both(p => p.waitForFunction(() => { const w = lab.world(); if (w.state === "levelup" || w.state === "reveal") w.state = "playing"; return w.lootUntil >= 0; }, null, { polling: 100 }));
  const loot = p => p.evaluate(() => lab.world().runLoot.filter(i => i.id === 1201 && i.quality === 2).length), had = await Promise.all(people.map(loot));
  await host.evaluate(() => { const w = lab.world(); w.dropPickup("loot", w.player.x + 900, w.player.y, 0, 1201, 2, "", true); });
  await Promise.all(people.map((p, i) => p.waitForFunction(n => { const w = lab.world(); if (w.state === "levelup" || w.state === "reveal") w.state = "playing"; return w.runLoot.filter(i => i.id === 1201 && i.quality === 2).length > n; }, had[i], { timeout: 15000, polling: 100 })));
  assert.deepEqual(await Promise.all(people.map(loot)), had.map(n => n + 1), "各得一件，不重複");
  say("打贏後遠處的裝備自動飛來，兩人各得一件");
  // 過關後由隊長決定：只有隊長看到視窗，留下就一起進第 1 波，打完再離開。
  const ask = async () => {
    await both(p => p.evaluate(() => { const w = lab.world(); clearInterval(lab.keep); lab.keep = setInterval(() => { if (["levelup", "reveal"].includes(w.state)) w.state = "playing"; }, 100); }));
    await host.locator("#npc-dialog:not(.hidden) .stay").waitFor();
    assert.equal(await guest.locator("#npc-dialog:not(.hidden) .stay").count(), 0, "隊員不用選");
  };
  await ask();
  await host.locator("#npc-options button.primary").click();
  await both(p => p.waitForFunction(() => lab.world().waveNo === 1));
  const wave = p => p.evaluate(() => { const w = lab.world(); return [w.difficulty.level, w.t3Boss, w.closeAt, w.script.bosses.map(b => b.id).join()]; });
  assert.deepEqual(await wave(guest), await wave(host)); assert.equal((await wave(host))[0], 1);
  await host.evaluate(() => { const w = lab.world(); w.time = w.script.bosses[0].t + w.hostLag - .3; });
  await both(p => p.waitForFunction(() => lab.world().bosses.some(b => !b.dead && b.def.id === lab.world().script.bosses[0].id)));
  await host.evaluate(() => { const w = lab.world(); for (const b of [...w.bosses]) if (!b.dead) w.killEnemy(b); });
  await both(p => p.waitForFunction(() => lab.world().waves.cleared && lab.world().lootUntil >= 0));
  await ask();
  await host.locator("#npc-options button:not(.primary)").first().click();
  say("隊長選留下，兩人一起打完第 1 波才離開");
  await both(p => p.waitForFunction(() => { const w = lab.world(); if (w?.state === "levelup") w.state = "playing"; return document.querySelector("#gameover:not(.hidden)"); }, null, { timeout: 90000, polling: 300 }));
  for (const p of people) assert.ok(await p.evaluate(id => lab.st("lab").mvpsDefeated.includes(lab.We.find(s => s.id === id).mvp.id), stageId), p.name + " 要記錄過關");
  for (const p of people) assert.match(await p.locator("#go-stats").innerText(), /撐過 1 波/, p.name + " 要算撐過第 1 波");
  assert.deepEqual(errors, []);
  say("PASS 兩人都過關並留下紀錄");
} catch (error) {
  for (const p of people) { console.log(p.name, await p.evaluate(() => ({ npc: document.querySelector("#npc-options")?.innerText, state: lab.world()?.state, time: lab.world()?.time, bosses: lab.world()?.bosses?.map(b => b.def.id), casts: lab.casts?.slice(-5) })).catch(e => e.message)); await p.screenshot({ path: fileURLToPath(new URL(`stage-party-${p.name}-fail.png`, out)) }).catch(() => {}); }
  console.log(errors);
  throw error;
} finally { await Promise.all(browsers.map(b => b.close().catch(() => {}))); relay.close(); server.close(); }
