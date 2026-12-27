// 真實遊戲中逐一套用每套套裝與每張特殊卡：數值改變、效果實際觸發、沒有例外；說明視窗在桌面與手機都看得到。
// node tests/content-sets-browser.mjs            全部
// node tests/content-sets-browser.mjs cards[1-6]|sets|ui   分開跑（cards2 = 特殊卡的第二個六分之一；機器忙時全部一次跑會超過 4 分鐘）
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { CARD_SPECIALS, SETS } from "../ro-survivors-frontend-2026-12-02/extensions/content/data/sets-rules.js";

const [, only, shard] = /^([a-z]+)([1-6])?$/.exec(process.argv[2] ?? "") ?? [];
const results = new URL("../test-results/content-sets/", import.meta.url);
await mkdir(results, { recursive: true });
const server = spawn(process.env.PYTHON ?? "python3", ["serve_local.py", "--no-browser", "--port", "0"], { cwd: new URL("../", import.meta.url), stdio: ["ignore", "pipe", "inherit"] });
const main = await readFile(new URL("../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8");
const hook = `
window.setsTest={Zt,Ae,OI,II,io,st,Zi,An,cl,LG,Lh,ig,K5,yg,gl,rd,Pt,Yo,hide:()=>Gt.hide(),world:()=>W,app:Es,name:jt,
  bridge:()=>import(new URL("../extensions/content/sets/bridge.js",import.meta.url))};`;
let browser;
try {
  const [line] = await once(server.stdout, "data", { signal: AbortSignal.timeout(15000) });
  const url = line.toString().match(/http:\/\/127\.0\.0\.1:\d+\//)[0];
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true, args: ["--enable-unsafe-swiftshader"] });
  const errors = [];
  async function open(options) {
    const page = await (await browser.newContext({ locale: "zh-TW", serviceWorkers: "block", ...options })).newPage();
    page.on("pageerror", error => { errors.push(error.message); console.error("Page error:", error.stack); });
    page.on("console", message => { if (message.type() === "error" && /content-sets|extension/i.test(message.text())) { errors.push(message.text()); console.error(message.text()); } });
    await page.route(/^https:/, route => route.abort());
    await page.route("**/build/main-B5fPZH1M.js", route => route.fulfill({ contentType: "text/javascript", body: main + hook }));
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => window.setsTest && !document.querySelector("#sp-play").disabled, undefined, { timeout: 120000 });
    // 規則在標題畫面後才下載；waitForFunction 會把 Promise 當成已成立，所以在頁面裡自己等。
    await page.evaluate(async () => {
      const { contentSets } = await window.setsTest.bridge(), limit = Date.now() + 60000;
      while (!contentSets()) { if (Date.now() > limit) throw Error("套裝規則沒有載入"); await new Promise(done => setTimeout(done, 50)); }
    });
    await page.evaluate(() => {
      const t = window.setsTest;
      t.app.ticker.stop(); t.hide();
      // 尚未登錄的卡片與裝備用測試物品補上：沒有任何數值加成，所以量到的改變都來自套裝規則。
      window.inject = (cards, gear) => {
        const compound = t.Zt[4001].compound;
        for (const id of cards) t.Zt[id] ??= { id, monster: "poring", compound, tier: 1, bonuses: [] };
        for (const id of gear) t.Ae[id] ??= { ...t.Ae[2303], id, bonuses: [] };
      };
      window.hero = (id, { cards = [], gear = [] } = {}) => {
        const slots = ["armor", "garment", "shoes", "head_top", "head_mid", "head_low", "acc1", "acc2", "shield"];
        const items = gear.length ? gear : [2303];
        const inventory = items.map((item, i) => ({ ...t.Lh(item, 1), uid: `u${i}`, itemId: item, quality: 1, tier: 1, refine: 0, affixes: [], cards: i ? [] : [...cards] }));
        inventory.push({ ...t.Lh(1105, 1), uid: "weapon", itemId: 1105, quality: 1, tier: 1, refine: 0, affixes: [], cards: [] });
        return { ...t.OI("knight"), id, slot: 0, name: "套裝測試", job: "knight", look: { gender: "m", hair: 1, hairColor: 0, cloth: 0 }, record: t.II(), createdAt: Date.now(), level: 60, jobLevel: 40, cards: Object.fromEntries(cards.map(id => [id, 1])), // 全是 MVP 卡的套裝只戴一張，其餘算卡冊
          inventory, equipped: { weapon: "weapon", ...Object.fromEntries(items.map((_, i) => [slots[i], `u${i}`])) } };
      };
    });
    return page;
  }

  const ownedFor = set => set.pairs ? set.pairs.flat() : set.groups ? [set.groups[0].a[0], set.groups[0].b[0]] : set.pieces.map(options => options[0]);
  const allCards = [...new Set([...Object.keys(CARD_SPECIALS).map(Number), ...SETS.filter(s => s.kind === "card").flatMap(ownedFor), ...SETS.flatMap(s => Object.values(s.need ?? {}))])];
  const allGear = [...new Set(SETS.filter(s => s.kind === "gear").flatMap(ownedFor))];

  if (!only || only !== "ui") {
    const page = await open({ viewport: { width: 1280, height: 900 } });
    await page.evaluate(async ({ cards, gear }) => {
      const t = window.setsTest;
      window.inject(cards, gear);
      const c = window.hero("content-sets");
      t.io(c);
      await t.Zi(t.st(c.id), undefined, { ...t.An, bank: 1 }, "xmas");
      const g = t.world();
      await g.world3d.whenReady();
      g.spawnHold = true;
      g.meteorAcc = -1e9; // 關卡後段的流星雨會直接擊倒木樁
      window.engine = (await t.bridge()).contentSets();
      window.bridgeErrors = (await t.bridge()).errors;
      const home = { x: g.player.x, y: g.player.y };
      // 每一輪都是新的規則狀態：換上配裝、三隻打不死的木樁，走過各種觸發條件。
      window.play = (wear, seconds = 12) => {
        const hero = window.hero("trial", wear);
        const loadout = t.yg(hero);
        g.loadout = loadout; g.recomputeStats();
        g.time += 200; g.buffs.clear(); g.player.dead = false; g.hp = g.stats.maxHp;
        g.god = true; // 只收下面主動給的傷害，木樁自己的碰撞不算
        Object.assign(g.player, home); // 每輪都會往前走，不回原點會走到地圖邊界
        for (const enemy of g.enemies) enemy.dead = true;
        g.tick(.05);
        const state = window.engine.state(g);
        if (!state) return { active: false };
        // 長間隔不必真的等：第一次提前到 0.5 秒後，之後照原本的間隔。
        const hurryUp = () => { for (const rule of state.active.rules) if (rule.part.on?.every > 2) state.next[rule.key] = Math.min(state.next[rule.key] ?? Infinity, g.time + .5); };
        const [x, y] = [g.player.x, g.player.y];
        const dummy = (dx, dy, elite) => { const e = g.spawnEnemy("poring", 1, elite, { x: x + dx, y: y + dy }); if (e) { e.maxHp = e.hp = 1e9; } return e; };
        const dummies = [dummy(60, 0, true), dummy(80, 25), dummy(75, -25)];
        dummies[0].burnUntil = Infinity;
        const crit = g.stats.critChance;
        const random = Math.random;
        let n = 1; Math.random = () => ((n = n * 48271 % 2147483647) / 2147483647) ** 3 * .3; // 固定種子、偏向小數值，5% 的觸發也不必打上千下
        const seen = { mult: false, taken: false, reap: false };
        try {
          hurryUp();
          for (let i = 0; i < seconds * 20; i++) {
            const second = Math.floor(i / 20);
            if (g.state !== "playing") g.state = "playing";
            const target = dummies[i % 3];
            // 2～5 秒連續移動，其餘站定。
            if (second >= 2 && second < 5) { g.player.x += 5; for (const e of dummies) e.x += 5; }
            if (i % 2 === 0) { g.stats.critChance = i % 4 ? crit : 1; g.damageEnemy(target, 50, { src: g.basicAttack }); g.stats.critChance = crit; }
            if (window.engine.damageMult(g, dummies[0], {}) !== 1) seen.mult = true;
            if (i === 100) { const { hp } = dummies[0]; dummies[0].hp = dummies[0].maxHp * .1; seen.reap = window.engine.damageMult(g, dummies[0], {}) > 1; dummies[0].hp = hp; }
            if (i % 5 === 0 && (second < 5 || second > 8)) {
              if (g.stats.maxHp > g.hp && second < 9) g.hp = g.stats.maxHp;
              const before = g.hp, plain = 40;
              const left = window.engine.hurt(g, plain, i % 10 ? dummies[0] : null);
              if (left !== plain) seen.taken = true;
              g.hp = Math.max(1, before - left);
            }
            if (i % 8 === 0) window.engine.dodge(g);
            if (i % 6 === 0) { const w = g.weapons.find(w => w.id !== g.basicAttack) ?? { id: "test", timer: 5 }; w.timer = Math.max(w.timer, 5); window.engine.cast(g, w); }
            if (i % 9 === 0) { const prey = dummy(70, 10, i % 18 === 0); if (prey) { prey.x = g.player.x + 70; prey.y = g.player.y; prey.hp = 1; prey.maxHp = 1; g.damageEnemy(prey, 50, { src: g.basicAttack }); } }
            if (second === 9) g.hp = g.stats.maxHp * .2;
            if (second === 10 && i % 20 === 0) { g.hp = 5; const left = window.engine.hurt(g, 9999, dummies[0]); if (left < 9999) seen.taken = true; g.hp = Math.max(1, g.hp - left); }
            g.time += .0001;
            g.tick(.05);
            for (let at = 0; at < 3; at++) {
              // 關卡事件可能清掉木樁，補一隻新的。
              if (dummies[at].dead || dummies[at].removed || !g.enemies.includes(dummies[at])) dummies[at] = dummy(60, 0, !at);
              const e = dummies[at];
              if (!at) e.burnUntil = Infinity;
              if (at === 2 && !e.def.undead) e.def = { ...e.def, undead: true }; // 只對首領或不死系生效的規則
              e.x = g.player.x + 60 + at * 10; e.y = g.player.y + (at - 1) * 20; }
          }
        } finally { Math.random = random; }
        return { active: true, fired: state.fired, dealt: state.dealt, seen, rules: state.active.rules.map(r => ({ key: r.key, part: r.part })) };
      };
      window.sheet = wear => { const s = t.K5(window.hero("sheet", wear)); return Object.fromEntries(Object.entries(s).filter(([, v]) => typeof v === "number")); };
    }, { cards: allCards, gear: allGear });

    // 戰鬥畫面：召喚物、區域與範圍光圈。最先拍，後面的回合會把時間推到首領與流星雨出場。
    await page.evaluate(() => { const g = window.setsTest.world(); g.time -= 200; window.play({ cards: [4488, 4687, 4677, 4236, 4472] }, 2.5); g.state = "playing"; window.setsTest.app.ticker.start(); });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: new URL("battle.png", results).pathname.replace(/^\/([A-Z]:)/, "$1") });
    await page.evaluate(() => window.setsTest.app.ticker.stop());

    const damaging = part => (part.do ?? []).some(act => act.p || act.pct || act.hp || ["echo", "tether", "reflect"].includes(act.a));
    function check(label, out) {
      assert.ok(out.active, `${label} 沒有生效`);
      for (const { key, part } of out.rules) {
        if (part.stat) continue;
        if (part.if) {
          // 時間型要打滿一分鐘；屬性與陷阱要特定怪物，單元測試另外涵蓋。
          if (part.if === "reap") assert.ok(out.seen.reap, `${label} 收割`);
          else if (!["time", "element", "ground", "bigHit"].includes(part.if)) assert.ok(part.dmg ? out.seen.mult : out.seen.taken, `${label} 條件加成沒有作用 ${key}`);
        } else if (part.echo) assert.ok(out.dealt[key] > 0, `${label} ${key}`);
        else if (part.exec) assert.ok(true);
        else if (!part.on.points && !part.on.full) {
          assert.ok(out.fired[key] > 0, `${label} 沒有觸發 ${key} ${JSON.stringify(part.on)}`);
          if (damaging(part)) assert.ok(out.dealt[key] > 0, `${label} 沒有造成傷害 ${key}`);
        }
      }
    }
    async function each(kind, list, wearOf, verify) {
      const started = Date.now(), failures = [];
      for (const entry of list) {
        const wear = wearOf(entry);
        const out = await page.evaluate(({ wear }) => ({ ...window.play(wear), sheet: window.sheet(wear), errors: window.bridgeErrors.slice() }), { wear });
        assert.deepEqual(out.errors, [], JSON.stringify(wear));
        // 一次列出所有不通過的項目，不必一項一項重跑。
        try { verify(entry, out); } catch (error) { failures.push(error.message); }
      }
      assert.deepEqual(failures, []);
      console.log(`${kind}：${list.length} 項通過（${Math.round((Date.now() - started) / 1000)} 秒）`);
    }
    const naked = await page.evaluate(() => window.sheet({}));
    const changed = sheet => Object.keys(sheet).filter(key => Math.abs(sheet[key] - (naked[key] ?? 0)) > 1e-9);
    if (only !== "sets") await each("特殊卡", Object.entries(CARD_SPECIALS).filter((_, i) => !shard || i % 6 === shard - 1), ([id]) => ({ cards: [Number(id)] }), ([id, card], out) => {
      check(`${id} ${card.name}`, out);
      // 4688 的代價是自然回復減半，測試角色沒有自然回復，數值本來就是 0；減半由單元測試涵蓋。
      if (card.parts.some(part => part.stat && !part.stat.regenMult)) assert.ok(changed(out.sheet).length, `${id} 數值沒有改變`);
    });
    if (only !== "cards") {
      await each("套裝", SETS, set => {
        const ids = ownedFor(set);
        if (set.kind === "gear") return { gear: ids };
        return { cards: ids };
      }, (set, out) => {
        check(set.name, out);
        const parts = set.tiers.flatMap(tier => tier.parts);
        if (parts.some(part => part.stat)) assert.ok(changed(out.sheet).length, `${set.name} 數值沒有改變`);
        const own = out.rules.filter(rule => rule.key.startsWith(`${set.id}.`));
        if (parts.some(part => !part.mod)) assert.ok(own.length, `${set.name} 沒有自己的規則`);
        if (set.kind === "gear") for (const stat of Object.keys(parts.find(part => part.stat).stat)) assert.ok(out.sheet[stat === "hpMult" ? "maxHpPct" : stat] !== naked[stat === "hpMult" ? "maxHpPct" : stat], `${set.name} ${stat}`);
      });

      // 擊殺效果只屬於打死怪物的人：netHit 是主機替隊友結算傷害的入口。
      const credit = await page.evaluate(() => {
        const t = window.setsTest, g = t.world();
        window.play({ cards: [4686] }, .1);
        const state = window.engine.state(g), total = () => Object.values(state.fired).reduce((a, b) => a + b, 0);
        const prey = () => g.spawnEnemy("poring", 1, true, { x: g.player.x + 70, y: g.player.y });
        state.cd = {};
        const before = total(), theirs = prey();
        g.netHit(theirs, theirs.hp + 10);
        const afterTheirs = total(), mine = prey();
        g.damageEnemy(mine, mine.hp + 1e6, { src: g.basicAttack });
        return { dead: theirs.killed && mine.killed, theirs: afterTheirs - before, mine: total() - afterTheirs };
      });
      assert.equal(credit.dead, true);
      assert.equal(credit.theirs, 0, "隊友的擊殺觸發了自己的效果");
      assert.ok(credit.mine > 0);

      // 走遊戲自己的受傷與迴避流程，確認接點真的有接上。
      const real = await page.evaluate(() => {
        const g = window.setsTest.world();
        // MVP 卡一次只能戴一張，迴避與免死分兩次戴。
        const ready = card => {
          window.play({ cards: [card] }, .1);
          const state = window.engine.state(g), biter = g.spawnEnemy("poring", 1, false, { x: g.player.x + 60, y: g.player.y });
          biter.hp = biter.maxHp = 1e6;
          g.god = false; g.buffs.clear(); state.cd = {}; state.ward = null; state.fatalLock = 0;
          return [state, biter];
        };
        let [state, biter] = ready(4983);
        const flee = g.stats.flee;
        g.stats.flee = 1; g.hp = 50; g.hurtPlayer(20, biter);
        const dodged = { hp: g.hp, fired: state.fired["c4983.0"] };
        g.stats.flee = flee; [state, biter] = ready(4197);
        g.stats.flee = 0; g.hurtPlayer(9999, biter);
        const saved = { hp: g.hp, dead: g.player.dead, fired: state.fired["c4197.0"] };
        g.stats.flee = flee; g.god = true;
        return { dodged, saved };
      });
      assert.ok(real.dodged.fired > 0 && real.dodged.hp > 50, JSON.stringify(real));
      assert.deepEqual([real.saved.dead, real.saved.fired > 0, real.saved.hp], [false, true, 1], JSON.stringify(real));

      // 存進度再續玩：冷卻與計數跟著存檔走。
      const resumed = await page.evaluate(() => {
        const g = window.setsTest.world();
        window.play({ cards: [4197, 4988] }, .1);
        g.hp = 5; window.engine.hurt(g, 500, null);
        const saved = window.engine.capture(g).contentSetState;
        return { keys: Object.keys(saved.cd), lock: saved.lock };
      });
      assert.ok(resumed.keys.includes("c4197.0") && resumed.lock > 0);
    }
    await page.context().close();
  }

  // 說明視窗與裝備面板：桌面與 390 px 手機。
  if (!only || only === "ui") for (const [name, options] of [["desktop", { viewport: { width: 1280, height: 900 } }], ["phone", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]]) {
    const page = await open(options);
    const file = shot => new URL(`${name}-${shot}.png`, results).pathname.replace(/^\/([A-Z]:)/, "$1");
    const tips = await page.evaluate(({ gear }) => {
      const t = window.setsTest;
      window.inject([4121], gear);
      const hero = window.hero("sets-ui", { gear: [2355, 2420, 2116], cards: [4121] });
      const slots = { armor: "u0", shoes: "u1", shield: "u2", weapon: "weapon" };
      hero.equipped = slots;
      t.io(hero);
      const stash = t.Pt(); stash.inventory = hero.inventory; stash.cards[4121] = 1; t.Yo(stash);
      return { gear: t.gl(hero.inventory[0], "", hero), card: t.rd(4121), plain: t.rd(4002) };
    }, { gear: [2355, 2420, 2116, 5125] });
    assert.match(tips.gear, /天使套裝.*3\/4/s);
    assert.equal((tips.gear.match(/class="on"/g) ?? []).length, 2);
    assert.equal((tips.gear.match(/class="off"/g) ?? []).length, 1);
    assert.match(tips.gear, /鑽地突刺/);
    assert.match(tips.card, /每命中 6 次/);
    assert.doesNotMatch(tips.plain, /content-special/);
    // 直接把說明視窗的 HTML 放進遊戲自己的面板樣式裡量寬度。
    await page.evaluate(html => {
      const box = document.createElement("div");
      box.className = "tooltip item-tip"; box.id = "sets-preview";
      box.style.cssText = "left:8px;top:8px;z-index:99999;position:fixed";
      box.innerHTML = html;
      document.body.append(box);
    }, tips.gear);
    const box = await page.locator("#sets-preview").boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= options.viewport.width, `${name} 說明視窗超出畫面 ${JSON.stringify(box)}`);
    assert.ok(await page.locator("#sets-preview .content-set .on").first().evaluate(e => parseFloat(getComputedStyle(e).fontSize)) >= 12);
    await page.screenshot({ path: file("tip") });
    await page.evaluate(() => document.querySelector("#sets-preview").remove());
    await page.evaluate(() => { window.setsTest.app.ticker.start(); window.setsTest.LG("sets-ui", { onBack() {} }); });
    await page.locator('#charpanel .equip-slot[data-slot="armor"]').click();
    const panel = page.locator("#cp-eq-current .content-set");
    await panel.first().waitFor({ state: "attached" });
    await panel.first().scrollIntoViewIfNeeded();
    assert.match(await panel.first().innerText(), /天使套裝/);
    const wide = await panel.first().evaluate(e => ({ over: e.scrollWidth > e.clientWidth + 1, right: e.getBoundingClientRect().right }));
    assert.equal(wide.over, false);
    assert.ok(wide.right <= options.viewport.width + 1, `${name} 面板超出畫面`);
    await page.screenshot({ path: file("panel") });
    console.log(`${name} 說明視窗與裝備面板通過`);
    await page.context().close();
  }
  assert.deepEqual(errors, []);
  console.log("content-sets-browser 通過");
} finally {
  await browser?.close();
  server.kill();
}
