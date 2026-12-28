// wiki 卡片與裝備：登錄完整、引用存在、數值不超過現有裝備、掉落不稀釋原有的表。
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

globalThis.document = { createElement: () => ({ relList: { supports: () => true }, getContext: () => ({}) }), addEventListener() {}, querySelectorAll: () => [] };
globalThis.window = { addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) };
globalThis.localStorage = { getItem() {}, setItem() {} };
globalThis.location = new URL("http://localhost/");

const root = new URL("../ro-survivors-frontend-2026-12-02/", import.meta.url);
const json = name => JSON.parse(readFileSync(new URL(name, root), "utf8"));
const soul = await import(new URL("build/soul_linker-JI7_ZzFw.js", root).href);
const items = await import(new URL("extensions/content/items/index.js", root).href);
const tables = soul.contentTables;
const manifest = json("assets/manifest.json");
// 與主程式 dropEnemyGear 相同的篩選
const baseGearDrops = rows => rows.filter(row => !row.extra);
const copy = value => JSON.parse(JSON.stringify(value));
const before = {
  gear: new Set(Object.keys(tables.gear)), cards: new Set(Object.keys(tables.cards)),
  drops: copy(tables.gearDrops), cardDrops: copy(tables.cardDrops), innate: copy(tables.innate),
  monsters: new Set(Object.keys(tables.monsters)), manifestItems: copy(manifest.items), manifestCards: copy(manifest.cards),
};
const data = await items.loadItemData(async url => ({ ok: true, json: async () => JSON.parse(readFileSync(url, "utf8")) }));
items.installItems(tables, data);
items.installItemArt(manifest);
items.linkMonsterDrops();

const { announceMonster } = await import(new URL("extensions/content/stages/drops.js", root).href);

test("the generated data holds every missing card and piece once, without upgrade or lap fields", () => {
  assert.equal(data.cards.length, 312);
  assert.equal(data.gear.length, 592);
  for (const list of [data.cards, data.gear]) assert.equal(new Set(list.map(row => row.id)).size, list.length);
  const text = JSON.stringify(data), keys = new Set([...text.matchAll(/"([A-Za-z]+)":/g)].map(match => match[1]));
  assert.deepEqual([...keys].filter(key => /lap|refine|upgrade|plus|variant/i.test(key)), []);
  assert.ok(!/周目|改\+\d/.test(text));
  for (const card of data.cards) {
    assert.deepEqual(Object.keys(card).filter(k => !["id", "name", "nameEn", "monsterId", "slot", "tier", "effects", "rank", "second"].includes(k)), []);
    assert.ok(card.effects.length);
    for (const effect of card.effects) assert.deepEqual(Object.keys(effect), ["stat", "value"]);
  }
  // 同物異名的裝備指向遊戲原本就有的裝備，不另外登錄。
  for (const [wiki, game] of Object.entries(data.aliases)) {
    if (/^\d+$/.test(wiki)) assert.ok(!tables.gear[wiki] && before.gear.has(String(game)), wiki);
    else assert.ok(before.monsters.has(game) && !before.monsters.has(wiki), wiki);
  }
});

test("everything from the wiki catalog is registered or aliased", { skip: !process.env.HANS_DATA && "需要 HANS_DATA" }, () => {
  const wiki = JSON.parse(readFileSync(process.env.HANS_DATA + "/catalog.json", "utf8"));
  assert.deepEqual(wiki.cards.filter(card => !tables.cards[card.id]).map(card => card.id), []);
  assert.deepEqual(wiki.items.filter(item => !tables.gear[item.id] && !tables.gear[data.aliases[item.id]]).map(item => item.id), []);
});

