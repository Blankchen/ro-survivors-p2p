// 顯示的掉落機率要和實際掉落流程一致：用同樣的規則模擬很多隻來比。
import assert from "node:assert/strict";
import { test } from "node:test";
import { cardRates, gearRates, mvpCardRate, rateText } from "../ro-survivors-frontend-2026-12-02/extensions/content/items/drop-rates.js";
import { rollExtraGear } from "../ro-survivors-frontend-2026-12-02/extensions/content/items/index.js";
import { pickBossGear } from "../ro-survivors-frontend-2026-12-02/extensions/content/items/boss-loot.js";

function rng(seed) { return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const chance = (id, rate) => rate;
// 主程式首領掉落的流程：判定 lootRolls 次、附加掉落一次、都沒有就補一件。
function killBoss(table, def, random) {
  const got = new Set(), own = table.filter(row => !row.extra), sum = own.reduce((n, row) => n + row.rate, 0);
  const hit = def.gearRollChance ?? 1 - own.reduce((p, row) => p * (1 - row.rate), 1);
  for (let i = 0; i < (def.lootRolls ?? 1); i++) if (own.length && random() < hit) { let at = random() * sum; got.add((own.find(row => (at -= row.rate) < 0) ?? own.at(-1)).id); }
  const extra = rollExtraGear(table, def, 1, random, chance);
  if (extra) got.add(extra);
  if (!got.size) got.add(pickBossGear(table, [], random, chance));
  return got;
}

test("boss rates match simulated kills, including the guaranteed piece", () => {
  const table = [{ id: 1, rate: .3 }, { id: 2, rate: .1 }, { id: 3, rate: .2, extra: true }, { id: 4, rate: .1, extra: true }];
  for (const def of [{ boss: "mini" }, { boss: "mvp", lootRolls: 2 }, { boss: "mvp", lootRolls: 3, gearRollChance: .1 }]) {
    const random = rng(7), seen = new Map(), kills = 200000;
    for (let i = 0; i < kills; i++) for (const id of killBoss(table, def, random)) seen.set(id, (seen.get(id) ?? 0) + 1);
    for (const [id, p] of gearRates(table, def, chance)) assert.ok(Math.abs(p - seen.get(id) / kills) < .006, JSON.stringify({ def, id, p, seen: seen.get(id) / kills }));
  }
  assert.equal(gearRates([{ id: 9, rate: .3 }], { boss: "mini" }, chance).get(9), 1, "只有一種裝備的首領必掉");
});

test("ordinary monsters roll every listed piece at twice the base chance", () => {
  const rates = gearRates([{ id: 1, rate: .001 }, { id: 2, rate: .002, extra: true }], {}, chance);
  assert.deepEqual([...rates], [[1, .002], [2, .004]]);
  assert.equal(gearRates(undefined, {}, chance).size, 0);
});

test("cards and labels", () => {
  assert.deepEqual([...cardRates(4001, [{ id: 5 }, { id: 6, second: true }], .01)], [[4001, .01], [5, .01], [6, .002]]);
  assert.equal(cardRates(undefined, undefined, .01).size, 0);
  assert.deepEqual([1, .456, .0123, .00234, .0009].map(p => rateText(p, "en-US")), ["100%", "46%", "1.2%", "0.23%", "0.09%"]);
});

test("MVP card rates rise with stage tier, difficulty and challenges, up to half", () => {
  const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} ${expected}`);
  near(mvpCardRate(1), .05);
  near(mvpCardRate(3), .07);
  near(mvpCardRate(8), .12);
  near(mvpCardRate(3, 2), .14);
  near(mvpCardRate(3, 2, 4), .28);
  near(mvpCardRate(8, 2.5, 4), .5);
});
