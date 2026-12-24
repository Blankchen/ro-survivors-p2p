// Manual check: pair two browsers through the real public relays.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { chromium } from "playwright";
const server = spawn(process.env.PYTHON ?? "python3", ["serve_local.py", "--no-browser", "--allow-relays", "--port", "0"], {
  cwd: new URL("../", import.meta.url), stdio: ["ignore", "pipe", "inherit"] });
const browsers = [];
try {
  const [line] = await once(server.stdout, "data", { signal: AbortSignal.timeout(15000) });
  const url = line.toString().match(/http:\/\/127\.0\.0\.1:\d+\//)[0], sockets = new Set();
  const open = async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
    browsers.push(browser);
    const page = await (await browser.newContext({ serviceWorkers: "block", locale: "zh-TW" })).newPage();
    page.on("websocket", s => sockets.add(s.url()));
    page.on("console", m => { if (/mesh|Content Security|trystero/i.test(m.text())) console.log(m.text().slice(0, 160)); });
    await page.route("https://**", r => r.abort());
    await page.goto(url);
    await page.waitForFunction(() => document.querySelector("#sp-mesh") && !document.querySelector("#sp-play")?.disabled);
    await page.click("#sp-mesh");
    return page;
  };
  const [a, b] = await Promise.all([open(), open()]);
  await a.click("#mesh-new");
  await a.locator("#mesh-room").waitFor();
  await b.fill("#mesh-code", await a.innerText("#mesh-shown"));
  const begun = Date.now();
  await b.click("#mesh-join");
  for (const p of [a, b]) await p.waitForFunction(() => document.querySelector("#mesh-status").textContent.includes("房間 2/8"), null, { timeout: 45000 });
  console.log("paired in", Date.now() - begun, "ms through", [...sockets]);
} finally { await Promise.all(browsers.map(b => b.close())); server.kill(); }
