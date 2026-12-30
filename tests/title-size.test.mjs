// 首頁解壓後要在 9 MB 以下：用不到的延後載入，延後的內容要和原本一樣。
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { slimManifest } from "../scripts/build-startup-packs.mjs";
import { expandManifest } from "../ro-survivors-frontend-2026-12-02/standalone-startup-assets.js";
import { BOSS_SHEETS, expandSheet, installSheets } from "../ro-survivors-frontend-2026-12-02/extensions/content/stages/index.js";
const game = new URL("../ro-survivors-frontend-2026-12-02/", import.meta.url), read = path => readFileSync(new URL(path, game), "utf8");

test("圖檔總表只留遊戲會讀的；收成一列的武器與盾牌還原後一個不少，重跑不會變", () => {
  const text = read("assets/manifest.json"), manifest = JSON.parse(text);
  assert.ok(!text.includes('"description"') && text.length < 300_000); assert.equal(JSON.stringify(slimManifest(JSON.parse(text))) + "\n", text);
  const full = { equipment: { weapons: { knight: { m: { 1101: "a.json", 1102: "b.json", 1103: "a.json" } } }, shields: {} }, items: { 501: { name: "x", description: ["y"] } } }, slim = slimManifest(structuredClone(full));
  assert.deepEqual(slim.equipment.weapons.knight.m, { "a.json": ["1101", "1103"], "b.json": ["1102"] }); assert.deepEqual(slim.items, { 501: { name: "x" } });
  assert.deepEqual(expandManifest(slim).equipment, full.equipment); assert.deepEqual(expandManifest(structuredClone(full)).equipment, full.equipment, "舊格式照樣能讀");
  for (const kind of ["weapons", "shields"]) for (const sexes of Object.values(expandManifest(manifest).equipment[kind])) for (const table of Object.values(sexes)) for (const [id, file] of Object.entries(table)) assert.ok(/^\d+$/.test(id) && file.endsWith(".json"), id);
});
test("舊公告拆成三個檔，首頁不夾帶；「有沒有看過」的雜湊和逐字算的一樣", async () => {
  const main = read("build/main-B5fPZH1M.js"); for (const lang of ["es", "en", "zh-TW"]) { const { default: text } = await import(new URL(`build/news/${lang}.js`, game)); assert.ok(text.length > 50_000 && text.match(/^## /gm).length > 30, lang); assert.ok(!text.slice(text.indexOf("\n## ")).split("\n- ").some(line => line.length > 60 && main.includes(line.slice(0, 60))), lang); }
  assert.ok(!read("index.html").includes("build/news/"));
  const from = main.indexOf("NEWS_LEAD=`"), parse = main.indexOf("Vf=a=>a.replace(/&/g"), end = main.indexOf("function yV()", parse);
  const { b3, make } = new Function(`const ${main.slice(from, main.indexOf(",newsText={}", from))},${main.slice(parse, main.indexOf("// 有沒有看過最新消息", parse))}\nreturn { b3, make: notes => { const isStandaloneGame = () => true, standaloneReleaseNotes = () => notes; ${main.slice(main.indexOf("function v3()", parse), end)} return v3(); } };`)();
  const { default: es } = await import(new URL("build/news/es.js", game));
  for (const notes of ["", "## 1.2 — 今天\n\n### 更新內容\n\n- [新增] a\n- b\n\n", "## A\n\n- x\n\n## B\n\n- y\n\n"]) { const all = b3(notes + es).map(r => r.title + r.html).join("|"); let hash = 0; for (let i = 0; i < all.length; i++) hash = hash * 31 + all.charCodeAt(i) | 0; assert.equal(make(notes), String(hash)); }
});
test("頭目圖集：編號齊全；資料到之前是一格空白，要用時才下載一次，失敗下次再試", async () => {
  const data = JSON.parse(read("extensions/content/data/boss-sheets.json")); assert.deepEqual([...BOSS_SHEETS], Object.keys(data));
  assert.ok(!read("index.html").includes("boss-sheets.json"), "不跟首頁一起下載");
  class Sheet { constructor(id, url, { frames, actions }) { Object.assign(this, { id, url, frames, actions, images: 0 }); } async load() { this.images++; } }
  const sheets = new Map([["baphomet", new Sheet("baphomet", "", expandSheet({ f: [], a: {} }))]]), sprites = {}; let asked = 0, broken = true;
  installSheets(BOSS_SHEETS, { sprites, sheets }, async () => { asked++; if (broken) throw Error("offline"); return data; });
  assert.equal(asked, 0); const [a, b] = ["boss_1040", "boss_1059"].map(id => sheets.get(id)); assert.equal(sprites.boss_1040, "sprites/bosses/1040.json"); assert.equal(a.actions.idle.dirs.length, 8); assert.ok(a.actions.idle.dirs.every(dir => dir.length === 1));
  const warn = console.warn; console.warn = () => {}; try { await a.load(); } finally { console.warn = warn; } assert.equal(a.images, 0);
  broken = false; await Promise.all([a.load(), b.load()]); assert.equal(asked, 2); assert.deepEqual([a.images, b.images], [1, 1]);
  assert.deepEqual({ frames: a.frames, actions: a.actions }, expandSheet(data[1040])); assert.deepEqual({ frames: sheets.get("boss_1088")?.frames, actions: sheets.get("boss_1059").actions }, { frames: undefined, actions: expandSheet(data[1059]).actions });
});
