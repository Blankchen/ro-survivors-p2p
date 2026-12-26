// 玩家在普隆德拉裡掛著時部署新版：版本號沒改也要跳「有新版」，按下重新載入後真的換成新版。
// 舊版用修正前的寫法（RELEASE 只有版本號），確認已經開著舊版的玩家也收得到。
import { strict as assert } from "node:assert";
import { spawn, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync, createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
const repo = fileURLToPath(new URL("../", import.meta.url)), game = join(repo, "ro-survivors-frontend-2026-12-02"), temp = mkdtempSync(join(tmpdir(), "ro-update-")), MAIN = "build/main-B5fPZH1M.js";
const lab = readFileSync(join(repo, "tests/helpers/jobs-lab.mjs"), "utf8").match(/^function lab\(\) \{[\s\S]*?^\}/m)[0];
let root = game, sw = "", main = "", browser, profile;
const sleep = ms => new Promise(done => setTimeout(done, ms));
const render = () => { const r = spawnSync(process.env.PYTHON ?? "python3", [join(repo, "scripts/precache.py"), "--root", temp], { encoding: "utf8", maxBuffer: 1e8 }); assert.equal(r.status, 0, r.stderr); return r.stdout; };
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml" };
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname).slice(1) || "index.html", type = { "Content-Type": TYPES[extname(path)] ?? "application/octet-stream", "Cache-Control": "no-cache" };
  if (path === "sw.js") return res.writeHead(200, type).end(sw);
  if (path === MAIN) return res.writeHead(200, type).end(main);
  const file = join(root, path);
  if (!existsSync(file) || !statSync(file).isFile()) return res.writeHead(404).end();
  res.writeHead(200, type); createReadStream(file).pipe(res);
});
try {
  cpSync(game, temp, { recursive: true });
  const source = readFileSync(join(game, MAIN), "utf8"), deploy = build => { main = `${source}\n;(${lab})();window.labBuild=${build};\n`; writeFileSync(join(temp, MAIN), main); return render(); };
  sw = deploy(1).replace(/const RELEASE = "([^"+]+)\+[^"]*"/, 'const RELEASE = "$1"'); assert.match(sw, /const RELEASE = "[\d.]+";/);
  await new Promise(done => server.listen(0, "127.0.0.1", done));
  // Playwright 會附加到 service worker 上，讓它的啟用流程停住，所以這裡只用 CDP 連網頁本身。
  profile = mkdtempSync(join(tmpdir(), "ro-update-chrome-"));
  const url = `http://127.0.0.1:${server.address().port}/`;
  browser = spawn(process.env.CHROME_PATH ?? chromium.executablePath(), ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--lang=zh-TW", "--window-size=390,844", "--enable-unsafe-swiftshader", url], { stdio: ["ignore", "ignore", "pipe"] });
  const port = await new Promise((done, fail) => { let text = ""; browser.stderr.on("data", d => { text += d; const m = text.match(/127\.0\.0\.1:(\d+)\/devtools/); if (m) done(m[1]); }); setTimeout(() => fail(Error("Chrome did not start")), 15000); });
  let target; while (!(target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x => x.type === "page" && x.url.startsWith(url)))) await sleep(200);
  const socket = new WebSocket(target.webSocketDebuggerUrl), waiting = new Map(); let next = 0;
  await new Promise(done => socket.onopen = done); socket.onmessage = e => { const m = JSON.parse(e.data); waiting.get(m.id)?.(m); waiting.delete(m.id); };
  /** 換頁途中的求值會失敗或沒有回應，當成還沒好。 */
  const run = code => Promise.race([sleep(4000), new Promise(done => { waiting.set(++next, m => done(m.result?.result?.value)); socket.send(JSON.stringify({ id: next, method: "Runtime.evaluate", params: { expression: `(async()=>{${code}})()`, awaitPromise: true, returnByValue: true } })); })]);
  const until = async (code, what, seconds = 40) => { for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(300)) { const v = await run(code); if (v) return v; } throw Error(`${what}：${await run("const r=await navigator.serviceWorker.getRegistration();return JSON.stringify([window.labBuild,document.readyState,r?.waiting?.state,r?.active?.state])")}`); };
  const ready = build => until(`return window.labBuild===${build}&&!!window.jobsLab&&document.querySelector("#sp-play")?.disabled===false`, `第 ${build} 版沒有載入`);
  await ready(1); await until("return !!navigator.serviceWorker.controller", "背景程式沒有接手"); await run("setTimeout(()=>location.reload(),50)"); await sleep(1000); await ready(1);
  await run('await jobsLab.enter(jobsLab.hero("warlock",{third:0}))'); await until("return !!jobsLab.plaza()", "進不了普隆德拉");
  sw = deploy(2); const start = Date.now();
  await run('window.dispatchEvent(new Event("focus"))');
  const shown = await until('const d=document.querySelector("#npc-dialog");return !d.classList.contains("hidden")&&/新版本/.test(d.innerText)&&d.innerText', "沒有跳出新版通知");
  console.log(`${Math.round((Date.now() - start) / 1000)} 秒後：${shown.replace(/\s+/g, " ").trim()}`);
  const pressed = Date.now(); await run('document.querySelector("#npc-dialog button.primary").click()'); await ready(2);
  console.log(`按下後 ${Math.round((Date.now() - pressed) / 1000)} 秒換成新版`);
  assert.equal(await run("return jobsLab.read().thirdJob.id"), "warlock");
  console.log("PASS update notice");
} finally {
  if (browser) { const gone = new Promise(done => browser.once("exit", done)); browser.kill(); await gone; await sleep(500); }
  server.closeAllConnections(); server.close();
  for (const dir of [temp, profile]) if (dir) rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
process.exit(process.exitCode ?? 0);
