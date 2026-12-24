import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HUNTS, PETS } from "../ro-survivors-frontend-2026-12-02/extensions/content/data/pets.js";
import { createContentPets, monsterIds, TOWER_HATS } from "../ro-survivors-frontend-2026-12-02/extensions/content/pets/index.js";

const game = new URL("../ro-survivors-frontend-2026-12-02/", import.meta.url);
const read = file => readFileSync(new URL(file, game), "utf8");
const manifest = JSON.parse(read("assets/manifest.json"));
const main = read("build/main-B5fPZH1M.js"), engine = read("build/soul_linker-JI7_ZzFw.js");
const builtIn = [...main.matchAll(/Ft\("(\w+)",(\w+)/g)];

const WIKI_RUN_ITEMS = `
  p_regen p_cd p_hp p_armor p_area p_pickup p_greed p_speed p_cast p_reach
  p_dmg e_crit e_dmg e_hp e_critdmg e_surprise e_dot e_dodge e_cast e_area
  e_armor b_dmg b_regen b_cd b_lifesteal b_double b_plenty b_cast b_area b_reach
  b_wisdom d_str d_agi d_vit d_int d_dex d_luk g_avarice g_war g_executioner
  g_might g_thought g_memory g_bulwark g_wind g_life g_wisdom g_binding g_trickery g_torment`;

function fixture(definitions = {}, stages = {}) {
  const list = [], byId = {}, byEgg = {}, counted = [], translate = name => name;
  const bonuses = new Proxy({}, { get: (_, stat) => value => ({ stat, value }) });
  const pets = createContentPets({ list, byId, byEgg, counted, bonuses, definitions, stages,
    placeName: id => `地圖 ${id}`, language: () => "zh-TW", translate });
  const tables = { wiki: [], achievements: [], cosmetics: {}, equipment: Object.fromEntries(HUNTS.filter(h => h.hat).map(h => [h.hat, { slot: "head_top" }])),
    kills: (...ids) => log => ids.reduce((sum, id) => sum + (log.kills[id] ?? 0), 0) };
  return { list, byId, byEgg, counted, pets, tables, refresh: () => pets.refresh(tables) };
}

test("31 隻寵物：ID 與蛋不和既有的重複，圖集、圖示、別名都存在", () => {
  assert.equal(PETS.length, 31);
  assert.equal(new Set(PETS.map(p => p.id)).size, 31);
  assert.equal(new Set(PETS.map(p => p.egg)).size, 31);
  const ids = new Set(builtIn.map(m => m[1])), eggs = new Set(builtIn.map(m => m[2]));
  assert.ok(ids.size > 25);
  for (const pet of PETS) {
    assert.ok(!ids.has(pet.id) && !eggs.has(String(pet.egg)), pet.id);
    assert.ok(!manifest.items[pet.egg] && !manifest.sprites[pet.id + "_pet"], pet.id);
    assert.ok(manifest.items[pet.icon], pet.id);
    const sheet = JSON.parse(read("assets/" + manifest.sprites[pet.sheet]));
    assert.ok(sheet.actions.idle.dirs.length === 8 && sheet.actions.walk, pet.id);
    assert.ok(pet.scale > .2 && pet.scale <= 1, pet.id);
  }
});

test("每種效果都接上引擎的建構函式，強度不超過既有最強的寵物", () => {
  const hook = main.slice(main.indexOf("const contentPets = createContentPets("), main.indexOf("function petEvolutionHint("));
  const weights = Object.fromEntries([...main.match(/const H5=\{([^}]+)\}/)[1].matchAll(/(\w+):([\d.]+)/g)].map(m => [m[1], +m[2]]));
  for (const pet of PETS) {
    for (const [stat, value] of pet.bonuses) assert.ok(hook.includes(`${stat}: `) && value > 0, `${pet.id} ${stat}`);
    const score = pet.bonuses.reduce((sum, [stat, value]) => sum + weights[stat] * value, 0);
    assert.ok(score > 3 && score <= 22.4, `${pet.id} ${score}`);
  }
});