test("new cards and gear never replace an existing entry", () => {
  for (const { id } of data.gear) { assert.ok(!before.gear.has(String(id))); assert.ok(tables.gear[id]); }
  for (const { id } of data.cards) { assert.ok(!before.cards.has(String(id))); assert.ok(tables.cards[id]); }
  for (const [id, stars] of Object.entries(before.innate)) assert.deepEqual(tables.innate[id], stars);
  for (const [id, entry] of Object.entries(before.manifestItems)) assert.deepEqual(manifest.items[id], entry);
  for (const [id, entry] of Object.entries(before.manifestCards)) assert.deepEqual(manifest.cards[id], entry);
});

test("every effect changes stats the game knows, and every card fits a real slot", () => {
  const stats = () => new Proxy({ ext: {} }, { get: (o, k) => k in o ? o[k] : 1, set: (o, k, v) => { o[k] = v; return true; } });
  for (const card of data.cards) {
    assert.ok(["weapon", "shield", "headgear", "armor", "garment", "shoes", "accessory"].includes(card.slot));
    for (const bonus of tables.cards[card.id].bonuses) {
      const s = stats();
      bonus.apply(s, 1);
      const changed = Object.entries(s).filter(([k, v]) => k !== "ext" && v !== 1).length + Object.keys(s.ext).length;
      assert.ok(changed, `${card.id} 沒有效果`);
      assert.ok(Object.values(s).every(v => typeof v !== "number" || Number.isFinite(v)), String(card.id));
      assert.doesNotMatch(bonus.text(1), /undefined|NaN/);
    }
  }
});

test("a new piece is never stronger than the best existing piece of its slot", () => {
  const known = [...before.gear].map(id => tables.gear[id]);
  for (const item of data.gear) {
    const def = tables.gear[item.id];
    assert.deepEqual(def.bonuses, []);
    const peers = known.filter(other => other.slot === item.slot && (item.slot !== "weapon" || other.wtype === item.wtype));
    assert.ok(peers.length, `${item.id} 沒有同類`);
    const slot = known.filter(other => other.slot === item.slot).map(other => (before.innate[other.id] ?? []).join());
    assert.ok(slot.includes(item.star.join()), `${item.id} 用了同部位沒有的 ★ 組合`);
    for (const tier of [1, 2, 3, 4]) for (const quality of [0, 5]) {
      const mine = soul.equipmentBaseStats(def, tier, quality), best = peers.map(p => soul.equipmentBaseStats(p, tier, quality));
      for (const key of ["atk", "def"]) assert.ok(mine[key] <= Math.max(...best.map(b => b[key])) + 1e-9, `${item.id} ${key}`);
    }
  }
});

test("icons, looks and card faces all point at files that exist", () => {
  for (const { id } of data.gear) {
    assert.ok(existsSync(new URL("assets/" + manifest.items[id].icon, root)), `${id} icon`);
    if (manifest.items[id].art) assert.ok(existsSync(new URL("assets/" + manifest.items[id].art, root)), `${id} art`);
  }
  for (const { id } of data.cards) assert.ok(existsSync(new URL("assets/" + manifest.cards[id].image, root)), `${id} card`);
  for (const looks of Object.values(manifest.equipment.headgear)) for (const file of Object.values(looks)) assert.ok(existsSync(new URL("assets/" + file, root)), file);
});

test("drops reach the monsters already in the game and leave their old rows alone", () => {
  let live = 0;
  for (const [monster, rows] of Object.entries(tables.gearDrops)) {
    const old = before.drops[monster] ?? [];
    assert.deepEqual(rows.slice(0, old.length), old, monster);
    assert.deepEqual(baseGearDrops(rows), old, monster);
    for (const row of rows) assert.ok(tables.gear[row.id], `${monster} ${row.id}`);
    assert.equal(new Set(rows.map(row => row.id)).size, rows.length, monster);
    live += rows.length - old.length;
  }
  assert.ok(live > 200, String(live));
  for (const [monster, card] of Object.entries(before.cardDrops)) assert.equal(tables.cardDrops[monster], card);
  assert.equal(tables.cardDrops.andre, 4043);
  // 資料裡記的「已在遊戲裡」和主程式一致，之後直接寫進主程式的新怪才不會被當成舊怪。
  for (const [id, [, , known]] of Object.entries(data.sources)) assert.equal(!!known, before.monsters.has(data.aliases[id] ?? id), id);
  assert.deepEqual(items.rollExtraCards("elder", 1, () => 0), [4629]);
  assert.deepEqual(items.rollExtraCards("poring", 1, () => 0), []);
});

