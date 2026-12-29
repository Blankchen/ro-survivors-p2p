// 各轉招式的底子：三轉 ＞ 二轉 ＞ 一轉；倍率表兩種打法各一個值。
import assert from "node:assert/strict";
import test from "node:test";
const tree = "../ro-survivors-frontend-2026-12-02/extensions/content/tree/";
const { TIER_BASE, tierOf } = await import("./helpers/tier-power.mjs"), { WHEEL_POWER } = await import(tree + "wheel-power.js"), { wheelPower } = await import(tree + "effects.js"), { TREES } = await import(tree + "data.js"), { WHEELS } = await import(tree + "wheel.js");

test("third-class skills have the strongest base, first-class the weakest", () => {
  assert.ok(TIER_BASE[3] > TIER_BASE[2] && TIER_BASE[2] > TIER_BASE[1]);
  for (const job of Object.keys(WHEELS)) for (const row of TREES[job].skills) assert.ok([1, 2, 3].includes(tierOf(job, row[2])), `${job}:${row[2]}`);
  assert.deepEqual([tierOf("warlock", "firebolt"), tierOf("warlock", "third_comet"), tierOf("kagerou", "third_cross_slash"), tierOf("super_novice", "bash")], [1, 3, 3, 2]);
});

test("the table only names real skills and has a value for each way of playing", () => {
  for (const [key, value] of Object.entries(WHEEL_POWER)) {
    const [job, skill] = key.split(":");
    assert.ok(TREES[job]?.skills.some(row => row[2] === skill), key);
    assert.ok(Array.isArray(value) && value.length === 2 && value.every(v => v >= .1 && v <= 6), `${key} ${value}`);
    assert.deepEqual([wheelPower(job, skill, "a"), wheelPower(job, skill, "b"), wheelPower(job, skill, null)], [value[0], value[1], value[0]]);
  }
  assert.equal(wheelPower("warlock", "nothing", "a"), 1);
});
