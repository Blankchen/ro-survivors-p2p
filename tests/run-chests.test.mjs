// 場內寶箱：普通寶箱自動開、每 5 個一個大寶箱三選一、重抽維持份量、續玩接著算、對戰不套用。
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { bigChest, isBigChest, markChest, pickSmallChest } from "../ro-survivors-frontend-2026-12-02/extensions/content/run-chests.js";

const roll = () => [{ slot: "a", item: "x" }, { slot: "b", item: "y" }];
const open = game => { game.hand = null; return markChest(game, roll()); };

test("每 5 個寶箱有一個大寶箱，其他自動開", () => {
  const game = { chestsOpened: 0 }, hands = Array.from({ length: 10 }, () => open(game));
  assert.deepEqual(hands.map(isBigChest), [0, 0, 0, 0, 1, 0, 0, 0, 0, 1].map(Boolean));
  assert.deepEqual(hands.map(cards => pickSmallChest(game, cards)), hands.map(cards => !isBigChest(cards)));
  assert.ok(hands[4].every(card => card.times === bigChest.times));
});
test("重抽與補牌維持同樣份量，也不會多算一箱", () => {
  const game = { chestsOpened: 4 }, big = open(game); assert.ok(isBigChest(big), "續玩時接著已開的箱數算");
  game.hand = { chest: big }; assert.ok(isBigChest(markChest(game, roll())));
  assert.equal(markChest(game, [{ slot: "c", item: "z" }], big[0].times)[0].times, bigChest.times);
  assert.deepEqual(Array.from({ length: 5 }, () => isBigChest(open(game))), [false, false, false, false, true]);
  assert.deepEqual(markChest(game, [null], 4), [null]);
});
test("對戰、公會戰、討伐與無盡維持每箱自己選", () => {
  for (const mode of ["pvp", "guildWar", "endless", "raid"]) { const game = { chestsOpened: 4, [mode]: {} }, cards = open(game); assert.equal(isBigChest(cards), false, mode); assert.equal(pickSmallChest(game, cards), false, mode); }
});
