import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../ro-survivors-frontend-2026-12-02/", import.meta.url);
const json = async (path, base = root) => JSON.parse(await readFile(new URL(path, base), "utf8"));
const monsters = await json("extensions/content/data/stages-monsters.json"), maps = await json("extensions/content/data/stages-maps.json");
const aliases = await json("extensions/content/data/aliases-stages.json"), manifest = await json("assets/manifest.json");
const game = await json("scripts/wiki/stages-game.json", new URL("../", import.meta.url));
const bossSheets = await json("extensions/content/data/boss-sheets.json");
const { buildContent, expandSheet } = await import(new URL("extensions/content/stages/index.js", root));
const { onStageMonster, announceMonster } = await import(new URL("extensions/content/stages/drops.js", root));
const load = async name => (await import(new URL(`extensions/content/stages/${name}.js`, root))).default;
const chapters = await Promise.all(["chapter1", "chapter2", "chapter3", "chapter4", "chapter5", "endless"].map(load));

function engine(lang = "zh") {
  const run = kind => (...args) => ({ kind, args });
  const names = ["charge", "cone", "burst", "leap", "barrage", "blink", "rings", "spokes", "poison", "fire", "spray", "burrow", "lanes", "gap", "chain", "pillars", "repeat"];
  return {
    monsters: Object.fromEntries(Object.entries(game.monsters).map(([id, m]) => [id, { id, name: id, ...m }])),
    scripts: Object.fromEntries(Object.entries(game.stages).map(([id, s]) => [id, { waves: [{ pool: s.pool }], bosses: s.bosses.map((id, i) => ({ id, t: s.times[i] ?? s.times.at(-1) })), ...(id === "abyss_03" ? { raidLevels: [] } : {}) }])),
    skillsOf: {}, text: (en, zh) => lang === "zh" ? zh : en, summoned: r => r.kind === "summon" ? r.args[0] : undefined,
    skills: { K: (name, cd, range, run) => ({ name, cd, range, run }), meteor: run("meteor")(), summon: run("summon"), ...Object.fromEntries(names.map(n => [n, run(n)])) },
  };
}
const everything = chapters.map(c => ({ ...c, stages: maps.stages.filter(s => ({ chapter2: 2, chapter3: 3, chapter4: 4, chapter5: 5, endless: 60 })[c.id] === s.chapter).map(s => s.id) }));

test("46 張關卡都有去處，487 種怪物都有名稱與存在的圖集", () => {
  assert.equal(maps.stages.length + Object.keys(maps.additions).length, 46);
  assert.equal(monsters.length, 487);
  assert.equal(new Set(monsters.map(m => m.id)).size, 487);
  for (const m of monsters) {
    assert.ok(m.name && m.nameEn && (Object.hasOwn(manifest.sprites, m.sprite) || Object.hasOwn(bossSheets, m.sprite.replace("boss_", ""))), m.id);
    assert.ok(m.level >= 1 && m.level <= 99 && m.hp > 0 && m.hp < 5e7, m.id);
  }
  assert.deepEqual(monsters.filter(m => !/[\u4e00-\u9fff]/.test(m.name)).map(m => m.id), ["rsx_0806"], "除了機型代號都要有中文名");
  for (const [wiki, own] of Object.entries(aliases.monsters)) assert.ok(game.monsters[own] && monsters.some(m => m.id === wiki), wiki);
  for (const s of maps.stages) assert.ok(manifest.maps[s.map] || manifest.maps.includes?.(s.map), s.map);
});

test("官方外型的頭目：圖檔存在，影格都在圖內，八個方向與五個動作齊全", async () => {
  const { readdir } = await import("node:fs/promises");
  const files = new Set(await readdir(new URL("assets/sprites/bosses/", root))), used = new Set(monsters.map(m => m.sprite));
  assert.equal(files.size, Object.keys(bossSheets).length);
  for (const [job, sheet] of Object.entries(bossSheets)) {
    assert.ok(files.has(job + ".png") && used.has("boss_" + job), job);
    const png = await readFile(new URL(`assets/sprites/bosses/${job}.png`, root)), width = png.readUInt32BE(16), height = png.readUInt32BE(20);
    const { frames, actions } = expandSheet(sheet);
    for (const [x, y, w, h] of frames) assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= width && y + h <= height, job);
    assert.deepEqual(Object.keys(actions).sort(), ["attack", "die", "hurt", "idle", "walk"]);
    for (const { dirs, sounds } of Object.values(actions)) {
      assert.equal(dirs.length, 8);
      for (const row of dirs) assert.ok(row.length && row.every(i => frames[i]), job);
      for (const at of Object.keys(sounds)) assert.ok(Number(at) < dirs[0].length, job);
    }
  }
});