test("every source monster is a wiki monster with a name, and nothing lacks a source", () => {
  for (const { id, sources } of data.gear) { assert.ok(sources.length, String(id)); for (const s of sources) assert.ok(data.sources[s.monsterId] && s.rate > 0); }
  for (const card of data.cards) assert.ok(data.sources[card.monsterId], String(card.id));
});

test("a monster registered later gets its cards and gear by its wiki id or an alias, once", () => {
  const mob = boss => ({ name: "Test", hp: 1, ...(boss ? { boss } : {}) });
  tables.monsters.scorpion = mob();
  tables.monsters.my_ifrit = mob("mvp");
  tables.monsters.buwaya = mob("mvp");
  tables.gearDrops.buwaya = [{ id: 1104, rate: 50 }];
  assert.deepEqual(items.linkMonsterDrops(["scorpion", "buwaya"]).sort(), ["buwaya", "scorpion"]);
  assert.deepEqual(items.linkMonsterDrops(["my_ifrit"], { ifrit: "my_ifrit" }), ["my_ifrit"]);
  const own = id => data.gear.filter(g => g.sources.some(s => s.monsterId === id)).map(g => g.id);
  for (const id of own("scorpion")) assert.ok(tables.gearDrops.scorpion.some(row => row.id === id && row.extra));
  assert.deepEqual(baseGearDrops(tables.gearDrops.my_ifrit).map(row => row.id).sort(), own("ifrit").sort());
  assert.deepEqual(baseGearDrops(tables.gearDrops.buwaya), [{ id: 1104, rate: 50 }]);
  assert.ok(tables.gearDrops.buwaya.some(row => row.id === 1416));
  for (const id of ["scorpion", "my_ifrit", "buwaya"]) assert.ok(tables.cards[tables.cardDrops[id]].wiki === undefined && tables.cardDrops[id]);
  const size = tables.gearDrops.scorpion.length;
  assert.deepEqual(items.linkMonsterDrops(["scorpion"]), []);
  assert.equal(tables.gearDrops.scorpion.length, size);
  // 已處理過的怪物，後來才補上對照也有效。
  assert.deepEqual(items.linkMonsterDrops(undefined, { hode: "scorpion" }), ["scorpion"]);
  for (const id of own("hode")) assert.ok(tables.gearDrops.scorpion.some(row => row.id === id && row.extra));
  assert.equal(tables.cardDrops.scorpion, 4068);
  assert.deepEqual(items.rollExtraCards("scorpion", 1, () => 0), [4081]);
  assert.throws(() => items.linkMonsterDrops(["nobody"]), /還沒登錄/);
});

test("the extra roll is one bounded roll however long the list is", () => {
  const chance = () => 1e-3, table = Array.from({ length: 43 }, (_, i) => ({ id: i + 1, rate: 5, extra: true }));
  let calls = 0;
  const at = value => () => (calls++, value);
  assert.equal(items.rollExtraGear(table, {}, 1, at(.0061), chance), null); // 3 種 × 0.001 × 2
  assert.equal(calls, 1);
  assert.ok(items.rollExtraGear(table, {}, 1, at(.0059), chance));
  const two = [{ id: 90, rate: 5 }, { id: 91, rate: 5 }, ...table];
  assert.equal(items.rollExtraGear(two, {}, 1, at(.0021), chance), null); // 已有兩種，只補一種
  assert.ok(items.rollExtraGear(two, {}, 1, at(.0019), chance) < 90);
  assert.equal(items.rollExtraGear(two, { boss: "mvp" }, 1, at(.31), () => .3), null);
  assert.ok(items.rollExtraGear(two, { boss: "mvp" }, 1, at(.29), () => .3));
  calls = 0;
  assert.equal(items.rollExtraGear([{ id: 1, rate: 5 }], {}, 1, at(0), chance), null);
  assert.equal(calls, 0);
  const seen = new Set();
  for (let i = 0; i < 43; i++) { let n = 0; seen.add(items.rollExtraGear(table, {}, 1000, () => n++ ? (i + .5) / 43 : 0, chance)); }
  assert.equal(seen.size, 43);
});

