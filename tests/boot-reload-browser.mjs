// 每次開站玩家只看到一段連續的載入畫面：進度不倒退、遮罩中途不消失，自動重整最多一次。
// 用法：node tests/boot-reload-browser.mjs [--ref <commit>] [情境名稱的一部分…]；--ref 用那個 commit 的程式跑（對照組）。
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { chromium } from "playwright";
import { openBootServer } from "./helpers/boot-server.mjs";
import { openStageLab } from "./helpers/stage-lab.mjs";

const args = process.argv.slice(2), at = args.indexOf("--ref"), ref = at < 0 ? undefined : args.splice(at, 2)[1];
const BEFORE = "c4a32ebf"; // 修正前的最後一版
const chrome = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const server = await openBootServer(), { state } = server;
const versions = await Promise.all([1, 2, 3].map(id => server.version(id, ref)));
const wait = ms => new Promise(done => setTimeout(done, ms));
let browser;

// 每一格畫面記下遮罩、進度與首次繪製，換頁也接著記。
function probe() {
  if (top !== self) return;
  let last = "", added = 0;
  const cover = () => document.getElementById("boot-cover");
  new MutationObserver((_, watch) => { if (cover()) { added = performance.now(); watch.disconnect(); } }).observe(document, { childList: true, subtree: true });
  const look = () => {
    const c = cover(), play = document.getElementById("sp-play"), bar = c?.querySelector("i");
    const row = {
      build: document.querySelector('meta[name="t-build"]')?.content ?? "", page: Math.round(performance.timeOrigin),
      cover: !!c && !c.classList.contains("done"), stopped: !!document.getElementById("boot-stop"), text: c?.innerText.replace(/\s+/g, " ").trim() ?? "",
      bar: bar ? Number(/scaleX\(([\d.]+)\)/.exec(bar.style.transform)?.[1] ?? .04) : null,
      ready: !!play && !play.disabled, body: !!document.body, added,
      paint: performance.getEntriesByType("paint")[0]?.startTime ?? null,
    };
    const key = JSON.stringify({ ...row, added: 0 });
    if (key !== last) { last = key; window.__row?.(row); }
    requestAnimationFrame(look);
  };
  look();
}

async function visitor(options = {}) {
  const context = await browser.newContext({ viewport: { width: 1000, height: 700 }, locale: "zh-TW", ...options });
  const seen = new Map();
  await context.exposeBinding("__row", ({ page }, row) => seen.get(page)?.push({ ...row, t: Date.now() }));
  await context.addInitScript(probe);
  return {
    context,
    /** 開一個分頁，等到可以開始（或停在說明畫面），再多看 stay 毫秒有沒有又重整。 */
    async open({ stay = 7000, until, limit = 90000, close = true } = {}) {
      const page = await context.newPage(), rows = [], visit = { page, rows, errors: [], get loads() { return new Set(rows.map(row => row.page)).size; } };
      seen.set(page, rows);
      page.on("pageerror", error => visit.errors.push(error.message));
      await page.goto(server.url, { waitUntil: "commit" }).catch(() => {});
      const settled = until ?? (row => row.stopped || row.ready && !row.cover);
      for (let left = limit; !rows.some(settled); left -= 100) { if (left < 0) throw new Error("沒有開好：" + JSON.stringify(rows.at(-1))); await wait(100); }
      visit.settled = rows.at(-1);
      await wait(stay);
      visit.build = rows.at(-1).build;
      visit.log = await page.evaluate(() => JSON.parse(localStorage.getItem("ro-survivors.reload-log") ?? "[]").map(row => row.reason + ":" + row.result)).catch(() => []);
      if (close) await page.close();
      return visit;
    },
    /** 第一次開站，並等離線快取裝好。 */
    async install() {
      const visit = await this.open({ stay: 0, close: false });
      await visit.page.waitForFunction(() => navigator.serviceWorker.controller, undefined, { timeout: 90000, polling: 200 });
      await visit.page.close();
      return visit;
    },
    close: () => context.close(),
  };
}

function check(visit, { loads = 1, text = "" } = {}) {
  const { rows } = visit, problems = [];
  if (visit.loads > loads) problems.push(`載入 ${visit.loads} 次（上限 ${loads}）`);
  let gone = false, bar = 0, page = rows[0].page, back = false;
  for (const row of rows) {
    if (row.page !== page) { page = row.page; if (gone) back = true; }
    if (row.cover) { if (gone) back = true; if (row.bar !== null) { if (row.bar < bar - .005) problems.push(`進度倒退 ${bar.toFixed(2)}→${row.bar.toFixed(2)}`); bar = Math.max(bar, row.bar); } }
    else if (row.added) gone = true;
    if (row.paint !== null && row.added && row.paint < row.added - 1) problems.push("遮罩之前先畫了空白");
  }
  if (back) problems.push("遮罩消失後又重新載入");
  if (text && !rows.some(row => row.text.includes(text))) problems.push("沒有出現「" + text + "」");
  assert.deepEqual([...new Set(problems)], []);
}
const report = visit => `載入 ${visit.loads} 次、版本 ${visit.build}${visit.log?.length ? "、紀錄 " + visit.log : ""}`;

