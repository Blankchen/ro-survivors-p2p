import { strict as assert } from "node:assert";
import test from "node:test";
import { createRunPity, LIMIT, pickCard, pityChance, settlePity } from "../ro-survivors-frontend-2026-12-02/extensions/content/items/card-pity.js";
import { exchangeCards, spareCopies } from "../ro-survivors-frontend-2026-12-02/extensions/content/items/card-exchange.js";

const worst = () => 0.9999999;

test("with the worst rolls the card drops exactly at the limit, then the count restarts", () => {
  for (const [boss, limit] of [[false, LIMIT.mob], [true, LIMIT.boss]]) {
    const run = createRunPity({}, worst);
    for (let k = 1; k < limit; k++) assert.equal(run.kill("x", boss), false, `${k}`);
    assert.equal(run.kill("x", boss), true);
    assert.equal(run.kill("x", boss), false, "還沒撿起來之前不會再掉第二張");
    run.found(id => id === "x");
    assert.equal(run.count("x"), 0);
    assert.deepEqual(settlePity({ x: 7 }, run.save()), {}, "結算後帳號上的累積也歸零");
  }
});

test("the chance only grows, and a card takes about five runs on average", () => {
  for (const boss of [false, true]) {
    let last = 0;
    for (let k = 1; k <= (boss ? LIMIT.boss : LIMIT.mob); k++) { const p = pityChance(k, boss); assert.ok(p >= last && p <= 1); last = p; }
    // 加上遊戲原本的機率，算出平均要打幾隻。
    let reach = 1, mean = 0;
    for (let k = 1; reach > 1e-9; k++) { mean += reach; reach *= (1 - pityChance(k, boss)) * (1 - (boss ? .01 : .001)); }
    const runs = mean / (boss ? 1 : 200);
    assert.ok(runs > 3 && runs < 6, `${boss ? "首領" : "小怪"} 平均 ${runs.toFixed(2)} 場`);
  }
});

test("progress carries over runs, and party members count separately", () => {
  let account = settlePity({ poring: 5 }, undefined);
  assert.deepEqual(account, { poring: 5 });
  const host = createRunPity(account, worst), guest = createRunPity({}, worst);
  for (let k = 0; k < 6; k++) { host.kill("poring", false, 1 / 3); if (k < 3) guest.kill("poring", false, 1 / 3); }
  account = settlePity(account, host.save());
  assert.deepEqual(account, { poring: 7 });
  assert.deepEqual(settlePity({}, guest.save()), { poring: 1 });
  // 中斷再繼續
  const resumed = createRunPity(account, worst);
  resumed.restore(JSON.parse(JSON.stringify(host.save())));
  assert.equal(Math.round(resumed.count("poring")), 9);
  resumed.restore(undefined);
  assert.equal(resumed.count("poring"), 7);
});

test("a dropped card that was never picked up comes back on the next kill", () => {
  const run = createRunPity({ boss: 9 }, worst);
  assert.equal(run.kill("boss", true), true);
  const account = settlePity({ boss: 9 }, run.save());
  assert.deepEqual(account, { boss: 10 });
  assert.equal(createRunPity(account, worst).kill("boss", true), true);
});

test("old saves and broken values count as zero", () => {
  assert.equal(createRunPity(undefined).count("x"), 0);
  assert.equal(createRunPity({ x: -4, y: NaN, z: "9" }).count("x"), 0);
  assert.equal(createRunPity({ z: "9" }).count("z"), 0);
  assert.equal(pickCard([1, 2, 3], id => ({ 1: 2, 2: 0, 3: 0 })[id]), 2);
});

const info = id => ({ 1: { tier: 3 }, 2: { tier: 5 }, 3: { tier: 4, boss: "mini" }, 4: { tier: 3 }, 5: { tier: 4 }, 6: { tier: 3, boss: "mini" }, 7: { tier: 9, boss: "mvp" }, 8: { tier: 9, boss: "mvp" }, 9: { tier: 2 } })[id];
const swap = (cards, materials, target, worn = []) => exchangeCards(cards, new Set(worn), materials, target, info, () => true);

test("three spare cards become one chosen card, and one copy is always kept", () => {
  const cards = { 1: 4 };
  assert.deepEqual(swap(cards, [1, 1, 1], 4), { 1: 1, 4: 1 });
  assert.deepEqual(cards, { 1: 4 }, "不改原本的資料");
  assert.equal(swap({ 1: 3 }, [1, 1, 1], 4), null);
  assert.deepEqual(swap({ 1: 3 }, [1, 1, 1], 4, [1]), { 4: 1 }, "已鑲著一張時，其餘都算重複");
  assert.equal(spareCopies(0, false), 0);
  assert.equal(swap({ 1: 4 }, [1, 1], 4), null);
});

test("the new card cannot be better than the lowest material", () => {
  const cards = { 1: 9, 2: 9, 3: 9, 7: 9 };
  assert.equal(swap(cards, [2, 2, 1], 5), null, "階級比最低的素材高");
  assert.ok(swap(cards, [2, 2, 2], 5));
  assert.equal(swap(cards, [3, 3, 2], 6), null, "混了一般卡就不能換 Mini");
  assert.ok(swap(cards, [3, 3, 7], 6));
  assert.equal(swap(cards, [3, 7, 7], 8), null);
  assert.ok(swap(cards, [7, 7, 7], 8));
  assert.ok(swap(cards, [7, 1, 2], 9));
  assert.equal(exchangeCards(cards, new Set(), [7, 7, 7], 8, info, () => false), null, "不開放兌換的卡");
});
