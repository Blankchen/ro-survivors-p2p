import { strict as assert } from "node:assert";
import test from "node:test";
import { holes, nextHole, nextStar, punch, reforge, socketCap, STARS, starPower, stars, starUp } from "../ro-survivors-frontend-2026-12-02/extensions/content/items/enhance.js";
import { sanitizeInspectProfile } from "../ro-survivors-frontend-2026-12-02/standalone-town-inspect-protocol.js";

const weapon = { slot: "weapon" }, ring = { slot: "acc" }, worst = () => .999999;
const piece = more => ({ uid: "a", itemId: 1101, cards: [4001, null], jewels: ["x"], quality: 3, refine: 7, ...more });

test("the worst rolls still gain a star exactly when the counter reaches 100%, and a failure only moves the counter", () => {
  STARS.forEach((_, done) => {
    const start = piece({ star: done }), item = structuredClone(start), most = nextStar(item, ring).triesLeft;
    for (let k = 1; k < most; k++) {
      assert.equal(starUp(item, ring, worst), false);
      assert.deepEqual(item, { ...start, starFails: k });
    }
    assert.equal(starUp(item, ring, worst), true);
    assert.deepEqual(item, { ...start, star: done + 1 });
  });
  assert.equal(nextStar(piece({ star: 10 }), ring), null);
  assert.ok(Math.abs(starPower(piece({ star: 10 })) - 1.05 ** 10) < 1e-12);
});

test("sockets always open, up to the total for the slot", () => {
  for (const [def, two, cap] of [[weapon, true, 6], [weapon, false, 5], [{ slot: "shield" }, false, 4], [ring, false, 3]]) {
    assert.equal(socketCap(def.slot, two), cap);
    for (let from = 0; from <= cap; from++) {
      const gear = piece({ cards: Array(from).fill(4001) });
      while (punch(gear, def, two));
      assert.equal(gear.cards.length, cap); assert.equal(holes(gear), cap - from);
      assert.deepEqual(gear.cards.slice(0, from), Array(from).fill(4001));
    }
  }
  assert.equal(nextHole(piece({ cards: [null, null] }), weapon).medals, nextHole(piece({ cards: [] }), weapon).medals);
});

test("reforging swaps only the chosen line for a type the piece does not have", () => {
  const item = piece({ affixes: [{ stat: "str", value: 1 }, { stat: "crit", value: 2 }, { stat: "skill", skill: "bash", value: 3 }] }), start = structuredClone(item);
  const rolls = [["str", "crit"], ["agi", "str"], ["agi", "hp"]].map(list => list.map(stat => ({ stat, value: 9 })));
  assert.deepEqual(reforge(item, 1, () => rolls.shift()), { stat: "hp", value: 9 });
  assert.deepEqual(item.affixes, [start.affixes[0], { stat: "hp", value: 9 }, start.affixes[2]]);
  const same = structuredClone(start);
  assert.equal(reforge(same, 2, () => start.affixes), null); assert.equal(reforge(same, 7, () => start.affixes), null);
  assert.deepEqual(same, start, "抽不到別的種類時不改裝備");
  start.affixes[2].skill = "magnum";
  assert.equal(reforge(same, 2, () => start.affixes).skill, "magnum", "技能詞綴可以換成別的技能");
});

test("starting gear is refused; missing or broken values count as zero", () => {
  const item = piece(), def = { slot: "weapon", starter: true };
  assert.equal(starUp(item, def, () => 0), false); assert.equal(punch(item, def), false);
  assert.deepEqual(item, piece());
  for (const star of [undefined, null, -1, 1.5, "3", NaN]) assert.equal(starPower(piece({ star })), 1);
  assert.equal(stars(piece({ star: 99 })), 10);
});

test("another player can inspect a six-socket weapon with its stars", () => {
  const gear = { slot: "weapon", itemId: 1101, cards: [4001, null, null, null, null, 4002], star: 10, refine: 10 };
  const shown = gear => sanitizeInspectProfile({ level: 99, jobLevel: 70, stats: {}, talents: {}, gear: [gear] })?.gear?.[0];
  assert.equal(shown(gear).star, 10); assert.equal(shown(gear).cards.length, 6);
  assert.equal(shown({ ...gear, star: 11 })?.star, undefined);
});
