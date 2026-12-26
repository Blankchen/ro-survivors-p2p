// 聖物圖鑑：來源、收集紀錄、掉落率與挑選。
import assert from "node:assert/strict";
import test from "node:test";
import { LEGENDS, legendAffixes } from "../ro-survivors-frontend-2026-12-02/extensions/content/items/legends.js";
import { choose, collected, dropChance, missing, relicsAt, sourcesOf, sync, validRelics } from "../ro-survivors-frontend-2026-12-02/extensions/content/items/relic-codex.js";
import { ORDER } from "../ro-survivors-frontend-2026-12-02/extensions/content/stages/chapters.js";

const all = Object.fromEntries(LEGENDS.map(l => [l.itemId, 1])), DROPS = ORDER.slice(ORDER.indexOf("geffen"));

test("每件兩個來源、都在會掉聖物的關卡，每一關至少掉一件", () => {
  for (const { itemId } of LEGENDS) { const s = sourcesOf(itemId); assert.equal(new Set(s).size, 2); for (const id of s) assert.ok(DROPS.includes(id), id); }
  for (const id of DROPS) assert.ok(relicsAt(id).length, id);
  assert.deepEqual(relicsAt("prontera"), []);
});

test("背包裡的聖物會記進圖鑑，賣掉後仍算收集過；一般裝備不算", () => {
  const [a] = LEGENDS, stash = { inventory: [{ itemId: a.itemId, affixes: [] }] };
  assert.deepEqual(collected(sync(stash)), []);
  stash.inventory = [{ itemId: a.itemId, quality: "legendary", affixes: legendAffixes(a, 8) }];
  assert.deepEqual(collected(sync(stash)), [a.itemId]);
  stash.inventory = [];
  assert.deepEqual(collected(sync(stash)), [a.itemId]);
  assert.equal(missing(stash).length, LEGENDS.length - 1);
});

test("還缺的掉落率較高，輸了或收齊後照一般機率", () => {
  const stage = DROPS[0], base = .01;
  assert.equal(dropChance({ win: true, stash: {}, stage, base }), .12);
  assert.equal(dropChance({ win: true, stash: {}, stage, loot: 9, base }), .4);
  assert.equal(dropChance({ win: true, stash: {}, stage, base: .5 }), .5);
  assert.equal(dropChance({ win: false, stash: {}, stage, base }), base);
  assert.equal(dropChance({ win: true, stash: { relics: all }, stage, base }), base);
  assert.equal(dropChance({ win: true, stash: {}, stage: "prontera", base }), base);
});

test("先挑這一關還缺的，再挑能穿的；不指定關卡就從全部缺的挑", () => {
  const stage = DROPS.find(id => relicsAt(id).length > 1), [first, ...rest] = relicsAt(stage);
  for (const r of [0, .5, .999]) {
    assert.ok(relicsAt(stage).includes(choose({}, { stage, random: () => r })));
    assert.equal(choose({ relics: Object.fromEntries(rest.map(l => [l.itemId, 1])) }, { stage, wearable: () => false, random: () => r }), first);
    assert.equal(choose({}, { stage, wearable: id => id === rest[0].itemId, random: () => r }), rest[0]);
  }
  const last = LEGENDS.at(-1), { [last.itemId]: _, ...others } = all;
  assert.equal(choose({ relics: others }), last);
  assert.ok(choose({ relics: all }));
});

test("存檔檢查", () => {
  assert.ok(validRelics({}) && validRelics(all));
  for (const bad of [null, [], 1, { x: 1 }, { 1201: 2 }]) assert.equal(validRelics(bad), false);
});