test("只有第一周目，沒有周目倍率", async () => {
  for (const name of ["stages-monsters", "stages-maps"]) assert.doesNotMatch(await readFile(new URL(`extensions/content/data/${name}.json`, root), "utf8"), /"lap/);
});

test("難度平滑上升，每關的 MVP 不重複", () => {
  const list = maps.stages, power = s => s.mult * s.hpMult;
  assert.equal(new Set(list.map(s => s.bosses.at(-1).id)).size, list.length);
  assert.ok(power(list[0]) / (5.107567378622057 * 1.4641) < 1.25);
  for (let i = 1; i < list.length; i++) {
    const step = power(list[i]) / power(list[i - 1]), boss = list[i].bosses.at(-1).hp / list[i - 1].bosses.at(-1).hp;
    assert.ok(step > 1 && step < 1.25, `${list[i].id} ${step}`);
    assert.ok(boss > 1 && boss < 1.1, `${list[i].id} ${boss}`);
    assert.ok(list[i].gsMin > list[i - 1].gsMin && list[i].tier >= list[i - 1].tier);
    assert.ok(list.findIndex(s => s.id === list[i].after) < i);
    assert.ok(list[i].bosses.every((b, j, all) => b.t < 720 && (!j || b.t >= all[j - 1].t)));
  }
});

test("全部關卡都能組裝：怪物、頭目、招式、召喚都有對應", () => {
  const e = engine(), plan = buildContent({ monsters, maps, aliases, chapters: everything, engine: e });
  assert.equal(plan.entries.length, 31);
  const exists = id => plan.monsters[id] ?? e.monsters[id];
  for (const [id, script] of Object.entries(plan.scripts)) {
    for (const mob of new Set(script.waves.flatMap(w => w.pool))) assert.ok(exists(mob) && !exists(mob).boss, `${id} ${mob}`);
    script.bosses.forEach((b, i, all) => {
      assert.equal(exists(b.id).boss, i === all.length - 1 ? "mvp" : "mini", `${id} ${b.id}`);
      assert.ok(plan.skills[b.id].length >= 2, `${id} ${b.id}`);
      for (const skill of plan.skills[b.id]) assert.ok(/[\u4e00-\u9fff]/.test(skill.name) && skill.cd >= 4 && skill.range >= 200 && skill.run, `${b.id} ${skill.name}`);
      // 召喚出來的圖要寫進腳本，才會先載入。
      for (const skill of plan.skills[b.id]) if (skill.run.kind === "summon") assert.ok(!exists(skill.run.args[0]).boss && JSON.stringify(script).includes(`"${skill.run.args[0]}"`), `${b.id} ${skill.run.args[0]}`);
    });
  }
  // 既有 MVP 換了分身，不會因為以前打過就直接解鎖。
  for (const s of Object.values(plan.scripts)) assert.ok(!e.monsters[s.bosses.at(-1).id], s.bosses.at(-1).id);
});

test("原本沒有掉落的小怪另立分身；同圖的頭目有各自的顏色", () => {
  const e = engine();
  e.drops = Object.fromEntries(Object.keys(e.monsters).map(id => [id, id === "andre" ? [] : [{ id: 1, rate: .01 }]]));
  const plan = buildContent({ monsters, maps, aliases, chapters: everything, engine: e });
  assert.ok(plan.monsters.c5_anthell_andre);
  const purple = Object.entries(plan.monsters).filter(([id]) => /maya_purple$/.test(id));
  assert.ok(purple.length && purple.every(([, m]) => m.tint === 0xb070ff));
});

test("補進既有關卡的小怪不改變該關平均強度，客串頭目比原本的小頭目弱", () => {
  const e = engine(), plan = buildContent({ monsters, maps, aliases, chapters, engine: e });
  assert.deepEqual(plan.patches.map(p => p.id).sort(), Object.keys(maps.additions).filter(id => maps.additions[id].monsters.length + maps.additions[id].bosses.length).sort());
  for (const { id, mobs, guests, minis } of plan.patches) {
    const exists = x => plan.monsters[x] ?? e.monsters[x], mean = list => list.reduce((n, x) => n + exists(x).hp, 0) / list.length;
    const pool = game.stages[id].pool.filter(x => !e.monsters[x].boss);
    assert.ok(Math.abs(mean([...pool, ...mobs]) / mean(pool) - 1) < .06, `${id} ${mean([...pool, ...mobs]) / mean(pool)}`);
    const strongest = Math.max(...minis.map(x => e.monsters[x].hp));
    for (const g of guests) assert.ok(exists(g.id).hp < strongest, `${id} ${g.id}`);
  }
});

test("掉落呼叫點：先登記、後登記都收得到，出錯不影響別人", t => {
  t.mock.method(console, "error", () => {});
  const early = [], late = [], rows = [];
  onStageMonster(() => { throw Error("壞掉的登記"); });
  onStageMonster(e => { early.push(e.wikiId); e.rows.push({ id: 1, rate: 1 }); });
  announceMonster({ id: "c5_test", wikiId: "test", rows });
  onStageMonster(e => late.push(e.id));
  assert.deepEqual([early, late, rows], [["test"], ["c5_test"], [{ id: 1, rate: 1 }]]);
});
