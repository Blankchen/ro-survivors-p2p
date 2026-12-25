import { test } from "node:test";
import assert from "node:assert/strict";
import { shareClears } from "../ro-survivors-frontend-2026-12-02/extensions/content/progress.js";

test("全部角色共用過關紀錄，劇情紀錄各算各的，測試角色不算", () => {
  const a = { id: "a", mvpsDefeated: ["golden_thief_bug", "eddga"], stagesCleared: ["prt_castle"] };
  const b = { id: "b", mvpsDefeated: ["eddga", "osiris"] }, fresh = { id: "c" }, dev = { id: "dev", mvpsDefeated: ["baphomet"] };
  assert.equal(shareClears([a, b, fresh, dev]), true);
  for (const c of [a, b, fresh]) assert.deepEqual([...c.mvpsDefeated].sort(), ["eddga", "golden_thief_bug", "osiris"]);
  assert.notEqual(a.mvpsDefeated, b.mvpsDefeated);
  assert.equal(fresh.stagesCleared, undefined);
  assert.deepEqual(dev.mvpsDefeated, ["baphomet"]);
  assert.equal(shareClears([a, b, fresh, dev]), false, "沒有變動就不重寫存檔");
  assert.equal(shareClears([{ id: "x" }]), false);
});