test("the main program registers items before reading saves and rolls extras apart from the old table", () => {
  const main = readFileSync(new URL("build/main-B5fPZH1M.js", root), "utf8");
  const order = ["installItems(contentTables, await itemData)", "installItemArt(re.manifest)", "await loadLocalExtensions(", "\n  linkMonsterDrops();"].map(text => main.indexOf(text));
  assert.ok(order.every((at, i) => at > 0 && (!i || at > order[i - 1])), order.join());
  assert.ok(main.includes("qi[enemy.def.id]?.filter(row => !row.extra)") && main.includes("\n    this.dropExtraGear(e,m,i);"));
});

test("a stage copy of a monster drops the cards and gear of the monster it stands for", () => {
  const list = [["c5_anthell_andre", "andre", undefined], ["c5_anthell_maya_purple", "maya_purple", "mini"], ["c5_anthell_maya", "maya", "mvp"], ["c5_anthell_baphomet", "baphomet", "mvp"]];
  for (const [id, wikiId, boss] of list) {
    tables.monsters[id] = { name: "Copy", hp: 1, ...(boss ? { boss } : {}) };
    tables.gearDrops[id] = [{ id: 1104, rate: 50 }];
    // 主程式會先把遊戲原有的卡片接好，不能被蓋掉。
    if (wikiId === "baphomet") tables.cardDrops[id] = tables.cardDrops.baphomet;
    announceMonster({ id, wikiId, boss, rows: tables.gearDrops[id] });
  }
  assert.deepEqual(items.linkMonsterDrops(list.map(row => row[0])).filter(id => id !== "c5_anthell_baphomet"), ["c5_anthell_andre", "c5_anthell_maya_purple", "c5_anthell_maya"]);
  assert.equal(tables.cardDrops.c5_anthell_andre, 4043);
  assert.equal(tables.cardDrops.c5_anthell_maya_purple, 4198);
  assert.equal(tables.cardDrops.c5_anthell_baphomet, tables.cardDrops.baphomet);
  // 蟻后與狂暴蟻后各掉各的，不會混在一起。
  const extra = id => tables.gearDrops[id].filter(row => row.extra).map(row => row.id);
  assert.ok(extra("c5_anthell_maya_purple").includes(2577) && !extra("c5_anthell_maya_purple").includes(2675));
  assert.ok(extra("c5_anthell_maya").includes(2675) && !extra("c5_anthell_maya").includes(2577));
  for (const [id] of list) assert.deepEqual(baseGearDrops(tables.gearDrops[id]), [{ id: 1104, rate: 50 }]);
  assert.deepEqual(items.linkMonsterDrops(list.map(row => row[0])), []);
  // 其他關卡的分身維持原本的掉落。
  tables.monsters.c9_andre = { name: "Copy", hp: 1 };
  tables.gearDrops.c9_andre = [{ id: 1104, rate: 50 }];
  announceMonster({ id: "c9_andre", wikiId: "andre", rows: tables.gearDrops.c9_andre });
  assert.deepEqual(items.linkMonsterDrops(["c9_andre"]), []);
  assert.equal(tables.cardDrops.c9_andre, undefined);
});
