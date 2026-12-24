// The room-code panel tells apart: no direct connection, no relay, no network,
// and another build of the game. Real browsers, a local relay, a real worker.
// node tests/content-connect-browser.mjs [direct|relay|version|old|plaza]
import { strict as assert } from "node:assert";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { mkdir } from "node:fs/promises";
import { createServer, request } from "node:http";
import { chromium } from "playwright";
import { startRelay } from "./fixtures/nostr-relay.mjs";

const only = process.argv[2], begun = Date.now();
const say = (...text) => console.log(`[${((Date.now() - begun) / 1000).toFixed(1)}s]`, ...text);
const root = new URL("../", import.meta.url), game = "ro-survivors-frontend-2026-12-02/";
const out = new URL("../test-results/", import.meta.url);
await mkdir(out, { recursive: true });
const server = spawn(process.env.PYTHON ?? "python3", ["serve_local.py", "--no-browser", "--port", "0"], { cwd: root, stdio: ["ignore", "pipe", "inherit"] });
let relay = await startRelay(), deployed = null, installable = true, proxy, url;
const relayUrl = relay.url, relayPort = Number(new URL(relayUrl).port);
let browsers = [], errors = [];

async function person(name, { worker = false, commit, block = false } = {}) {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
  browsers.push(browser);
  const context = await browser.newContext({ serviceWorkers: worker ? "allow" : "block", locale: "zh-TW", bypassCSP: true, viewport: { width: 390, height: 700 } });
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  page.on("pageerror", e => { errors.push(name + ": " + e.message); console.error(name, e.stack); });
  await context.route(/^https:/, r => r.abort());
  // A worker checks the hash of every file, so there the sockets are redirected instead.
  if (worker) await context.addInitScript(url => {
    const Socket = WebSocket;
    window.WebSocket = class extends Socket { constructor() { super(url); } };
  }, relayUrl);
  else await context.route("**/extensions/mesh/config.js", r => r.fulfill({ contentType: "text/javascript",
    body: `export default { appId: "ro-survivors-mesh-prototype", relays: ["${relayUrl}"], turn: [] };` }));
  // The files of an earlier commit, exactly as a player with an old cache has them.
  if (commit) await context.route(/\/extensions\/(mesh|p2p)\/[a-z]+\.js$/, r => {
    const file = new URL(r.request().url()).pathname.slice(1);
    if (file.endsWith("mesh/config.js")) return r.fallback();
    return r.fulfill({ contentType: "text/javascript", body: execFileSync("git", ["show", `${commit}:${game}${file}`], { cwd: root, encoding: "utf8" }) });
  });
  // Without a TURN server, "relay" leaves no address to connect to: ICE really fails.
  await context.addInitScript(block => {
    window.blockDirect = block;
    const Peer = RTCPeerConnection;
    window.RTCPeerConnection = class extends Peer {
      constructor(options) { super(window.blockDirect ? { ...options, iceTransportPolicy: "relay" } : options); }
    };
  }, block);
  await page.goto(url);
  await start(page);
  return page;
}
async function start(page) {
  await page.waitForFunction(() => document.querySelector("#sp-mesh") && !document.querySelector("#sp-play")?.disabled);
  await page.click("#sp-mesh");
  await page.locator("#mesh-form").waitFor();
}
const shot = (page, name) => page.screenshot({ path: new URL(`connect-${name}.png`, out).pathname.slice(process.platform === "win32" ? 1 : 0) });
const create = async page => { await page.click("#mesh-new"); await page.locator("#mesh-room").waitFor(); return page.innerText("#mesh-shown"); };
const join = async (page, code) => { await page.fill("#mesh-code", code); await page.click("#mesh-join"); await page.locator("#mesh-room").waitFor(); };
const size = (page, n) => page.waitForFunction(n => document.querySelector("#mesh-status").textContent.includes(`房間 ${n}/8`), n);
const problem = async (page, pattern, timeout = 60000) => {
  await page.waitForFunction(([source]) => { const e = document.querySelector("#mesh-problem"); return e?.checkVisibility() && new RegExp(source).test(e.innerText); }, [pattern.source], { timeout });
  return page.innerText("#mesh-reason");
};
const clear = (page, timeout = 60000) => page.waitForFunction(() => document.querySelector("#mesh-problem").hidden, null, { timeout });