test("怪物比對只認同名、別名與關卡變種", () => {
  const definitions = { golem: {}, lava_golem: {}, c4f_golem: {}, clock_tower_golem: {}, golem_t: {} };
  assert.deepEqual(monsterIds(["golem"], definitions, { clock_tower: {} }), ["golem", "c4f_golem", "clock_tower_golem"]);
});

test("怪物登錄前寵物是隱藏的，登錄後自動出現並掉蛋", () => {
  const definitions = {}, stages = {};
  const f = fixture(definitions, stages);
  f.refresh();
  assert.ok(f.list.length === 31 && f.list.every(p => p.secret) && !f.tables.wiki.length && !f.tables.achievements.length);
  assert.match(f.byId.medusa.hint((es, en, zh) => zh), /還沒有取得方式/);
  assert.equal(f.byEgg[9050], "medusa");
  definitions.c3_medusa = { name: "米杜沙" };
  definitions.xmas_goblin = { name: "聖誕哥布靈" };
  stages.beach = { waves: [{ pool: ["c3_medusa"] }], bosses: [] };
  f.refresh(); f.refresh();
  assert.equal(f.byId.c3_medusa, f.byId.medusa);
  assert.match(f.byId.medusa.hint((es, en, zh) => zh), /米杜沙會掉落寵物蛋（地圖 beach）/);
  assert.ok(!f.byId.medusa.secret && f.byId.medusa.canDrop());
  assert.equal(f.byId.xmas_goblin.id, "christmas_goblin");
  assert.deepEqual(f.tables.wiki.map(p => p.id), ["medusa", "christmas_goblin"]);
  assert.deepEqual(f.counted, f.tables.wiki);
  assert.ok(!Object.keys(f.byId).includes("c3_medusa"), "變種不可被當成另一隻寵物列舉");
});

test("首領成就：ID 不重複，頭飾有男女穿戴圖，擊殺數合計所有變種", () => {
  assert.equal(HUNTS.length, 20);
  const hats = HUNTS.flatMap(h => h.hat ?? []);
  assert.equal(new Set(hats).size, hats.length);
  for (const id of [...hats, ...TOWER_HATS.map(row => row[0])]) {
    assert.ok(manifest.items[id], String(id));
    for (const sex of ["m", "f"]) read("assets/" + manifest.equipment.headgear[id][sex]);
    assert.doesNotMatch(engine, new RegExp(`eo\\(${id},`));
  }
  const definitions = Object.fromEntries(HUNTS.map(h => [h.monster, { name: h.id }]));
  definitions.c5_ifrit = { name: "ifrit" };
  const f = fixture(definitions);
  f.tables.cosmetics[2255] = { id: 2255, slot: "head_mid", drop: ["marionette"] };
  f.refresh(); f.refresh();
  assert.equal(f.tables.achievements.length, 20);
  assert.equal(new Set(f.tables.achievements.map(a => a.id)).size, 20);
  assert.equal(f.tables.achievements.find(a => a.reward === 5013).progress({ kills: { ifrit: 120, c5_ifrit: 80 } }), 200);
  assert.deepEqual(f.tables.cosmetics[2255], { id: 2255, slot: "head_mid", drop: ["marionette"], kills: ["dracula"] });
  assert.equal(f.tables.cosmetics[49001].tower, 55);
});

test("wiki 的 50 種寶箱道具遊戲裡都已經有", () => {
  // 藥水 11、萬靈藥 10、祝福 10、料理 6、神祇 13。
  const ids = WIKI_RUN_ITEMS.trim().split(/\s+/);
  assert.equal(ids.length, 50);
  for (const id of ids) assert.ok(engine.includes(`"${id}"`) || engine.includes(`mc("${id.slice(2)}",`), id); // 料理由 mc() 組出 ID
});
