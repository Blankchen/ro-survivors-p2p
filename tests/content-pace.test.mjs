import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { LONG_STAGES, MVP_AT, RUN_LENGTH, shortenRun } from "../ro-survivors-frontend-2026-12-02/extensions/content/stages/pace.js";

const long = {
  runLength: 1020, hpGrowth: 300, ramp: { full: 840, early: { until: 210 } }, rare: { t: 630, key: "rare" },
  waves: [{ from: 0, to: 420, key: "a" }, { from: 420, to: 1020, key: "b" }],
  bosses: [{ t: 280, key: "x" }, { t: 840, key: "mvp" }],
};

test("a long run ends like the others, with everything at the same relative moment", () => {
  const before = structuredClone(long), short = shortenRun(long);
  assert.equal(short.runLength, RUN_LENGTH);
  assert.deepEqual(short.bosses, [{ t: 180, key: "x" }, { t: MVP_AT, key: "mvp" }]);
  assert.deepEqual(short.waves, [{ from: 0, to: 270, key: "a" }, { from: 270, to: RUN_LENGTH, key: "b" }]);
  assert.equal(short.rare.t, 405);
  assert.ok(Math.abs(short.ramp.full - 540) < 1e-9 && Math.abs(short.ramp.early.until - 135) < 1e-9);
  assert.ok(short.gemExp > 1);
  assert.deepEqual(long, before);
});

test("a run that is short enough stays as it is", () => {
  const short = { ...long, bosses: [{ t: 540 }] };
  assert.equal(shortenRun(short), short);
});

test("the game shortens every long stage and keeps the curve later stages are built on", async () => {
  const source = await readFile(new URL("../ro-survivors-frontend-2026-12-02/build/soul_linker-JI7_ZzFw.js", import.meta.url), "utf8");
  assert.match(source, /for\(const id of LONG_STAGES\)u1\[id\]=shortenRun\(u1\[id\]\)/);
  assert.match(source, /CURVE_SOURCES=\{payon_cave:u1\.payon_cave\}/);
  assert.equal(new Set(LONG_STAGES).size, 7);
});
