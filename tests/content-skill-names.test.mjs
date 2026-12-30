import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import test from "node:test";

// 中文在語言檔，其餘在共用檔。
const source = (await Promise.all(["soul_linker-JI7_ZzFw.js", "lang/zh-TW.js"].map(name => readFile(new URL("../ro-survivors-frontend-2026-12-02/build/" + name, import.meta.url), "utf8")))).join("\n");
const has = text => assert.ok(source.includes(text), text);

test("the mage's lightning branch has its own name, apart from the archer's arcane branch", () => {
  has('{name:"Rayos y tormentas",icon:"mg_soulstrike"');
  has('{name:"Arcano",icon:"ac_arcaneshot"');
  has('"Rayos y tormentas":"雷暴"');
});

test("skills that shared one Chinese name are told apart", () => {
  has('"Divine Protection":"天使之護"'); has('Angelus:"天使之障壁"');
  has('Assumptio:"聖母之祈福"'); has('Benedictio:"聖之祈福"');
  // The weapon keeps its name; only the crusader's skill is renamed.
  has('"Grand Cross":"聖錘 十字星"'); has('"Grand Cross":"聖十字審判"');
  for (const old of ["滿月踢", "新月踢", "旋風斧", "回力斧", "衝擊震地", "撒菱", "雷擊碎", "脅持", "神聖重擊"]) assert.ok(!source.includes(old), old);
});