const scenes = {
  async direct() {
    const [a, b, c] = await Promise.all([person("a"), person("b"), person("c", { block: true })]);
    const code = await create(a);
    await join(c, code);
    const since = Date.now();
    say("a:", await problem(a, /找到 1 位成員.*無法直連.*手機熱點/), `(${Date.now() - since} ms)`);
    await problem(c, /找到 1 位成員.*無法直連/);
    await shot(a, "1-direct");
    await join(b, code);
    await size(a, 2);
    say("a:", await problem(a, /已連上 1 位成員，但另有 1 位無法直連/));
    say("c:", await problem(c, /找到 2 位成員/));
    await shot(a, "2-partial");
    assert.match(await a.innerText("#mesh-status"), /⚠️|房間 2\/8/);
    assert.match(await a.locator("#sp-mesh").textContent(), /^⚠️/);
    await c.evaluate(() => { window.blockDirect = false; });
    for (const p of [a, b, c]) { await size(p, 3); await clear(p); }
    assert.doesNotMatch(await a.locator("#sp-mesh").textContent(), /⚠️/);
    say("connected after the network allowed it; every message is gone");
  },
  async relay() {
    const [a, b] = await Promise.all([person("a"), person("b")]);
    const code = await create(a);
    relay.close();
    say("a:", await problem(a, /連不上配對伺服器，所以找不到朋友/));
    // Opened while no relay answers at all.
    await join(b, code);
    say("b:", await problem(b, /連不上配對伺服器/, 15000));
    await shot(b, "3-relay");
    await b.context().setOffline(true);
    say("b:", await problem(b, /你的裝置目前沒有網路/, 5000));
    await shot(b, "4-offline");
    relay = await startRelay(relayPort);
    await b.context().setOffline(false);
    for (const p of [a, b]) { await clear(p); await size(p, 2); }
    say("relay and network are back; both met without doing anything");
    relay.close();
    say("a:", await problem(a, /新朋友暫時無法加入，已連上的成員不受影響/));
    await size(a, 2);
    relay = await startRelay(relayPort);
    await clear(a);
  },
  // Two members have the page open while a new build is deployed.
  async version() {
    const [a, b] = await Promise.all([person("a", { worker: true }), person("b", { worker: true })]);
    for (const p of [a, b]) await p.waitForFunction(() => navigator.serviceWorker.controller);
    // Now they run from their worker's cache, like every returning player.
    await Promise.all([a, b].map(async p => { await p.reload(); await start(p); }));
    const code = await create(a);
    await join(b, code);
    await size(a, 2);
    installable = false;
    deployed = "feedfacecafe";
    const c = await person("c");
    await join(c, code);
    say("c:", await problem(c, /有 2 位成員的遊戲版本和你不同.*請對方重新整理/));
    assert.equal(await c.locator("#mesh-reload").isVisible(), false);
    say("a:", await problem(a, /你的遊戲是舊版/));
    await shot(a, "5-outdated");
    await shot(c, "6-newer");
    // The room of the old build goes on undisturbed.
    await size(b, 2); await size(c, 1);
    installable = true;
    for (const p of [a, b]) {
      // The game may also have noticed the new build by itself, just now.
      await p.locator("#mesh-reload").click({ timeout: 5000 }).catch(() => {});
      // The game itself installs the new build and then loads the page again.
      let loaded, quiet = 0;
      for (const limit = Date.now() + 60000; quiet < 6; await p.waitForTimeout(500)) {
        assert.ok(Date.now() < limit, "the update never finished");
        const now = await p.evaluate(async () => (await caches.keys()).includes("ro-shell-feedfacecafe") &&
          !document.querySelector("#sp-play")?.disabled && performance.timeOrigin).catch(() => false);
        quiet = now && now === loaded ? quiet + 1 : 0;
        loaded = now;
      }
      await start(p);
      assert.equal(await p.inputValue("#mesh-code"), code);
      await p.click("#mesh-join");
      await p.locator("#mesh-room").waitFor();
    }
    for (const p of [a, b, c]) { await size(p, 3); await clear(p); }
    say("after reloading, all three are in one room");
    deployed = null;
  },
  // Pages from before this check, as they are cached on players' devices today.
  async old() {
    const [x, y, z] = await Promise.all([person("old1", { commit: "9875d45" }), person("old2", { commit: "9875d45" }), person("new")]);
    const code = await create(z);
    await join(x, code);
    say("new:", await problem(z, /有 1 位成員的遊戲版本和你不同/));
    await join(y, code);
    await size(x, 2); await size(y, 2); await size(z, 1);
    await z.waitForTimeout(8000);
    await size(x, 2); await size(y, 2); await size(z, 1);
    say("two old pages still meet each other, the new one stays apart");
  },
  // The private plaza, which is paired by hand, checks the build as well.
  async plaza() {
    const host = await person("host");
    await host.click("#mesh-close");
    await host.click("#sp-p2p");
    for (const kind of ["another build", "before this check", "same build"]) {
      await host.click("#p2p-host");
      await host.waitForFunction(() => document.querySelector("#p2p-code").value);
      deployed = kind === "another build" ? "feedfacecafe" : null;
      const guest = await person(kind, { commit: kind === "before this check" ? "9875d45" : undefined });
      await guest.click("#mesh-close");
      await guest.click("#sp-p2p");
      await guest.click("#p2p-join");
      await guest.fill("#p2p-paste", await host.inputValue("#p2p-code"));
      await guest.click("#p2p-next");
      await guest.waitForFunction(() => document.querySelector("#p2p-code").value);
      await host.fill("#p2p-paste", await guest.inputValue("#p2p-code"));
      await host.click("#p2p-next");
      if (kind === "same build") {
        for (const p of [host, guest]) await p.locator("#p2p-note").filter({ hasText: "已連線" }).waitFor();
        await host.waitForTimeout(1500);
        assert.match(await host.innerText("#p2p-status"), /已連線 1 位朋友/);
        assert.match(await guest.innerText("#p2p-status"), /已加入/);
      } else {
        await host.locator("#p2p-note").filter({ hasText: "版本不同" }).waitFor();
        await guest.locator("#p2p-note").filter({ hasText: kind === "another build" ? "版本不同" : "已離線" }).waitFor();
        await shot(host, "7-plaza");
        assert.match(await host.innerText("#p2p-status"), /已連線 0 位朋友/);
      }
      say("private plaza,", kind, "ok");
    }
  },
};
try {
  const [line] = await once(server.stdout, "data", { signal: AbortSignal.timeout(15000) });
  const origin = new URL(line.toString().match(/http:\/\/127\.0\.0\.1:\d+\//)[0]);
  // In front of the game, to publish "another build" while pages are open.
  proxy = createServer((req, res) => {
    const headers = { ...req.headers, host: origin.host };
    // The pages look for updates every minute; hold that back until the test is ready.
    const other = deployed && req.url.startsWith("/sw.js") && (installable || !req.headers["service-worker"]);
    request({ host: origin.hostname, port: origin.port, path: req.url, method: req.method, headers }, answer => {
      if (!other) { res.writeHead(answer.statusCode, answer.headers); return answer.pipe(res); }
      const parts = [];
      answer.on("data", d => parts.push(d)).on("end", () => {
        const { "content-length": _, ...rest } = answer.headers;
        res.writeHead(answer.statusCode, rest);
        res.end(Buffer.concat(parts).toString().replace(/ro-shell-[0-9a-f]{12}/, "ro-shell-" + deployed));
      });
    }).on("error", () => res.destroy()).end();
  });
  proxy.listen(0, "127.0.0.1");
  await once(proxy, "listening");
  url = `http://127.0.0.1:${proxy.address().port}/`;
  for (const [name, run] of Object.entries(scenes)) if (!only || only === name) {
    say("---", name);
    await run();
    await Promise.all(browsers.map(b => b.close()));
    browsers = [];
  }
  assert.deepEqual(errors, []);
  say("PASS");
} catch (error) {
  for (const b of browsers) for (const p of b.contexts().flatMap(c => c.pages()))
    console.log(await p.evaluate(() => [document.querySelector("#mesh-status")?.textContent, document.querySelector("#mesh-problem")?.innerText, document.querySelector("#mesh-note")?.textContent, document.querySelector("#sp-mesh")?.textContent]).catch(e => e.message));
  throw error;
} finally {
  await Promise.all(browsers.map(b => b.close().catch(() => {})));
  relay.close(); proxy?.close(); proxy?.closeAllConnections(); server.kill();
}
