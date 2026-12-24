import { strict as assert } from "node:assert";
import test from "node:test";
import { attempt, HOLES, holes, next, socketCap, STARS, starBonus, stars } from "../ro-survivors-frontend-2026-12-02/extensions/content/items/enhance.js";
import { sanitizeInspectProfile } from "../ro-survivors-frontend-2026-12-02/standalone-town-inspect-protocol.js";

const weapon = { slot: "weapon" }, ring = { slot: "acc" }, worst = () => .999999, best = () => 0;
const piece = more => ({ uid: "a", itemId: 1101, cards: [4001, null], jewels: ["x"], quality: 3, refine: 7, ...more });

test("the worst rolls still succeed exactly when the counter reaches 100%, and only the counter changes", () => {
  for (const [kind, steps, key] of [["star", STARS, "starFails"], ["holes", HOLES, "holeFails"]]) steps.forEach((_, done) => {
    const start = piece(done ? { [kind]: done } : {}), item = structuredClone(start), most = next(item, kind, weapon).triesLeft;
    for (let k = 1; k < most; k++) {
      assert.equal(attempt(item, kind, weapon, worst), false);
      assert.deepEqual(item, { ...start, [key]: k });
    }
    assert.equal(next(item, kind, weapon).chance, 100);
    assert.equal(attempt(item, kind, weapon, worst), true);
    assert.deepEqual(item, { ...start, [kind]: done + 1, ...(kind === "holes" ? { cards: [4001, null, null] } : {}) });
  });
});

test("stars stop at five; sockets stop at two extra or the slot's total", () => {
  const item = piece();
  for (let k = 0; k < 9; k++) attempt(item, "star", ring, best);
  assert.equal(stars(item), 5); assert.equal(starBonus(item), .3); assert.equal(next(item, "star", ring), null);
  for (const [def, from, to] of [[weapon, 0, 2], [weapon, 3, 5], [weapon, 4, 5], [ring, 0, 2], [ring, 2, 3]]) {
    const gear = piece({ cards: Array(from).fill(null) });
    for (let k = 0; k < 9; k++) attempt(gear, "holes", def, best);
    assert.equal(gear.cards.length, to); assert.equal(holes(gear), to - from); assert.ok(to <= socketCap(def.slot));
  }
});

test("starting gear is refused; missing or broken values count as zero", () => {
  const item = piece();
  assert.equal(attempt(item, "star", { slot: "weapon", starter: true }, best), false);
  assert.deepEqual(item, piece());
  for (const star of [undefined, null, -1, 1.5, "3", NaN]) assert.equal(starBonus(piece({ star })), 0);
  assert.equal(stars(piece({ star: 99 })), 5);
});

test("another player can inspect a five-socket weapon with its stars", () => {
  const gear = { slot: "weapon", itemId: 1101, cards: [4001, null, null, null, 4002], star: 4, refine: 10 };
  const profile = gear => sanitizeInspectProfile({ level: 99, jobLevel: 70, stats: {}, talents: {}, gear: [gear] });
  const shown = profile(gear)?.gear?.[0];
  assert.equal(shown.star, 4); assert.equal(shown.cards.length, 5);
  assert.equal(profile({ ...gear, star: 6 })?.gear?.[0]?.star, undefined);
});
