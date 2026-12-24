// Hire a mercenary in the plaza, lend it gear, take it on a solo expedition, compare
// both stances, resume, finish, export and import; then a party of two goes without it.
//   node tests/content-mercs-browser.mjs [solo|party|balance]
import { strict as assert } from "node:assert";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { startRelay } from "./fixtures/nostr-relay.mjs";

const only = process.argv[2], begun = Date.now(), say = (...text) => console.log(`[${((Date.now() - begun) / 1000).toFixed(1)}s]`, ...text);
const out = new URL("../test-results/", import.meta.url);
await mkdir(out, { recursive: true });
const server = spawn(process.env.PYTHON ?? "python3", ["serve_local.py", "--no-browser", "--port", "0"], {
  cwd: new URL("../", import.meta.url), stdio: ["ignore", "pipe", "inherit"],
});
const relay = await startRelay(), browsers = [], errors = [];
try {
  const [line] = await once(server.stdout, "data", { signal: AbortSignal.timeout(15000) });
  const url = line.toString().match(/http:\/\/127\.0\.0\.1:\d+\//)[0];
  const main = await readFile(new URL("../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8");
  async function person(name, viewport = { width: 960, height: 640 }) {
    const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"], executablePath: process.env.CHROME_PATH });
    browsers.push(browser);
    const context = await browser.newContext({ serviceWorkers: "block", locale: "zh-TW", bypassCSP: true, viewport });
    const page = await context.newPage();
    page.setDefaultTimeout(45000);
    page.on("pageerror", e => { errors.push(name + ": " + e.message); console.error(name, e.stack); });
    page.on("console", m => { if (/\[mercenary\]|\[frame\]/.test(m.text())) { errors.push(m.text()); console.warn(name, m.text().slice(0, 400)); } });
    await page.route("https://**", r => r.abort());
    await page.route("**/extensions/mesh/config.js", r => r.fulfill({ contentType: "text/javascript",
      body: `export default { appId: "mesh-test", relays: ["${relay.url}"], turn: [] };` }));
    await page.route("**/build/main-B5fPZH1M.js", r => r.fulfill({ contentType: "text/javascript", body: main + `
Be.fpsCap=true;Be.fpsLimit=15;
const testPiece=(uid,itemId)=>({...Lh(itemId,ig(itemId,2)),uid,quality:2,affixes:[],ilvl:20,tier:2});
window.testGame={plaza:()=>ce,world:()=>W,captain:()=>OV('mod-test'),hero:()=>st('mod-test'),stash:()=>Pt(),defs:Ae,
 worn:()=>[...Zm()],others:id=>[...nu(st(id))],equip:(uid,slot)=>{const h=st('mod-test');const ok=X5(h,uid,slot);if(ok)io(h);return ok;},
 salvage:uid=>{const h=st('mod-test');J5(h,uid);io(h);return h.inventory.some(i=>i.uid===uid);},
 open:()=>openMercenaryCaptain('mod-test'),
 async enter(name,level=30,extra={}){Gt.hide();const hero={...OI('swordsman'),id:'mod-test',slot:0,name,job:'swordsman',look:{gender:'m',hair:1,hairColor:0,cloth:0},record:II(),createdAt:Date.now(),level,jobLevel:20,...extra};
  hero.stats=extra.stats??{str:Math.min(60,level),agi:20,vit:20,int:1,dex:10,luk:1};io(hero);const s=Pt();s.kafra=1000;s.inventory.push(...testGame.pieces());Yo(s);await os(hero.id);},
 pieces(){const pick=(slot,wtype,job)=>Object.values(Ae).find(d=>d.slot===slot&&!d.starter&&(!wtype||d.wtype===wtype)&&(!d.gender)&&(!d.jobs||d.jobs.includes(job)));
  return [['m-sword','weapon','검','swordsman'],['m-bow','weapon','활','archer'],['m-armor','armor',null,'swordsman'],['m-acc','acc',null,'swordsman'],['m-hat','head_top',null,'swordsman']].map(([uid,slot,w,job])=>testPiece(uid,pick(slot,w,job).id));},
 leave:()=>os('mod-test'),finish:()=>W.events.onGameOver(true),run:()=>st('mod-test').record.runs};
` }));
    await page.goto(url);
    await page.waitForFunction(() => window.testGame && !document.querySelector("#sp-play")?.disabled);
    page.shot = file => page.screenshot({ path: new URL(`mercs-${file}.png`, out).pathname.slice(process.platform === "win32" ? 1 : 0) });
    return page;
  }
  const depart = async (page, stage = 0) => {
    await page.evaluate(() => testGame.captain());
    await page.click(`.stg-card[data-i="${stage}"]`);
    await page.click("#stg-go");
    await page.locator("#npc-options button.primary").click();
  };
  const fighting = page => page.waitForFunction(() => testGame.world()?.enemies.length > 3, null, { timeout: 90000 });
  // Runs the battle's own fixed step without drawing, answering level-ups on the way.
  const simulate = (page, seconds) => page.evaluate(seconds => {
    const w = testGame.world(), until = w.time + seconds, path = [];
    for (let i = 0; w.time < until && i < seconds * 200; i++) {
      if (w.state === "levelup") { document.querySelector("#picker .pick-card, #picker .card, #picker button:not([disabled])")?.click(); if (w.state === "levelup") break; }
      w.hp = w.stats.maxHp;
      w.step(1 / 60);
      if (i % 30 === 0 && w.mercenary) path.push([w.mercenary.avatar.x - w.player.x, w.mercenary.avatar.y - w.player.y]);
    }
    const merc = [...(w.dmgLog.get("mercenary") ?? new Map()).values()].reduce((a, b) => a + b, 0);
    const all = [...w.dmgLog.values()].flatMap(m => [...m.values()]).reduce((a, b) => a + b, 0);
    return { time: w.time, state: w.state, merc, player: all - merc, kills: w.kills, path, power: w.mercenary?.power };
  }, seconds);

  if (!only || only === "solo") {
    const page = await person("Alice");
    await page.evaluate(() => testGame.enter("Alice"));
    await page.waitForFunction(() => testGame.plaza()?.npcs.some(n => n.id === "mercenary"));
    await page.evaluate(() => { const l = testGame.plaza(), n = l.npcs.find(n => n.id === "mercenary"); [l.player.x, l.player.y] = [n.x + 50, n.y + 40]; });
    await page.waitForTimeout(800);
    await page.shot("1-captain");
    await page.evaluate(() => testGame.plaza().npcs.find(n => n.id === "mercenary").onTalk());
    await page.locator("#merc-window").waitFor();
    assert.equal(await page.locator(".merc-kind").count(), 5);
    await page.waitForTimeout(800);
    await page.shot("2-kinds");
    await page.click('.merc-kind[data-kind="warrior"] button');
    await page.locator(".merc-slots").waitFor();
    assert.equal(await page.evaluate(() => testGame.stash().kafra), 700);
    for (const [slot, uid] of [["weapon", "m-sword"], ["armor", "m-armor"], ["acc1", "m-acc"], ["head_top", "m-hat"]]) {
      await page.click(`.merc-slot[data-slot="${slot}"]`);
      if (slot === "weapon") assert.equal(await page.locator('.merc-item[data-uid="m-bow"]').count(), 0, "a warrior can't use a bow");
      await page.click(`.merc-item[data-uid="${uid}"]`);
      await page.waitForFunction(([slot, uid]) => testGame.hero().mercenary.equipped[slot] === uid, [slot, uid]);
    }
    await page.waitForTimeout(600);
    await page.shot("3-gear");
    // Lent pieces count as worn: the hero can't equip, sell or take them apart.
    const gear = ["m-sword", "m-armor", "m-acc", "m-hat"];
    const locked = await page.evaluate(gear => ({ worn: testGame.worn(), equip: gear.map(uid => testGame.equip(uid)), kept: gear.map(uid => testGame.salvage(uid)) }), gear);
    for (const uid of gear) assert.ok(locked.worn.some(([id, who]) => id === uid && who === "Alice的傭兵"));
    assert.deepEqual(locked.equip, [false, false, false, false]);
    assert.deepEqual(locked.kept, [true, true, true, true]);
    // Taking it off frees it for the hero, whose piece the mercenary then can't have.
    await page.click('.merc-slot[data-slot="weapon"]');
    await page.click(".merc-off");
    assert.equal(await page.evaluate(() => testGame.equip("m-sword")), true);
    await page.click('.merc-slot[data-slot="weapon"]');
    assert.equal(await page.locator('.merc-item[data-uid="m-sword"]').count(), 0);
    say("hired and geared; no piece can be worn twice");
    // Another kind: only what it can use stays on.
    await page.locator(".merc-window .ro-actions button").first().click();
    await page.click('.merc-kind[data-kind="archer"] button');
    await page.locator(".merc-slots").waitFor();
    await page.click('.merc-slot[data-slot="weapon"]');
    await page.click('.merc-item[data-uid="m-bow"]');
    assert.equal(await page.evaluate(() => testGame.stash().kafra), 650);
    await page.click(".merc-close");
    const uids = await page.evaluate(() => testGame.stash().inventory.map(i => i.uid).sort());
    assert.equal(new Set(uids).size, uids.length);

    await depart(page);
    await fighting(page);
    await page.waitForFunction(() => testGame.world().mercenary);
    const guard = await simulate(page, 45);
    await page.waitForTimeout(700);
    await page.shot("4-guard");
    assert.ok(guard.merc > 0, "it deals damage");
    await page.evaluate(() => { const w = testGame.world(); w.mercenary.kills0 = w.kills; });
    await page.click('#merc-hud [data-stance="hunt"]');
    const hunt = await simulate(page, 45);
    await page.waitForTimeout(700);
    await page.shot("5-hunt");
    const far = r => { const d = r.path.map(p => Math.hypot(...p)).sort((a, b) => a - b); return Math.round(d.slice(Math.floor(d.length * .5)).reduce((a, b) => a + b, 0) / Math.ceil(d.length * .5)); };
    say(`distance from the player: guard ${far(guard)}, hunt ${far(hunt)}; damage ${hunt.merc} vs ${hunt.player}; time ${hunt.time | 0}, ${hunt.state}`);
    assert.ok(far(hunt) > far(guard) * 1.25, "hunting roams further than guarding");
    assert.equal(await page.evaluate(() => testGame.hero().mercenary.stance), "hunt");
    // It really kills: a weak monster next to it, with the player's weapons silenced.
    const kill = await page.evaluate(() => {
      const w = testGame.world(), weapons = w.weapons, before = w.kills;
      w.weapons = [];
      for (const e of w.enemies) if (!e.def.boss) e.hp = Math.min(e.hp, 1);
      for (let i = 0; i < 600 && w.kills === before; i++) w.step(1 / 60);
      w.weapons = weapons;
      return w.kills - before;
    });
    assert.ok(kill > 0, "it kills monsters by itself");
    // Falling, coming back, and the state inside the run save.
    const fall = await page.evaluate(() => {
      const w = testGame.world(), m = w.mercenary;
      m.stats.flee = 0;
      m.hurt(1e9);
      const down = m.snapshot().mercenary, chased = !m.decoy.dead;
      for (let i = 0; i < 60 * 31 && m.down > 0; i++) { w.hp = w.stats.maxHp; if (w.state === "levelup") w.state = "playing"; w.step(1 / 60); }
      return { down, chased, back: m.hp / m.maxHp, dead: m.avatar.dead, saved: JSON.parse(JSON.stringify(w.snapshot())).mercenary };
    });
    assert.equal(fall.down.down, 30);
    assert.equal(fall.chased, false);
    assert.equal(fall.dead, false);
    assert.ok(fall.back > .4 && fall.back <= 1, `back with ${fall.back}`);
    assert.equal(fall.saved.falls, 1);
    say("it fell and came back after 30 s", JSON.stringify(fall.saved));
    await page.evaluate(() => testGame.finish());
    await page.locator("#gameover:not(.hidden)").waitFor({ timeout: 15000 });
    await page.click("#btn-restart");
    await page.waitForFunction(() => testGame.plaza() && !testGame.world());
    const home = await page.evaluate(() => ({ merc: testGame.hero().mercenary, gear: testGame.stash().inventory.map(i => i.uid), hud: !!document.querySelector("#merc-hud") }));
    assert.deepEqual(home.merc, { v: 1, stance: "hunt", active: true, kind: "archer", equipped: home.merc.equipped });
    assert.equal(home.merc.equipped.weapon, "m-bow");
    assert.equal(home.hud, false);
    for (const uid of uids) assert.equal(home.gear.filter(id => id === uid).length, 1, uid);
    say("back in the plaza with every piece exactly once");

    await page.reload();
    await page.waitForFunction(() => window.testGame && !document.querySelector("#sp-play")?.disabled);
    await page.click("#sp-play");
    await page.locator("#charselect:not(.hidden)").waitFor();
    const press = id => page.locator(id).evaluate(e => e.click());
    await press("#save-export");
    const [file] = await Promise.all([page.waitForEvent("download"), page.click("#npc-options .primary")]);
    const saved = await readFile(await file.path());
    const fresh = await person("Fresh", { width: 390, height: 844 });
    await fresh.click("#sp-play");
    await fresh.locator("#charselect:not(.hidden)").waitFor();
    await fresh.locator("#save-import-file").setInputFiles({ name: "save.json", mimeType: "application/json", buffer: saved });
    await fresh.click("#npc-options .primary");
    await fresh.locator("#npc-text").filter({ hasText: "存檔已匯入" }).waitFor();
    assert.deepEqual(await fresh.evaluate(() => testGame.hero().mercenary), home.merc);
    assert.deepEqual((await fresh.evaluate(() => testGame.stash().inventory.map(i => i.uid))).sort(), home.gear.sort());
    await fresh.evaluate(() => { document.querySelector("#npc-dialog").classList.add("hidden"); return testGame.leave(); });
    await fresh.evaluate(() => testGame.open());
    await fresh.locator(".merc-slots").waitFor();
    await fresh.waitForTimeout(600);
    await fresh.shot("6-phone");
    say("the exported save brings the mercenary and its gear to another browser");
    await Promise.all(browsers.splice(0).map(b => b.close()));
  }

  if (!only || only === "party") {
    const people = await Promise.all(["Alice", "Bobby"].map(name => person(name)));
    await people[0].click("#sp-mesh"); await people[1].click("#sp-mesh");
    await people[0].click("#mesh-new");
    await people[0].locator("#mesh-room").waitFor();
    await people[1].fill("#mesh-code", await people[0].innerText("#mesh-shown"));
    await people[1].click("#mesh-join");
    for (const p of people) await p.waitForFunction(() => document.querySelector("#mesh-status").textContent.includes("房間 2/8"), null, { timeout: 30000 });
    for (const [i, p] of people.entries()) {
      await p.click("#mesh-done");
      await p.evaluate(name => testGame.enter(name, 30, { mercenary: { v: 1, kind: "mage", stance: "hunt", active: true, equipped: {} } }), ["Alice", "Bobby"][i]);
    }
    for (const p of people) await p.waitForFunction(() => testGame.plaza()?.others.size === 1);
    const [host, guest] = people;
    await host.evaluate(() => { const l = testGame.plaza(), [id] = [...l.others][0]; l.openMenu({ id, name: "Bobby" }, { x: 400, y: 320 }); });
    await host.locator(".player-menu button").filter({ hasText: /邀請組隊|邀請加入隊伍/ }).click();
    await guest.waitForFunction(() => testGame.plaza().partyAsk);
    await guest.locator("#npc-options button.primary").click();
    await host.waitForFunction(() => testGame.plaza().partyMembers().length === 2);
    await depart(host);
    await guest.waitForFunction(() => testGame.plaza().tripAsk);
    await guest.locator("#npc-options button.primary").click();
    for (const p of people) await p.waitForFunction(() => testGame.world()?.coop?.started && testGame.world().coop.mates.size === 1, null, { timeout: 90000 });
    for (const p of people) await fighting(p);
    await host.waitForTimeout(3000);
    await host.shot("7-party");
    for (const p of people) {
      assert.deepEqual(await p.evaluate(() => [!!testGame.world().mercenary, !!document.querySelector("#merc-hud"), testGame.hero().mercenary.kind]), [false, false, "mage"]);
    }
    say("a party of two plays without mercenaries and keeps them hired");
  }

  if (only === "balance") {
    // How much of the player's damage each kind really deals, at three points of the game.
    const page = await person("Balance");
    const kinds = process.argv[3]?.split(",") ?? ["warrior", "mage", "archer", "thief", "priest"];
    for (const [level, stage] of [[12, 0], [45, 3], [80, 6]].slice(...(process.argv[4] ? [+process.argv[4], +process.argv[4] + 1] : [0]))) for (const kind of kinds) {
      await page.evaluate(([level, kind]) => testGame.enter("Balance", level, { stagesCleared: Object.keys(testGame.defs), mercenary: { v: 1, kind, stance: "guard", active: true, equipped: {} } }), [level, kind]);
      await page.evaluate(() => testGame.captain());
      await page.evaluate(i => document.querySelector(`.stg-card[data-i="${i}"]`)?.click(), stage);
      await page.evaluate(() => { const go = document.querySelector("#stg-go"); go.disabled = false; go.click(); });
      await page.locator("#npc-options button.primary").click({ timeout: 8000 }).catch(() => {});
      await fighting(page);
      await page.waitForFunction(() => testGame.world().mercenary);
      const rows = [];
      for (let i = 0; i < 6; i++) { const r = await simulate(page, 30); rows.push(r); if (r.state === "levelup" || r.state === "over") break; }
      const last = rows.at(-1), mid = rows[Math.floor(rows.length / 3)];
      say(kind, `Lv${level} t=${last.time | 0}s ${last.state} share ${((last.merc - mid.merc) / (last.player - mid.player)).toFixed(2)} overall ${(last.merc / last.player).toFixed(2)} power ${last.power?.toFixed(2)}`);
      await page.evaluate(() => testGame.leave());
      await page.waitForFunction(() => !testGame.world());
    }
  }
  assert.deepEqual(errors, []);
  say("PASS");
} finally {
  await Promise.all(browsers.map(b => b.close().catch(() => {})));
  relay.close();
  server.kill();
}
