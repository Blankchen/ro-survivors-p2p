import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import chapter, { byHealth, combo, reflect } from "../ro-survivors-frontend-2026-12-02/extensions/content/stages/chapter3.js";

const maps = JSON.parse(await readFile(new URL("../ro-survivors-frontend-2026-12-02/extensions/content/data/stages-maps.json", import.meta.url), "utf8"));
// 每個元件只記下名稱與參數，方便比較招式組合。
const kit = new Proxy({}, { get: (_, name) => (...args) => name === "summon" ? { summon: args[0], count: args[1] } : Object.assign(() => 1, { label: `${name}(${JSON.stringify(args.map(a => a?.label ?? a))})` }) });
const skills = chapter.skills(kit);

function arena(hp = 100) {
  const queue = [], hits = [];
  const game = { time: 0, player: { x: 0, y: 0, dead: false }, disposed: 0,
    schedule(delay, run) { queue.push({ at: game.time + delay, run }); },
    zoneDecal: () => ({ setTint() {}, dispose() { game.disposed++; } }),
    hurtPlayer: (damage, from) => hits.push([damage, from]) };
  const boss = { hp, maxHp: 100, x: 50, y: 0, damage: 200, setState() {} };
  const run = until => { while (queue.length) { queue.sort((a, b) => a.at - b.at); if (queue[0].at > until) break; const next = queue.shift(); game.time = next.at; next.run(); } game.time = until; };
  return { game, boss, hits, run };
}

test("四張關卡依序開放，每隻頭目都有自己的招式，MVP 至少四招", () => {
  assert.deepEqual(chapter.stages, maps.stages.filter(s => s.chapter === 3).map(s => s.id));
  const kits = new Set();
  for (const id of chapter.stages) for (const [i, b] of maps.stages.find(s => s.id === id).bosses.entries()) {
    const list = skills[b.id], last = i === maps.stages.find(s => s.id === id).bosses.length - 1;
    assert.ok(list?.length >= (last ? 4 : 3), b.id);
    for (const [zh, en, cooldown, range] of list) assert.ok(/[\u4e00-\u9fff]/.test(zh) && en && cooldown >= 5 && range >= 200, b.id + zh);
    kits.add(list.map(([, , , , run]) => run.label ?? run.summon ?? run.toString()).join());
  }
  assert.equal(kits.size, 28, "不可共用同一套招式");
  const names = Object.values(skills).flat().map(([zh]) => zh);
  assert.equal(new Set(names).size, names.length, "招式名稱不重複");
});

test("血量越過門檻就換招", () => {
  const { game, boss } = arena(), used = [];
  const run = byHealth([[.3, () => used.push("last")], [.5, () => used.push("half")]], () => used.push("usual"));
  for (const hp of [100, 51, 50, 31, 30, 1]) { boss.hp = hp; run(game, boss, {}); }
  assert.deepEqual(used, ["usual", "usual", "half", "half", "last", "last"]);
});

test("連段的後半在頭目倒下或進入狂暴後取消", () => {
  for (const stop of [null, "dead", "tierFury"]) {
    const { game, boss, run } = arena(), used = [];
    combo([0, () => used.push(1) && 1], [2, () => used.push(2)])(game, boss, {});
    if (stop) boss[stop] = true;
    run(3);
    assert.deepEqual(used, stop ? [1] : [1, 2], String(stop));
  }
});

test("反射只在有人打牠時反彈，離遠、停手、倒下都不受傷，貼花會收掉", () => {
  const cast = (change = () => {}, hurt = true) => {
    const s = arena(); reflect(3, .3)(s.game, s.boss, {}); change(s);
    for (let t = .25; t <= 4; t += .25) { if (hurt) s.boss.hp--; s.run(t); }
    assert.equal(s.game.disposed, 1);
    return s.hits;
  };
  const hits = cast();
  assert.ok(hits.length >= 4 && hits.length <= 5, "每 0.5 秒一次：" + hits.length);
  assert.equal(hits[0][0], 60);
  assert.equal(cast(undefined, false).length, 0);
  assert.equal(cast(s => { s.game.player.x = 900; }).length, 0);
  assert.equal(cast(s => { s.boss.dead = true; }).length, 0);
});