const scenarios = {
  async "第一次開、再開"(v) {
    const first = await v.install(); check(first);
    const again = await v.open(); check(again);
    return `${report(first)}；再開 ${report(again)}`;
  },
  async "更新後第一次開"(v) {
    await v.install(); server.deploy(versions[1]);
    const visit = await v.open(); check(visit, { loads: 2, text: "更新中" }); assert.equal(visit.build, "2");
    const again = await v.open({ stay: 3000 }); check(again);
    return `${report(visit)}；再開 ${report(again)}`;
  },
  async "連跳兩版"(v) {
    await v.install(); server.deploy(versions[1]);
    // 第一次換版的重整剛完成，又換了一版。
    const swap = setInterval(() => { if (state.requests.includes("index.html")) { clearInterval(swap); setTimeout(() => server.deploy(versions[2]), 2500); } }, 20);
    state.requests.length = 0;
    const visit = await v.open({ stay: 12000 }); check(visit, { loads: 2 }); clearInterval(swap);
    const next = await v.open(); check(next, { loads: 2 }); assert.equal(next.build, "3");
    return `${report(visit)}；下次 ${report(next)}`;
  },
  async "慢速網路更新"(v) {
    await v.install(); server.deploy(versions[1]); state.rate = 400; state.lag = 150;
    const visit = await v.open({ stay: 15000 }); check(visit, { loads: 2 });
    state.rate = state.lag = 0; const next = await v.open(); check(next, { loads: 2 }); assert.equal(next.build, "2");
    return `${report(visit)}；下次 ${report(next)}`;
  },
  async "兩個分頁"(v) {
    await v.install(); const other = await v.open({ close: false, stay: 3000 }); server.deploy(versions[1]);
    const visit = await v.open(); check(visit, { loads: 2 });
    assert.equal(other.loads, 1, "停在標題的另一個分頁不自動重整");
    return `${report(visit)}；另一頁 ${report(other)}`;
  },
  async "更新下載到一半斷線"(v) {
    await v.install(); server.deploy(versions[1]); state.rate = 1500;
    let seen = 0; state.handle = name => { if (name.endsWith(".js") && name !== "sw.js" && ++seen > 60) state.down = true; };
    const visit = await v.open(); check(visit); assert.equal(visit.build, "1");
    return report(visit);
  },
  async "部署新舊檔混雜"(v) {
    await v.install(); server.deploy(versions[1]);
    // CDN 的節點有的已換新、有的還是舊的，每幾秒連到不同的節點。
    const from = Date.now(); state.handle = () => versions[1 - Math.floor((Date.now() - from) / 4000) % 2];
    const visit = await v.open({ stay: 25000 }); check(visit, { loads: 2 });
    return report(visit);
  },
  async "只有舊檔可拿"(v) {
    await v.install();
    state.handle = name => versions[name === "sw.js" ? 1 : 0];
    const visit = await v.open(); check(visit); assert.equal(visit.build, "1");
    return report(visit);
  },
  async "接過 Google 雲端"(v) {
    await v.context.addInitScript(() => localStorage.setItem("ro-survivors.drive.v1", '{"used":true,"tries":0}'));
    await v.install(); state.google = 0;
    const visit = await v.open(); check(visit, { loads: 2 }); assert.equal(state.google, 1);
    return report(visit);
  },
  async "接過 Google 雲端又遇到更新"(v) {
    await v.context.addInitScript(() => localStorage.setItem("ro-survivors.drive.v1", '{"used":true,"tries":0}'));
    await v.install(); server.deploy(versions[1]); state.google = 0;
    const visit = await v.open({ stay: 12000 }); check(visit, { loads: 2 }); assert.equal(visit.build, "2"); assert.equal(state.google, 1);
    return report(visit);
  },
  async "WebGL 遺失"(v) {
    await v.install();
    const visit = await v.open({ close: false, stay: 500 });
    await visit.page.evaluate(() => document.querySelector("#stage canvas").dispatchEvent(new Event("webglcontextlost", { bubbles: true })));
    await wait(9000); check(visit);
    assert.match(await visit.page.locator("#boot-stop").innerText(), /顯示畫面中斷/);
    const again = visit.page.waitForNavigation(); await visit.page.locator("#boot-stop button").click(); await again;
    await visit.page.waitForFunction(() => !document.getElementById("sp-play").disabled);
    return "停下來說明原因，按重試後回到遊戲";
  },
  async "戰鬥中 WebGL 遺失、選項頁紀錄"() {
    const lab = await openStageLab({ hook: "\nlab.openOptions=()=>{ki='graphics';As('options').classList.remove('hidden');du();};" });
    try {
      const pages = []; lab.page.on("domcontentloaded", () => pages.push(1));
      const battle = await lab.page.evaluate(async () => {
        const hero = lab.hero("gl", []);
        await lab.Zi(lab.st(hero.id), undefined, { ...lab.An, bank: 1 }, "payon");
        const w = lab.world(); await w.world3d.whenReady(); w.god = true;
        document.querySelector("#stage canvas").dispatchEvent(new Event("webglcontextlost", { bubbles: true }));
        await new Promise(done => setTimeout(done, 5000));
        const time = w.time; await new Promise(done => setTimeout(done, 1000));
        return { state: w.state, frozen: w.time === time, stop: document.getElementById("boot-stop")?.innerText ?? "" };
      });
      assert.equal(battle.state, "paused"); assert.ok(battle.frozen); assert.match(battle.stop, /重試/); assert.equal(pages.length, 0, "戰鬥中不自動重整");
      const shown = await lab.page.evaluate(() => {
        document.getElementById("boot-stop").remove();
        localStorage.setItem("ro-survivors.reload-log", JSON.stringify(Array.from({ length: 20 }, (_, i) => ({ at: Date.now(), reason: i ? "update" : "<b>x", result: "reload", version: "v" + i }))));
        roBoot.leave("webgl"); // 載入畫面已收掉：擋下並留紀錄
        const rows = roBoot.log(); lab.openOptions();
        const box = document.querySelector("[data-reload-log]"); if (box) box.open = true;
        return { count: rows.length, last: [rows.at(-1).reason, rows.at(-1).result], text: box?.innerText ?? "", items: box?.querySelectorAll("li").length };
      });
      assert.equal(shown.count, 20); assert.deepEqual(shown.last, ["webgl", "blocked"]); assert.equal(shown.items, 20);
      assert.match(shown.text, /自動重新載入紀錄/); assert.match(shown.text, /顯示畫面中斷（已擋下）/); assert.match(shown.text, /換新版/);
      if (process.env.SHOT) await lab.page.screenshot({ path: process.env.SHOT });
    } finally { await lab.close(); }
    return "暫停並等玩家按重試；紀錄最多 20 筆，選項頁看得到";
  },
  async "有一支程式下載失敗"(v) {
    let bad = true; state.handle = (name, request) => { // 重新抓得到，但這一頁已經載入失敗
      if (name !== "standalone-friends.js") return server.current();
      if (request.headers["sec-fetch-dest"] === "empty") bad = false;
      return bad ? false : server.current();
    };
    const visit = await v.open(); check(visit, { loads: 2 });
    return report(visit);
  },
  async "離線開站"(v) {
    await v.install(); state.down = true;
    const visit = await v.open(); check(visit);
    return report(visit);
  },
  async "從修正前的版本換過來"(v) {
    server.deploy(await server.version(1, BEFORE)); await v.install(); server.deploy(versions[1]);
    const visit = await v.open(), again = await v.open(); check(again);
    return `${report(visit)}；再開 ${report(again)}`;
  },
  async "從修正前的版本換過來，接過 Google 雲端"(v) {
    await v.context.addInitScript(() => localStorage.setItem("ro-survivors.drive.v1", '{"used":true,"tries":0}'));
    server.deploy(await server.version(1, BEFORE)); await v.install(); server.deploy(versions[1]); state.google = 0;
    const visit = await v.open({ stay: 15000 }), again = await v.open(); check(again, { loads: 2 });
    return `${report(visit)}；再開 ${report(again)}`;
  },
};

const chosen = Object.entries(scenarios).filter(([name]) => !args.length || args.some(arg => name.includes(arg)));
let failed = 0;
try {
  browser = await chromium.launch({ ...existsSync(chrome) ? { executablePath: chrome } : {}, headless: true, args: ["--enable-unsafe-swiftshader", "--mute-audio", "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1"] });
  for (const [name, run] of chosen) {
    Object.assign(state, { rate: 0, lag: 0, down: false, handle: null }); state.requests.length = 0;
    server.deploy(versions[0]);
    const v = await visitor();
    try { console.log(`過　${name}：${await run(v)}`); }
    catch (error) { failed++; console.log(`紅　${name}：${error.message.split("\n").filter(line => /[^\s+\-\[\],]/.test(line)).join(" ").slice(0, 400)}`); }
    finally { await v.close(); }
  }
} finally { await browser?.close(); await server.close(); }
console.log(failed ? `FAIL ${failed}/${chosen.length}` : `PASS ${chosen.length}`);
process.exit(failed ? 1 : 0);
