// Three real browsers fight together, the host disappears, the others finish.
// node tests/mesh-browser.mjs [crash]
import { strict as assert } from "node:assert";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { startRelay } from "./fixtures/nostr-relay.mjs";

const crash = process.argv.includes("crash"), mode = crash ? "crash" : "close";
const begun = Date.now(), say = (...text) => console.log(`[${mode} ${((Date.now() - begun) / 1000).toFixed(1)}s]`, ...text);
const out = new URL("../test-results/", import.meta.url);
await mkdir(out, { recursive: true });
const server = spawn(process.env.PYTHON ?? "python3", ["serve_local.py", "--no-browser", "--port", "0"], {
  cwd: new URL("../", import.meta.url), stdio: ["ignore", "pipe", "inherit"],
});
const relay = await startRelay(), browsers = [], errors = [], sockets = new Set(), hosts = new Set();
let people = [];
const all = fn => Promise.all(people.map(fn));
try {
  const [line] = await once(server.stdout, "data", { signal: AbortSignal.timeout(15000) });
  const url = line.toString().match(/http:\/\/127\.0\.0\.1:\d+\//)[0];
  const main = await readFile(new URL("../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8");
  async function person(name) {
    const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"], executablePath: process.env.CHROME_PATH });
    browsers.push(browser);
    const context = await browser.newContext({ serviceWorkers: "block", locale: "zh-TW", bypassCSP: true, viewport: { width: 960, height: 640 } });
    const page = await context.newPage();
    page.name = name;
    page.setDefaultTimeout(45000);
    page.on("pageerror", e => { errors.push(name + ": " + e.message); console.error(name, e.stack); });
    page.on("console", m => { if (/mesh/.test(m.text())) console.warn(name, m.text().slice(0, 200)); });
    page.on("websocket", s => sockets.add(s.url()));
    page.on("request", r => { if (/^http/.test(r.url())) hosts.add(new URL(r.url()).hostname); });
    await page.route("https://**", r => r.abort());
    await page.route("**/extensions/mesh/config.js", r => r.fulfill({ contentType: "text/javascript",
      body: `export default { appId: "mesh-test", relays: ["${relay.url}"], turn: [] };` }));
    await page.route("**/build/main-B5fPZH1M.js", r => r.fulfill({ contentType: "text/javascript", body: main + [
      "Be.fpsCap=true;Be.fpsLimit=15;",
      "window.testGame = {plaza:()=>ce, world:()=>W, captain:()=>OV('mod-test'), async enter(name){",
      "Gt.hide(); const hero={...OI('swordsman'),id:'mod-test',slot:0,name,job:'swordsman',look:{gender:'m',hair:1,hairColor:0,cloth:0},record:II(),createdAt:Date.now(),level:1,jobLevel:1};",
      "io(hero); await os(hero.id);},finish(){W.events.onGameOver(true);}, runs:()=>st('mod-test').record.runs};",
    ].join("\n") }));
    await page.goto(url);
    await page.waitForFunction(() => window.testGame && !document.querySelector("#sp-play")?.disabled);
    assert.doesNotMatch(await page.innerText("#splash"), /南門組隊聊天/);
    await page.click("#sp-mesh");
    await page.locator("#mesh-form").waitFor();
    return page;
  }
  // A phone on a public address, unlike 127.0.0.1, used to open on the login tab.
  async function guest() {
    const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"], executablePath: process.env.CHROME_PATH });
    browsers.push(browser);
    const context = await browser.newContext({ serviceWorkers: "block", locale: "zh-TW", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await context.newPage(), site = "https://game.example/";
    page.setDefaultTimeout(45000);
    page.on("pageerror", e => errors.push("guest: " + e.message));
    page.on("request", r => { if (/^http/.test(r.url())) hosts.add(new URL(r.url()).hostname); });
    await page.route(/^https:/, async r => {
      const from = r.request().url();
      if (!from.startsWith(site)) return r.abort();
      const response = await r.fetch({ url: url + from.slice(site.length) });
      if (!from.includes("/build/main-B5fPZH1M.js")) return r.fulfill({ response });
      return r.fulfill({ response, body: main + [
        'import {progressStorage as guestStorage} from "../save-storage.js";',
        "window.testGuest = {plaza:()=>ce, kills(value){const key='ro-survivors.characters.v1',list=JSON.parse(guestStorage.getItem(key));",
        "if(value){list[0].record.totalKills=value;guestStorage.setItem(key,JSON.stringify(list));} return list[0].record.totalKills;}, make(){",
        "io({...OI('swordsman'),id:'guest',slot:0,name:'Guest',job:'swordsman',look:{gender:'m',hair:1,hairColor:0,cloth:0},record:{...II(),totalKills:12},createdAt:Date.now(),level:12,jobLevel:8});",
        "window.dispatchEvent(new Event('ro-local-save-imported'));}};",
      ].join("\n") });
    });
    const hidden = async (...ids) => { for (const id of ids) assert.equal(await page.locator(id).evaluateAll(list => list.some(e => e.checkVisibility())), false, id); };
    const shot = name => page.screenshot({ path: new URL(`mesh-${mode}-${name}.png`, out).pathname.slice(process.platform === "win32" ? 1 : 0) });
    await page.goto(site + "?nomod=world"); // Off localhost the world channel would dial public relays.
    await page.waitForFunction(() => window.testGuest && !document.querySelector("#sp-play")?.disabled && document.querySelector("#sp-mesh")?.checkVisibility());
    await hidden(".sp-tabs", "#sp-cloud", ".sp-account-pane", "[data-legacy-account-copy]");
    await shot("guest-1-title");
    await page.click("#sp-play");
    await page.click("#cc-cancel"); // Without characters the game goes straight to creating one.
    await page.locator("#charselect:not(.hidden)").waitFor();
    await page.evaluate(() => testGuest.make());
    await hidden("#pb-register", "#save-cloud", "#save-friends", "#save-guild");
    // The phone keeps these in a menu; the handlers are the same.
    const press = id => page.locator(id).evaluate(e => e.click());
    await press("#save-export");
    const [file] = await Promise.all([page.waitForEvent("download"), page.click("#npc-options .primary")]);
    const saved = await readFile(await file.path());
    assert.equal(await page.evaluate(() => testGuest.kills(20)), 20);
    await page.locator("#save-import-file").setInputFiles({ name: "save.json", mimeType: "application/json", buffer: saved });
    await page.click("#npc-options .primary");
    await page.locator("#npc-text").filter({ hasText: "存檔已匯入" }).waitFor();
    assert.equal(await page.evaluate(() => testGuest.kills()), 12);
    await page.click("#npc-options button:first-of-type");
    await page.click("#btn-play");
    await page.waitForFunction(() => testGuest.plaza() && document.querySelector("#charselect").matches(".hidden") && document.querySelector("#lobby-char")?.checkVisibility());
    await hidden("#lobby-friends", "#lobby-guild", "#lobby-town", "#game-friends", "#game-guild");
    // Chat, character and switch share the dock without a gap or an overlap.
    const dock = await page.evaluate(() => ["#chat-toggle", "#lobby-char", "#lobby-switch"].map(id => { const b = document.querySelector(id).getBoundingClientRect(); return [b.left, b.right]; }));
    await shot("guest-2-plaza");
    for (const i of [0, 1]) assert.ok(Math.abs(dock[i][1] - dock[i + 1][0]) < 6, "dock " + JSON.stringify(dock));
    await browser.close();
    say("guest: no account, friends or guild buttons; an exported save was imported again");
  }
  const join = async (page, code) => {
    await page.fill("#mesh-code", code);
    await page.click("#mesh-join");
  };
  const count = n => page => page.waitForFunction(n => document.querySelector("#mesh-status").textContent.includes(`房間 ${n}/8`), n, { timeout: 30000 });
  const isHost = page => page.evaluate(() => document.querySelector("#mesh-status").textContent.includes("由你的瀏覽器"));
  await guest();
  people = await Promise.all(["Alice", "Bobby", "Carol"].map(person));
  say("three browsers loaded");
  await people[0].click("#mesh-new");
  await people[0].locator("#mesh-room").waitFor();
  const code = await people[0].innerText("#mesh-shown");
  assert.match(code, /^[2-9A-Z]{5}-[2-9A-Z]{5}$/);
  await Promise.all(people.slice(1).map(p => join(p, code)));
  await all(count(3));
  await people[0].screenshot({ path: new URL(`mesh-${mode}-1-room.png`, out).pathname.slice(process.platform === "win32" ? 1 : 0) });
  say("everybody joined with the room code");
  const hosting = await all(isHost);
  assert.equal(hosting.filter(Boolean).length, 1);
  const host = people[hosting.indexOf(true)], rest = people.filter(p => p !== host);
  for (const p of people) { await p.click("#mesh-done"); await p.evaluate(n => testGame.enter(n), p.name); }
  await all(p => p.waitForFunction(() => testGame.plaza()?.others.size === 2));
  for (const p of people) for (const id of ["sp-town", "btn-town", "lobby-town", "lobby-quick"])
    assert.equal(await p.evaluate(id => getComputedStyle(document.getElementById(id)).display, id), "none", id);
  assert.doesNotMatch(await people[0].innerText("#lobby-ui"), /南門組隊|快速組隊/);
  say("plaza: everybody sees the other two; host is", host.name);
  for (const p of rest) {
    await host.evaluate(n => { const l = testGame.plaza(); const id = [...l.others].find(([, o]) => JSON.stringify([o.name, o.info?.name, o.avatar?.name]).includes(n))?.[0]; if (!id) throw Error("no " + n); l.openMenu({ id, name: n }, { x: 400, y: 320 }); }, p.name);
    await host.locator(".player-menu button").filter({ hasText: /邀請組隊|邀請加入隊伍/ }).click();
    await p.waitForFunction(() => testGame.plaza().partyAsk);
    await p.locator("#npc-options button.primary").click();
    await p.waitForFunction(() => testGame.plaza().partyMembers().length >= 2);
  }
  await all(p => p.waitForFunction(() => testGame.plaza().partyMembers().length === 3));
  await host.evaluate(() => testGame.captain());
  await host.click('.stg-card[data-i="0"]');
  await host.click("#stg-go");
  await host.locator("#npc-options button.primary").click();
  for (const p of rest) { await p.waitForFunction(() => testGame.plaza().tripAsk); await p.locator("#npc-options button.primary").click(); }
  await all(p => p.waitForFunction(() => testGame.world()?.coop?.started && testGame.world().coop.mates.size === 2, null, { timeout: 90000 }));
  await all(p => p.waitForFunction(() => testGame.world().enemies.length > 3));
  say("battle started with three players and monsters");
  const view = p => p.evaluate(() => { const w = testGame.world(); return { host: w.coop.isHost, mates: w.coop.mates.size, state: w.state, time: w.time, enemies: w.enemies.length }; });
  const before = await all(view);
  assert.deepEqual(people.filter((_, i) => before[i].host), [host]);

  const gone = Date.now();
  if (crash) { host.goto("chrome://crash").catch(() => {}); } else await host.close({ runBeforeUnload: false });
  people = rest;
  await all(p => p.waitForFunction(() => testGame.world().coop.mates.size === 1, null, { timeout: 25000 }));
  const delay = Date.now() - gone;
  say(`host ${mode}d; the others noticed after ${delay} ms`);
  assert.ok(delay < 4500, `the change of host took ${delay} ms`);
  const after = await all(view);
  console.log(JSON.stringify(after));
  assert.equal(after.filter(v => v.host).length, 1);
  const next = people[after.findIndex(v => v.host)], other = people.find(p => p !== next);
  // The simulation really continues, and the replica really follows it.
  await new Promise(r => setTimeout(r, 6000));
  const later = await all(view);
  console.log(JSON.stringify(later));
  for (const [i, v] of later.entries()) { assert.ok(v.time > after[i].time + 1); assert.ok(v.enemies > 0); assert.ok(["playing", "levelup"].includes(v.state), v.state); }
  const ids = p => p.evaluate(() => testGame.world().enemies.map(e => e.nid).filter(Boolean));
  const [mine, theirs] = await Promise.all([ids(next), ids(other)]);
  const shared = theirs.filter(id => mine.includes(id)).length;
  say(`monsters shared by the new host and the other player: ${shared} of ${theirs.length}`);
  assert.ok(shared > 0 && shared >= theirs.length * 0.6);
  await next.screenshot({ path: new URL(`mesh-${mode}-2-new-host.png`, out).pathname.slice(process.platform === "win32" ? 1 : 0) });

  const dave = await person("David");
  await join(dave, code);
  await count(3)(dave);
  assert.equal(await isHost(dave), false);
  say("a newcomer joined with the same code after its creator left");
  await next.evaluate(() => testGame.finish());
  await all(async p => {
    await p.locator("#gameover:not(.hidden)").waitFor({ timeout: 15000 });
    assert.equal(await p.evaluate(() => testGame.runs()), 1);
    await p.click("#btn-restart");
  });
  await dave.click("#mesh-done");
  await dave.evaluate(() => testGame.enter("David"));
  await all(p => p.waitForFunction(() => testGame.plaza()?.others.size === 2 && testGame.plaza().partyMembers().length === 2));
  await dave.waitForFunction(() => testGame.plaza()?.others.size === 2);
  await dave.screenshot({ path: new URL(`mesh-${mode}-3-plaza.png`, out).pathname.slice(process.platform === "win32" ? 1 : 0) });
  // Another change of host, this time while everybody is in the plaza.
  const trio = [...people, dave], leading = await Promise.all(trio.map(isHost)), second = trio[leading.indexOf(true)];
  if (crash) { second.goto("chrome://crash").catch(() => {}); } else await second.close({ runBeforeUnload: false });
  people = trio.filter(p => p !== second);
  await all(count(2));
  await all(p => p.waitForFunction(() => testGame.plaza()?.net.online && testGame.plaza().others.size === 1));
  await people[0].fill("#chat-input", "StillHere");
  await people[0].press("#chat-input", "Enter");
  await people[1].waitForFunction(() => document.querySelector("#chat-log").textContent.includes("StillHere"));
  say("the plaza also survived a change of host, and chat still works");
  assert.deepEqual([...sockets].map(s => s.replace(/\/$/, "")), [relay.url]);
  assert.deepEqual([...hosts].filter(h => /philforge|xaidating|disabled\.invalid/.test(h)), []);
  assert.deepEqual(errors, []);
  say("PASS: battle finished, party intact, newcomer in the plaza, no other server contacted");
} catch (error) {
  for (const p of people) if (!p.isClosed()) console.log(p.name, await p.evaluate(() => ({
    note: document.querySelector("#mesh-note")?.textContent, status: document.querySelector("#mesh-status")?.textContent,
    npc: document.querySelector("#npc-options")?.innerText, menu: document.querySelector(".player-menu")?.innerText,
    others: window.testGame?.plaza()?.others?.size, state: window.testGame?.world()?.state,
  })).catch(e => e.message));
  throw error;
} finally {
  await Promise.all(browsers.map(b => b.close().catch(() => {})));
  relay.close();
  server.kill();
}
