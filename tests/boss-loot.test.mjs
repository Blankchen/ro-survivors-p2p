import { strict as assert } from "node:assert";
import test from "node:test";
import { bossTilt, pickBossGear, towerLoot, towerQuality, towerTier } from "../ro-survivors-frontend-2026-12-02/extensions/content/items/boss-loot.js";

const chance = (id, rate) => rate, worst = () => .9999999;
const tables = { a: [{ id: 1, rate: 3 }, { id: 2, rate: 1 }], b: [{ id: 3, rate: 1 }] };
const seeded = (n = 7) => () => { n = n + 0x6D2B79F5 | 0; let t = Math.imul(n ^ n >>> 15, 1 | n); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

test("a boss always gives gear from its own table, or from the stage's other bosses", () => {
  for (const random of [() => 0, worst]) {
    assert.ok([1, 2].includes(pickBossGear(tables.a, tables.b, random, chance)));
    assert.equal(pickBossGear([], tables.b, random, chance), 3);
    assert.equal(pickBossGear(undefined, undefined, random, chance), null);
  }
  const random = seeded();
  const picks = Array.from({ length: 4000 }, () => pickBossGear(tables.a, [], random, chance));
  const share = picks.filter(id => id === 1).length / picks.length;
  assert.ok(Math.abs(share - .75) < .03, `依掉率挑選：${share}`);
});

test("each tower boss gives one piece and the tier never goes down with the floor", () => {
  let tier = 0;
  for (let floor = 1; floor <= 200; floor++) {
    const stageTier = floor <= 30 ? 1 : 2, next = towerTier(floor, stageTier);
    assert.ok(next >= tier && next >= stageTier, `${floor}`);
    tier = next;
    for (const random of [() => 0, worst]) {
      const loot = towerLoot({ floor, stageTier, bosses: [{ id: "a", mvp: true }, { id: "b" }, { id: "none" }], table: id => tables[id], random, chance });
      assert.equal(loot.length, 3);
      assert.ok(loot.every(drop => drop.tier === next));
      assert.ok(loot[0].quality >= 2 && loot[1].quality >= 1 && loot.every(drop => drop.quality <= 4));
    }
  }
  assert.deepEqual([24, 25, 49, 50, 60].map(floor => towerTier(floor, 1)), [1, 2, 2, 3, 3]);
  assert.deepEqual(towerLoot({ floor: 1, bosses: [], table: () => [], chance }), []);
});

test("higher floors, more discovery and higher stages roll better gear", () => {
  const mean = (minimum, floor, discovery) => { const random = seeded(); let sum = 0; for (let i = 0; i < 20000; i++) sum += towerQuality(minimum, floor, discovery, random); return sum / 20000; };
  for (const minimum of [1, 2]) {
    let last = 0;
    for (const floor of [5, 20, 35, 60]) { const now = mean(minimum, floor, 0); assert.ok(now > last); last = now; }
    assert.ok(mean(minimum, 30, 1) > mean(minimum, 30, 0));
  }
  for (let tier = 1; tier < 8; tier++) assert.ok(bossTilt(tier + 1) >= bossTilt(tier));
  assert.equal(bossTilt(3), 1);
});
