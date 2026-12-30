// 開站載入。語言分檔：開站只載一種，四種語言的句子一樣齊全；沒載到時顯示原文而不是空字，載到才換語言。
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const game = new URL("../ro-survivors-frontend-2026-12-02/", import.meta.url), LANGS = ["en", "ja", "pt-BR", "zh-TW"];
const read = path => readFileSync(new URL(path, game), "utf8"), box = { window: {} }; vm.createContext(box);
for (const lang of LANGS) vm.runInContext(read(`build/lang/${lang}.js`), box);
const packs = box.window.roLang;

test("四種語言都有檔，沒翻到的句子都有英文版可以接", () => {
  assert.deepEqual(Object.keys(packs).sort(), [...LANGS].sort());
  for (const lang of LANGS) {
    const { text, rest } = packs[lang]; assert.ok(Object.keys(text).length > 5000, lang);
    for (const [key, value] of Object.entries(text)) assert.equal(typeof value, "string", key);
    for (const key of Object.keys(packs.en.text)) assert.ok(key in text || rest[key] === packs.en.text[key], `${lang}: ${key}`);
    for (const key of Object.keys(rest)) assert.ok(!(key in text), key);
  }
});
test("共用檔不再夾帶字典，首頁在所有模組之前排好玩家的語言", () => {
  const html = read("index.html"), at = html.indexOf("./build/lang/"); assert.ok(at > 0 && at < html.indexOf('<script type="module"'));
  const soul = read("build/soul_linker-JI7_ZzFw.js"); assert.ok(!soul.includes("血量與護甲都很高，近戰攻擊強勁。") && !soul.includes("Lots of HP and armor. Powerful melee blows."));
  const pick = language => { let out = ""; vm.runInNewContext(/<script>\s*(\/\/ Only the player's language[\s\S]*?)<\/script>\n\s*<script type="module"/.exec(html)[1], { window: { roBoot: { language } }, String, document: { write: s => out += s } }); return /lang\/([^.]+)\.js/.exec(out)?.[1] ?? null; };
  assert.deepEqual(["zh-TW", "zh-CN", "pt-BR", "pt-PT", "ja-JP", "es-MX", "en", "ko-KR", undefined].map(pick), ["zh-TW", "zh-TW", "pt-BR", "pt-BR", "ja", null, "en", "en", "en"]);
});
test("還沒載到顯示原文；載不到會再試一次，仍失敗回報沒有", async () => {
  const { hasLang, langText, langRest, loadLang } = await import("../ro-survivors-frontend-2026-12-02/extensions/lang-pack.js"), asked = [];
  assert.ok(hasLang("es") && langText("es") === null); assert.ok(!hasLang("ja")); assert.deepEqual([langText("ja"), langRest("ja")], [{}, {}]); assert.equal(await loadLang("ja"), false, "沒有頁面");
  let broken = true; globalThis.document = { createElement: () => ({ remove() {} }), head: { append(script) { asked.push(script.src); queueMicrotask(() => { if (broken) return script.onerror(); (globalThis.roLang ??= {}).ja = packs.ja; script.onload(); }); } } };
  try {
    assert.equal(await loadLang("ja"), false); assert.equal(asked.length, 2); assert.match(asked[1], /ja\.js\?again=/);
    broken = false; assert.deepEqual(await Promise.all([loadLang("ja"), loadLang("ja")]), [true, true]); assert.equal(asked.length, 3, "同時要兩次只載一次"); assert.equal(langText("ja"), packs.ja.text); await loadLang("ja"); assert.equal(asked.length, 3);
  } finally { delete globalThis.document; delete globalThis.roLang; }
});

test("主程式跑起來才去要的檔案都先排好，沒有漏掉、沒有重複，也不會夾帶進城才用的", () => {
  const html = read("index.html"), late = [...html.matchAll(/<link data-startup-late rel="preload" as="(script|fetch)" fetchpriority="low" crossorigin href="\.\/([^"]+)" \/>/g)];
  assert.equal(late.length, html.match(/data-startup-late/g).length); const names = late.map(m => m[2]); assert.equal(new Set(names).size, names.length);
  const ready = new Set([...names, ...[...html.matchAll(/rel="modulepreload" crossorigin href="\.\/([^"]+)"/g)].map(m => m[1]), "extensions/drive/auto.js"]);
  const jobs = Object.keys(JSON.parse(read("extensions/content/data/jobs.json")).jobs).map(id => `extensions/content/jobs/${id}.js`).filter(name => { try { return read(name); } catch { return false; } });
  assert.ok(jobs.length > 10); const seen = new Set(["extensions/local.js", "extensions/content/stages/index.js", "extensions/drive/index.js", ...jobs]);
  for (const name of seen) { assert.ok(ready.has(name), `漏了 ${name}`); for (const [, path] of read(name).matchAll(/^import[^;]*?["'](\.[^"']+)["']/gm)) seen.add(new URL(path, "http://x/" + name).pathname.slice(1)); }
  for (const [, as, name] of late) assert.ok(read(name).length && as === (name.endsWith(".js") ? "script" : "fetch"), name);
  assert.ok(!names.some(name => /town|party|raid/.test(name)));
});
