// Hire a mercenary in the plaza, lend it gear, take it on a solo expedition, compare
// both stances, resume, finish, export and import; then a party of two goes without it.
// `places` checks where it shows up: plaza, south gate, castle and solo raids.
//   node tests/content-mercs-browser.mjs [solo|places|party|balance]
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
  const [line] = await once(server.stdout, "data", { signal: AbortSignal.timeout(60000) });
  const url = line.toString().match(/http:\/\/127\.0\.0\.1:\d+\//)[0];
  const main = await readFile(new URL("../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8");
  async function person(name, viewport = { width: 960, height: 640 }) {
    const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"], executablePath: process.env.CHROME_PATH });
    browsers.push(browser);
    const context = await browser.newContext({ serviceWorkers: "block", locale: "zh-TW", bypassCSP: true, viewport });
    const page = await context.newPage();
    page.setDefaultTimeout(60000);
    page.on("pageerror", e => { errors.push(name + ": " + e.message); console.error(name, e.stack); });
    page.on("console", m => { if (/^dialog/.test(m.text())) console.log(m.text()); if (/\[mercenary\]|\[frame\]/.test(m.text())) { errors.push(m.text()); console.warn(name, m.text().slice(0, 400)); } });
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
 // Answers level-ups like the game's own automatic choice, and waves other pauses away.
 pick(g){g.autoPick=g.autoChest=g.autoDeity=true;g.events.onDrop=()=>{g.state="playing";};
  if(g.state==="levelup"){if(g.hand?.level?.length)g.choose(dE(g,g.hand.level));else g.state="playing";if(g.state==="levelup"&&!g.pendingLevelUps)g.state="playing";}
  else if(g.state!=="playing"&&g.state!=="over")g.state="playing";
  if(g.needsSkillDeity?.()){const s=g.skillDeitySkills?.()[0];if(s)g.chooseSkillDeity(s);}},
 buffIcon:PC,buffTip:a4,darkLord:DARK_LORD_RAID,companion:()=>{const p=ce,c=p?.companion;return c&&{kind:c.kind,side:Math.abs(c.avatar.x-p.player.x),gap:Math.hypot(c.avatar.x-p.player.x,c.avatar.y-p.player.y),labels:document.querySelectorAll('.merc-name').length}},
 go:stage=>{Ws();return Zi(st('mod-test'),undefined,{...An},stage)},southGate:()=>enterStandaloneSouthGate('mod-test',()=>{}),
 stages:()=>We.filter(s=>!s.season).map(s=>[s.id,s.tier]),
 // A character of one job with fitting gear and a mercenary with gear of the same level.
 async trial({stage,job,level,ilvl,kind,bare,merge,above}){
  const c={...OI(job,true),id:'mod-test',slot:0,name:'Trial',job,look:{gender:'m',hair:1,hairColor:0,cloth:0},record:II(),createdAt:Date.now(),level,jobLevel:Math.min(level,Wi(job)),stagesCleared:Object.keys(pt),mvpsDefeated:We.map(s=>s.mvp.id)};
  const magic=ao(job).some(j=>['mage','acolyte'].includes(j)),ranged=ao(job).includes('archer'),main=magic?'int':ranged?'dex':'str';
  c.stats=zi();while(_r(level,{...c.stats,[main]:c.stats[main]+1})>=0&&c.stats[main]<90)c.stats[main]++;while(_r(level,{...c.stats,vit:c.stats.vit+1})>=0&&c.stats.vit<90)c.stats.vit++;
  c.spec=0;const allowed=Mv(c),adv=activeAdvancedTalents(c);
  c.talents=PE(Object.values(It).filter(t=>ao(job).includes(t.job)&&(!t.advanced||adv.has(t))).map(t=>[t.id,t.maxRank]),job,c.jobLevel,allowed);
  const items=Object.values(Ae).filter(p=>!p.starter),bag=Pt();bag.inventory=[];bag.kafra=1000;
  const put=(who,slots,prefix)=>{const worn={};for(const [id,gear] of slots){const list=p0(who,items.filter(p=>Ao(who,p)),gear,ilvl);
    const best=(id==='weapon'?list.find(p=>(prefix==='h'?Ae[p.g.itemId].jobs?.includes(job)&&!Vo(Ae[p.g.itemId]):who.weapons.includes(Ae[p.g.itemId].wtype))):list[0])??(prefix==='h'?list[0]:null);
    if(best){const item={...best.g,uid:prefix+id};delete item.owner;bag.inventory.push(item);worn[id]=item.uid;}}return worn;};
  c.equipped=put(c,[['weapon','weapon'],['armor','armor'],['garment','garment'],['shoes','shoes'],['acc1','acc'],['head_top','head_top']],'h');
  if(kind){const [r,l]=await Promise.all([import('../extensions/content/mercs/rules.js'),import('../extensions/content/mercs/look.js')]);
   c.inventory=bag.inventory;c.mercenary={v:1,kind,stance:'guard',active:true,equipped:{}};
   const who={...l.mercenaryLook(c,mercenaryKit()),weapons:r.KINDS[kind].weapons};
   if(!bare)c.mercenary.equipped=put(who,[['weapon','weapon'],['armor','armor'],['acc1','acc'],['head_top','head_top']],'m');}
  Yo(bag);const s=st(c.id);io({...c,inventory:bag.inventory,cards:bag.cards});
  await Zi(st('mod-test'),undefined,{...An,bank:1},stage);const g=W;await g.world3d.whenReady();
  for(let i=0;kind&&!g.mercenary&&i<200;i++)await new Promise(r=>setTimeout(r,50));
  if(merge)g.monsterMerge=(await import('../extensions/content/mercs/merge.js')).createMerge({above});
  Es.ticker.stop();return {gear:Object.keys(c.mercenary?.equipped??{}),ratio:kind?K5(st('mod-test')).damageMult:0};},
 async fight(seconds,dt=.04){const g=W,until=g.time+seconds,t0=performance.now();let peak=0,real=0,ms=0,ticks=0;
  for(let i=0;g===W&&g.time<until&&g.state!=="over";i++){testGame.pick(g);g.hp=Math.max(g.hp,g.stats.maxHp*.6);
   const a=Math.floor(g.time/6)*2.4;g.touchMove.x=Math.cos(a)*.8;g.touchMove.y=Math.sin(a)*.8;const s=performance.now();g.step(dt);ms+=performance.now()-s;ticks++;
   if(i%25===0){const alive=g.enemies.filter(e=>!e.dead);real+=alive.length;peak=Math.max(peak,alive.length);}
   if(i%250===0)await new Promise(r=>setTimeout(r));if(performance.now()-t0>100000)break;}
  const sum=m=>[...(m??new Map()).values()].reduce((a,b)=>a+b,0),merc=sum(g.dmgLog.get("mercenary")),all=[...g.dmgLog.values()].reduce((n,m)=>n+sum(m),0);
  return {time:Math.round(g.time),level:g.level,kills:g.kills,merc,player:all-merc,power:g.mercenary?.power,peak,bodies:Math.round(real/Math.max(1,ticks/25)),stepMs:+(ms/ticks).toFixed(2)};},
 leave:()=>os('mod-test'),resume:run=>Zi(st('mod-test'),run,run.difficulty,run.stage),finish:()=>W.events.onGameOver(true),run:()=>st('mod-test').record.runs};
` }));
    await page.goto(url, { timeout: 90000 });
    await page.waitForFunction(() => window.testGame && !document.querySelector("#sp-play")?.disabled, null, { timeout: 90000 });
    page.shot = file => page.screenshot({ path: new URL(`mercs-${file}.png`, out).pathname.slice(process.platform === "win32" ? 1 : 0) });
    return page;
  }
  const depart = async (page, stage = 0) => {
    // 場內事件會送戰場卡，沒人選就會停住：出發前先設成自動。
    await page.evaluate(() => localStorage.setItem("ro-survivors:battle-prefs", JSON.stringify({ keyAuto: 1, autoPick: true, autoChest: true, autoDeity: true })));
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
      testGame.pick(w);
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
    // Monsters chase the player even with the mercenary right next to them.
    const ignored = await page.evaluate(() => {
      const w = testGame.world(), m = w.mercenary, e = w.enemies.find(e => !e.dead && !e.def.boss);
      const spot = [m.avatar.x, m.avatar.y];
      [m.avatar.x, m.avatar.y] = [e.x + 5, e.y];
      const target = w.chaseTarget(e);
      [m.avatar.x, m.avatar.y] = spot;
      return target === w.player;
    });
    assert.ok(ignored, "monsters ignore it");
    // Every kind's support skill reaches the engine and is shown with an icon.
    const aids = await page.evaluate(async () => {
      const w = testGame.world(), m = w.mercenary, own = m.kind, ownAid = m.aid, out = {};
      const [{ AIDS }, { KINDS }] = await Promise.all([import("./extensions/content/mercs/hooks.js"), import("./extensions/content/mercs/rules.js")]);
      for (const kind of Object.keys(AIDS)) {
        w.buffs.clear();
        Object.assign(m, { kind: KINDS[kind], aid: AIDS[kind], aidIn: 0, healIn: 0 });
        w.hp = w.stats.maxHp * .5;
        const plain = w.damageMultiplier();
        m.support(.01);
        const [shown] = w.activeBuffs();
        out[kind] = { stats: Object.keys(AIDS[kind].buffs).every(stat => w.buffValue(stat) === AIDS[kind].buffs[stat]), icon: !!testGame.buffIcon(w, shown.skill),
          tip: testGame.buffTip(w, shown.key).includes(AIDS[kind].name[1]), damage: w.damageMultiplier() / plain, hp: w.hp / w.stats.maxHp };
      }
      Object.assign(m, { kind: own, aid: ownAid });
      w.buffs.clear();
      return out;
    });
    say("support skills", JSON.stringify(aids));
    for (const [kind, aid] of Object.entries(aids)) assert.ok(aid.stats && aid.icon && aid.tip, kind);
    assert.ok(aids.mage.damage > 1.14 && aids.priest.damage > 1.11);
    assert.ok(aids.priest.hp > .57 && aids.mage.hp < .51, "only the priest heals");
    // Leaving and resuming the run, also from a save of when it could still fall.
    const resumed = await page.evaluate(async () => {
      const run = JSON.parse(JSON.stringify(testGame.world().snapshot()));
      Object.assign(run.mercenary, { hp: 0, down: 20, falls: 3 });
      Object.assign(run, { pendingLevelUps: 0, hand: null }); // 還沒選的升級續玩時會跳出選卡，這裡不測
      await testGame.leave();
      await testGame.resume(run);
      for (let i = 0; !testGame.world().mercenary && i < 200; i++) await new Promise(r => setTimeout(r, 50));
      const m = testGame.world().mercenary, dialog = document.querySelector("#npc-dialog:not(.hidden)");
      if (dialog) { console.log("dialog", dialog.textContent.trim().slice(0, 200)); dialog.classList.add("hidden"); }
      return [m.avatar.dead, m.avatar.view.visible, m.stance, document.querySelectorAll("#merc-hud").length];
    });
    assert.deepEqual(resumed, [false, true, "hunt", 1]);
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
    await page.waitForFunction(() => window.testGame && !document.querySelector("#sp-play")?.disabled, null, { timeout: 90000 });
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
    await fresh.evaluate(() => document.querySelector("#npc-dialog").classList.add("hidden"));
    await fresh.click("#btn-play");
    await fresh.locator("#charselect").waitFor({ state: "hidden" });
    await fresh.waitForFunction(() => testGame.plaza());
    await fresh.evaluate(() => testGame.open());
    await fresh.locator(".merc-slots").waitFor();
    await fresh.waitForTimeout(600);
    await fresh.shot("6-phone");
    await fresh.click(".merc-close");
    await depart(fresh);
    await fighting(fresh);
    await fresh.waitForFunction(() => testGame.world().mercenary);
    await fresh.waitForTimeout(2500);
    // Nothing may cover the two buttons on a narrow screen.
    for (const stance of ["guard", "hunt", "guard"]) {
      await fresh.click(`#merc-hud [data-stance="${stance}"]`, { timeout: 10000 });
      assert.equal(await fresh.evaluate(() => testGame.world().mercenary.stance), stance);
    }
    await fresh.shot("8-phone-battle");
    say("the exported save brings the mercenary and its gear to another browser");
    await Promise.all(browsers.splice(0).map(b => b.close()));
  }

  if (!only || only === "places") {
    const page = await person("Carol");
    await page.evaluate(() => testGame.enter("Carol", 99, { job: "assassin", jobLevel: 50 }));
    await page.waitForFunction(() => testGame.plaza()?.npcs.some(n => n.id === "mercenary"));
    assert.ok(!await page.evaluate(() => testGame.companion()), "nobody follows before hiring");
    await page.evaluate(() => testGame.open());
    await page.click('.merc-kind[data-kind="warrior"] button');
    await page.waitForFunction(() => testGame.companion()?.kind === "warrior");
    await page.click('.merc-slot[data-slot="weapon"]');
    await page.click('.merc-item[data-uid="m-sword"]');
    await page.click('.merc-choice [data-value="false"]');
    await page.waitForFunction(() => !testGame.companion());
    await page.click('.merc-choice [data-value="true"]');
    await page.waitForFunction(() => testGame.companion());
    await page.click(".merc-close");
    // It walks after the player and never leaves a second one behind.
    await page.keyboard.down("ArrowDown");
    await page.waitForTimeout(2500);
    await page.keyboard.up("ArrowDown");
    await page.waitForFunction(() => testGame.companion().gap < 90);
    assert.ok((await page.evaluate(() => testGame.companion())).side > 35, "beside the player, not behind");
    assert.equal((await page.evaluate(() => testGame.companion())).labels, 1);
    await page.waitForTimeout(500);
    await page.shot("6-plaza");
    await page.evaluate(() => testGame.southGate());
    await page.waitForFunction(() => testGame.companion(), null, { timeout: 60000 });
    await page.waitForTimeout(1500);
    await page.shot("7-south-gate");
    say("follows in the plaza and at the south gate; resting hides it");
    for (const name of ["prt_castle", "abyss_03", "dark_lord"]) {
      const stage = name === "dark_lord" ? await page.evaluate(() => testGame.darkLord) : name;
      await page.evaluate(stage => testGame.go(stage), stage);
      await page.waitForFunction(() => testGame.world()?.mercenary, null, { timeout: 60000 });
      // The trial starts once ten cards are picked.
      if (name === "dark_lord") await page.waitForFunction(() => {
        const w = testGame.world();
        w.god = true;
        if (w.state === "levelup") { const { god } = w; testGame.pick(w); w.god = god; }
        return w.state === "playing" && w.time > 0;
      }, null, { polling: 100 });
      const fight = await simulate(page, 40);
      assert.ok(fight.time > 30, `${name}: ${fight.state} at ${fight.time} s`);
      assert.ok(await page.evaluate(() => { const { mercenary: { avatar }, player } = testGame.world(); return Math.hypot(avatar.x - player.x, avatar.y - player.y) < 1100; }), name);
      if (name === "abyss_03") {
        const moved = await page.evaluate(() => {
          const w = testGame.world(), from = [w.player.x, w.player.y];
          Object.assign(w.raid.state, { floor: 1, floorAt: w.raid.state.time, moveAt: 0 });
          w.raid.enterFloor();
          const { avatar } = w.mercenary;
          return { floor: w.raid.floor, player: Math.hypot(w.player.x - from[0], w.player.y - from[1]), gap: Math.hypot(avatar.x - w.player.x, avatar.y - w.player.y) };
        });
        assert.ok(moved.floor === 1 && moved.player > 500 && moved.gap < 150, `it comes along to the next floor: ${JSON.stringify(moved)}`);
      }
      say(name, `damage ${Math.round(fight.merc)} vs ${Math.round(fight.player)}, ${fight.state} at ${fight.time | 0} s`);
      await page.waitForTimeout(500);
      await page.shot(`8-${name}`);
      await page.evaluate(() => testGame.leave());
      await page.waitForFunction(() => testGame.companion());
    }
    await page.evaluate(() => testGame.go("mvp_arena"));
    await page.getByText("這個關卡不能帶傭兵。").first().waitFor();
    say("fights in the castle and solo raids, and says so where it can't");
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
    // How much of the player's damage each kind really deals. A measuring stick, not a test:
    //   node tests/content-mercs-browser.mjs balance <stage number> <job> <level> <gear level> [kinds] [bare]
    const page = await person("Balance"), [, , , at = 0, job = "swordsman", level = 20, ilvl = 12, kinds = "none,warrior,mage,archer,thief,priest", bare] = process.argv;
    const stages = await page.evaluate(() => testGame.stages());
    for (const kind of kinds.split(",")) {
      const setup = { stage: stages[at][0], job, level: +level, ilvl: +ilvl, kind: kind === "none" ? null : kind, bare: !!bare };
      const { gear } = await page.evaluate(o => testGame.trial(o), setup);
      let last = { merc: 0, player: 0 };
      const shares = [];
      for (let i = 0; i < 4; i++) {
        const r = await page.evaluate(() => testGame.fight(75));
        shares.push(((r.merc - last.merc) / Math.max(1, r.player - last.player)).toFixed(2));
        last = r;
      }
      say(`${stages[at]} ${job} ${kind} [${gear.length}] share by 75 s: ${shares.join(" ")}; overall ${(last.merc / last.player).toFixed(2)}`, JSON.stringify(last));
      await page.evaluate(() => testGame.leave());
    }
  }
  if (only === "merge") {
    // The same fight with and without merging. Kills must not drop much; bodies should.
    const page = await person("Merge"), [, , , at = 8, job = "knight", level = 90, ilvl = 80, above = 60] = process.argv;
    const stages = await page.evaluate(() => testGame.stages());
    for (const merge of [false, true]) {
      await page.evaluate(o => testGame.trial(o), { stage: stages[at][0], job, level: +level, ilvl: +ilvl, merge, above: +above });
      let last;
      for (let i = 0; i < 4; i++) last = await page.evaluate(() => testGame.fight(75));
      say(`${stages[at]} merge ${merge}`, JSON.stringify(last), await page.evaluate(() => JSON.stringify(testGame.world().enemies.filter(e => e.merged > 1).map(e => [e.def.id, e.merged]).slice(0, 12))));
      await page.evaluate(() => testGame.leave());
    }
  }
  assert.deepEqual(errors, []);
  say("PASS");
} finally {
  await Promise.all(browsers.map(b => b.close().catch(() => {})));
  relay.close();
  server.kill();
}
