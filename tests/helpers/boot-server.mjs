// 開站測試用的站台：離線快取照常運作，可以換版本、限速、斷線、讓新舊檔混在一起，也能送出某個 commit 的舊程式。
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("../../", import.meta.url));
export const GAME = "ro-survivors-frontend-2026-12-02";
const root = resolve(repo, GAME);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".wasm": "application/wasm", ".mp3": "audio/mpeg", ".ico": "image/x-icon" };
const git = (...args) => execFileSync("git", args, { cwd: repo, maxBuffer: 1 << 28 });
const sha = body => createHash("sha256").update(body).digest("hex");

/** 一個版本＝目前的檔案（或某個 commit 的檔案），加上只屬於這一版的 index.html 與 release.json。 */
async function build(id, ref, base) {
  const files = new Map();
  if (ref) {
    for (const line of git("diff", "--name-status", "--no-renames", ref, "--", GAME).toString().trim().split("\n").filter(Boolean)) {
      const [status, path] = line.split("\t");
      files.set(path.slice(GAME.length + 1), status === "A" ? null : git("show", `${ref}:${path}`));
    }
  }
  const read = async name => files.get(name) ?? readFile(resolve(root, name));
  files.set("index.html", Buffer.from((await read("index.html")).toString().replace("<head>", `<head><meta name="t-build" content="${id}">`)));
  // 接近真的發版：每一支程式都換過，更新時要重新下載。
  for (const [name] of base.list) if (id > 1 && name.endsWith(".js") && files.get(name) !== null) files.set(name, Buffer.concat([await read(name), Buffer.from(`\n// ${id}`)]));
  // 假的 Google 也在這個站台：不顯示畫面，直接轉回遊戲。
  files.set("google-drive-config.json", Buffer.from('{"clientId":"test"}'));
  files.set("gsi", Buffer.from(""));
  files.set("extensions/drive/auto.js", Buffer.from((await read("extensions/drive/auto.js")).toString().replace("https://accounts.google.com/gsi/client", "/gsi")));
  files.set("extensions/drive/redirect.js", Buffer.from((await read("extensions/drive/redirect.js")).toString().replace("https://accounts.google.com/o/oauth2/v2/auth?", new URL("google-auth?", "http://x/").pathname + "?")));
  files.set("release.json", Buffer.from(JSON.stringify({ ...JSON.parse(await read("release.json")), version: "test-" + id })));
  const list = base.list.filter(([name]) => files.get(name) !== null).map(([name, size, hash]) => {
    const body = files.get(name);
    return body ? [name, body.length, ...hash ? [sha(body)] : []] : [name, size, ...hash ? [hash] : []];
  });
  const source = (files.get("sw.js") ?? base.template).toString()
    .replace("ro-shell-__SHELL__", "ro-shell-t" + id).replace("ro-assets-__ASSETS__", base.assets)
    .replace("'__RELEASE__'", JSON.stringify("test-" + id)).replace("__PRECACHE__", Buffer.from(JSON.stringify(list)).toString("base64"));
  files.set("sw.js", Buffer.from(source));
  return { id, files };
}

export async function openBootServer() {
  const rendered = execFileSync(process.env.PYTHON ?? "python3", ["-X", "utf8", "scripts/precache.py", "--root", GAME], { cwd: repo, maxBuffer: 1 << 26 }).toString();
  const base = {
    template: await readFile(resolve(root, "sw.js")),
    assets: /'(ro-assets-[^']+)'/.exec(rendered)[1],
    list: JSON.parse(Buffer.from(/atob\('([^']+)'\)/.exec(rendered)[1], "base64").toString()),
  };
  const state = { rate: 0, lag: 0, down: false, handle: null, requests: [], google: 0 };
  let current, free = 0;
  const server = createServer(async (request, response) => {
    let name = decodeURIComponent(new URL(request.url, "http://x").pathname).slice(1) || "index.html";
    state.requests.push(name);
    if (state.down) return request.socket.destroy();
    if (name === "google-auth") {
      state.google++;
      const query = new URL(request.url, "http://x").searchParams, answer = new URLSearchParams({ state: query.get("state"), access_token: "test", expires_in: "3600", scope: query.get("scope") });
      response.writeHead(302, { Location: query.get("redirect_uri") + "#" + answer, "Cache-Control": "no-store" });
      return response.end();
    }
    // handle 可以改用別的版本回應，或回傳 false 直接斷線。
    const version = await state.handle?.(name, request) ?? current;
    if (version === false) return request.socket.destroy();
    try {
      const path = resolve(root, name);
      if (!path.startsWith(root + sep)) throw new Error("outside");
      const own = version.files.get(name);
      if (own === null) throw new Error("removed");
      const body = own ?? await readFile(path);
      if (state.rate) {
        const now = Date.now();
        free = Math.max(free, now) + body.length * .35 / state.rate; // 約等於壓縮後的大小
        await new Promise(done => setTimeout(done, free - now + state.lag));
        if (state.down) return request.socket.destroy();
      }
      response.writeHead(200, { "Content-Type": TYPES[extname(name)] ?? "application/octet-stream", "Cache-Control": "max-age=600" });
      response.end(body);
    } catch { response.writeHead(404); response.end(); }
  });
  await new Promise(done => server.listen(0, "127.0.0.1", done));
  return {
    state,
    url: `http://127.0.0.1:${server.address().port}/`,
    version: (id, ref) => build(id, ref, base),
    deploy(version) { current = version; },
    current: () => current,
    async close() { server.closeAllConnections(); await new Promise(done => server.close(done)); },
  };
}
